// Lets the host page know while an upload is running — to block navigation,
// disable a close button, or show progress of its own.

type UploadStateEvent = 'upload' | 'complete' | 'cancel-all';

/** The part of an Uppy instance this needs. */
export interface UploadStateEvents {
    on(event: UploadStateEvent, handler: () => void): unknown;
    off(event: UploadStateEvent, handler: () => void): unknown;
}

/**
 * Report whether an upload batch is running: true when one starts, false when
 * it completes (whether or not every file succeeded) or is cancelled.
 * Returns the function that stops reporting.
 */
export function trackUploading(uppy: UploadStateEvents, onChange: (isUploading: boolean) => void): () => void {
    const handleUploadStart = () => onChange(true);
    const handleUploadEnd = () => onChange(false);

    uppy.on('upload', handleUploadStart);
    uppy.on('complete', handleUploadEnd);
    uppy.on('cancel-all', handleUploadEnd);

    return () => {
        uppy.off('upload', handleUploadStart);
        uppy.off('complete', handleUploadEnd);
        uppy.off('cancel-all', handleUploadEnd);
    };
}
