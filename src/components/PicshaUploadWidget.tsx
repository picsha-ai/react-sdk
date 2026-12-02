import React, { useState, useEffect } from 'react';
import Uppy from '@uppy/core';
import AwsS3 from '@uppy/aws-s3';
import Tus from '@uppy/tus';
import Dashboard from '@uppy/react/dashboard';
import RemoteSources, { type AvailablePluginsKeys } from '@uppy/remote-sources';
import { s3KeyFromUploadUrl } from '../uploadKey';
import { trackUploading } from '../uploadState';

/** Cloud sources supported by the installed @uppy/remote-sources version
 *  (currently: Box, Dropbox, Facebook, GoogleDrive, Instagram, OneDrive,
 *  Unsplash, Url, Zoom). */
export type PicshaRemoteSource = AvailablePluginsKeys;

export interface PicshaUploadWidgetProps {
    apiUrl: string;
    getToken?: () => Promise<string | null>;
    onUploadSuccess?: (asset: any) => void;
    onError?: (error: Error) => void;
    maxFileSize?: number;
    theme?: 'light' | 'dark' | 'auto';
    width?: string | number;
    height?: string | number;
    autoProceed?: boolean;
    useResumable?: boolean;
    orgId?: string;
    config?: any;
    /** Called with true when an upload batch starts and false when it completes or is cancelled. */
    onIsUploadingChange?: (isUploading: boolean) => void;
    /**
     * URL of a deployed Uppy Companion server. When set, the Dashboard shows
     * cloud import tabs (Dropbox, Google Drive, ...) alongside local files.
     * Companion fetches remote files server-side and pushes them through the
     * same upload path, so per-provider OAuth apps must be configured on the
     * Companion deployment. Omit to keep local-only upload.
     */
    companionUrl?: string;
    /**
     * Which cloud sources to offer when companionUrl is set. Each source must
     * also have credentials configured on the Companion server. Defaults to
     * ['Dropbox', 'GoogleDrive', 'Url'].
     */
    companionSources?: PicshaRemoteSource[];
}

