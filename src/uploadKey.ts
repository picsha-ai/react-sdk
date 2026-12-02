// After an upload finishes, the widget registers the file with POST /v1/assets
// by its S3 key. The key is not in the upload response; it has to be read off
// the URL the file was uploaded to.

/** The API route resumable (tus) uploads are sent to. */
const RESUMABLE_PATH = '/v1/upload/resumable/';

/** The S3 folder the API stores resumable uploads in before they are registered. */
const RESUMABLE_KEY_PREFIX = 'tus-uploads/';

/** Undo the percent-encoding of a URL path. A path that is not valid encoding is kept as it is. */
function decodePath(path: string): string {
    try {
        return decodeURIComponent(path);
    } catch {
        return path;
    }
}

/**
 * The S3 key of a finished upload, from the URL it was uploaded to.
 *
 * - Presigned upload: the URL is the S3 object itself, so the key is its path,
 *   decoded. A URL path is percent-encoded and the key is not: `my photo.jpg`
 *   travels as `my%20photo.jpg`. Sent undecoded, the API looked for a file
 *   whose name contains a literal `%20`.
 * - Resumable upload: the URL is the API's tus resource,
 *   `{api}/v1/upload/resumable/tus-uploads/{id}`, and the file is stored at
 *   `tus-uploads/{id}`. Keeping only the last path segment dropped the folder,
 *   so the API looked for the file at `{id}` and every registration failed.
 */
export function s3KeyFromUploadUrl(uploadURL: string, resumable: boolean): string {
    const { pathname } = new URL(uploadURL);
    if (!resumable) return decodePath(pathname.substring(1));

    const at = pathname.indexOf(RESUMABLE_PATH);
    const rest = at === -1 ? pathname : pathname.substring(at + RESUMABLE_PATH.length);
    // An id containing '/' may arrive percent-encoded as a single segment.
    const id = decodePath(rest.replace(/\/+$/, ''));
    if (id.startsWith(RESUMABLE_KEY_PREFIX)) return id;
    return `${RESUMABLE_KEY_PREFIX}${id.split('/').pop()}`;
}