export const PicshaUploadWidget: React.FC<PicshaUploadWidgetProps> = ({
    apiUrl,
    getToken,
    onUploadSuccess,
    onError,
    maxFileSize = 2 * 1024 * 1024 * 1024, // 2GB default
    theme = 'dark',
    width = '100%',
    height = 450,
    autoProceed = false,
    useResumable = false,
    orgId,
    config = {},
    onIsUploadingChange,
    companionUrl,
    companionSources = ['Dropbox', 'GoogleDrive', 'Url'],
}) => {
    const [uppy] = useState(() => {
        const uppyInstance = new Uppy({
            autoProceed,
            restrictions: {
                maxFileSize,
                minNumberOfFiles: 1,
            },
        });

        const cleanUrl = apiUrl.endsWith('/') ? apiUrl.slice(0, -1) : apiUrl;
        const baseUrl = cleanUrl.replace(/\/v1$/, '');

        if (useResumable) {
            uppyInstance.use(Tus, {
                endpoint: `${baseUrl}/v1/upload/resumable/`,
                retryDelays: [0, 1000, 3000, 5000],
                removeFingerprintOnSuccess: true,
                limit: 5,
                onBeforeRequest: async (req) => {
                    if (getToken) {
                        const token = await getToken();
                        if (token) {
                            req.setHeader('Authorization', `Bearer ${token}`);
                        }
                    }
                }
            });

            // Set metadata on file add so TUS sends it over to the server
            uppyInstance.on('file-added', (file) => {
                uppyInstance.setFileMeta(file.id, {
                    orgId: orgId || 'default',
                    name: file.name,
                    filetype: file.type || 'application/octet-stream'
                });
            });

        } else {
            uppyInstance.use(AwsS3, {
                shouldUseMultipart: false,
                limit: 5,
                getUploadParameters: async (file: any) => {
                    try {
                        const token = getToken ? await getToken() : null;
                        const headers: Record<string, string> = {
                            'Content-Type': 'application/json'
                        };
                        if (token) {
                            headers['Authorization'] = `Bearer ${token}`;
                        }

                        const safeName = file.name ? String(file.name) : 'unnamed';
                        const safeType = file.type ? String(file.type) : 'application/octet-stream';
                        const endpoint = `${baseUrl}/v1/assets/presigned?filename=${encodeURIComponent(safeName)}&contentType=${encodeURIComponent(safeType)}`;

                        const response = await fetch(endpoint, { method: 'GET', headers });

                        if (!response.ok) {
                            throw new Error(`Failed to get presigned URL: ${response.statusText}`);
                        }

                        const data = await response.json();

                        return {
                            method: data.method,
                            url: data.url,
                            fields: data.fields,
                            headers: data.headers,
                        };
                    } catch (err: any) {
                        if (onError) onError(err);
                        throw err;
                    }
                },
            });
        }

        if (companionUrl) {
            uppyInstance.use(RemoteSources, {
                companionUrl,
                sources: companionSources,
            });
        }

        return uppyInstance;
    });

    const configRef = React.useRef(config);
    React.useEffect(() => {
        configRef.current = config;
    }, [config]);

    useEffect(() => {
        const handler = async (_file: any, response: any) => {
            try {
                if (response.uploadURL) {
                    const key = s3KeyFromUploadUrl(response.uploadURL, useResumable);

                    const originalName = _file ? _file.name : 'uploaded-file';

                    const token = getToken ? await getToken() : null;
                    const headers: Record<string, string> = {
                        'Content-Type': 'application/json'
                    };
                    if (token) {
                        headers['Authorization'] = `Bearer ${token}`;
                    }

                    const cleanUrl = apiUrl.endsWith('/') ? apiUrl.slice(0, -1) : apiUrl;
                    const baseUrl = cleanUrl.replace(/\/v1$/, '');
                    const currentConfig = configRef.current as any || {};
                    const { tags, metadata, ...baseConfig } = currentConfig;

                    const registerRes = await fetch(`${baseUrl}/v1/assets`, {
                        method: 'POST',
                        headers,
                        body: JSON.stringify({
                            s3Key: key,
                            originalName: originalName,
                            config: baseConfig,
                            tags: tags?.length ? tags : undefined,
                            metadata: metadata && Object.keys(metadata).length ? metadata : undefined
                        })
                    });

                    if (!registerRes.ok) {
                        throw new Error(`Failed to register asset: ${registerRes.statusText}`);
                    }

                    const registeredAsset = await registerRes.json();
                    if (onUploadSuccess) onUploadSuccess(registeredAsset);
                }
            } catch (err: any) {
                if (onError) onError(err);
                console.error('PicshaUploadWidget: Failed to register asset:', err);
            }
        };

        uppy.on('upload-success', handler);

        const errorHandler = (error: any) => {
            console.error('Uppy general error:', error);
        };
        const uploadErrorHandler = (file: any, error: any, response: any) => {
            console.error('Uppy upload error for file:', file?.name, error, response);
        };
        const restrictionFailedHandler = (file: any, error: any) => {
            console.warn('Uppy restriction failed:', file?.name, error);
        };

        uppy.on('error', errorHandler);
        uppy.on('upload-error', uploadErrorHandler);
        uppy.on('restriction-failed', restrictionFailedHandler);

        const stopTrackingUploads = onIsUploadingChange ? trackUploading(uppy, onIsUploadingChange) : undefined;

        return () => {
            uppy.off('upload-success', handler);
            uppy.off('error', errorHandler);
            uppy.off('upload-error', uploadErrorHandler);
            uppy.off('restriction-failed', restrictionFailedHandler);
            stopTrackingUploads?.();
        };
    }, [uppy, apiUrl, getToken, onUploadSuccess, onError, onIsUploadingChange]);

    return (
        <div style={{ width: '100%', height: '100%' }}>
            <Dashboard
                uppy={uppy}
                theme={theme}
                width={width}
                height={height}
                hideUploadButton={false}
                proudlyDisplayPoweredByUppy={false}
            />
        </div>
    );
};
