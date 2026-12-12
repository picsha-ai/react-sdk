# @picsha-ai/react

React components for the [Picsha AI](https://www.picsha.ai/?utm_source=github&utm_medium=readme&utm_campaign=react-sdk) platform: an image component that builds delivery and transformation URLs, and an upload widget that sends files to your Picsha library.

```bash
npm install @picsha-ai/react
```

Requires React 18 or later. The package imports the upload widget's stylesheets itself, so your bundler must be able to load CSS from `node_modules`.

## `<PicshaImage>`

Renders an `<img>` whose `src` is a Picsha render URL built from the props. Any other `<img>` attribute (`alt`, `className`, `loading`, ...) is passed through.

```tsx
import { PicshaImage } from '@picsha-ai/react';

<PicshaImage
    deliveryEndpoint="https://api.picsha.ai"
    assetId={asset.id}
    width={600}
    aspectRatio="1:1"
    fit="cover"
    position="face"
    format="auto"
    alt="Product photo"
/>
```

### Props

| Prop | Type | Notes |
|---|---|---|
| `deliveryEndpoint` | `string` | Required. Your API origin, with or without a trailing `/v1`. |
| `imageDeliveryEndpoint` | `string` | Optional CDN origin. When set, the URL is `{origin}/render/{assetId}`. |
| `assetId` | `string` | The asset to render. |
| `width`, `height` | `number` | Output size in pixels. |
| `aspectRatio` | `string` | For example `"16:9"`. |
| `fit` | `'cover' \| 'contain' \| 'fill' \| 'inside' \| 'outside'` | |
| `position` | `'center' \| 'top' \| ... \| 'entropy' \| 'attention' \| 'face'` | Crop anchor. |
| `crop` | `string` | |
| `format` | `'auto' \| 'webp' \| 'avif' \| 'jpeg' \| 'png' \| 'gif' \| 'mp4' \| 'webm'` | |
| `quality` | `number` | |
| `blur` | `number` | |
| `radius` | `number \| 'max'` | Corner radius. |
| `background` | `string` | Background colour. |
| `kernel` | `'nearest' \| 'cubic' \| 'mitchell' \| 'lanczos2' \| 'lanczos3'` | Resize kernel. |
| `withoutEnlargement`, `withoutReduction` | `boolean` | |
| `overlays` | `OverlayConfig[]` | Text and image overlays. |
| `removeBackground` | `boolean` | Generative. See below. |
| `generativeRemove` | `string` | Generative: what to remove. |
| `mimi` | `string` | Generative: a natural-language edit prompt. |
| `mimiMode` | `'lite' \| 'standard' \| '4k'` | Quality tier for `mimi`. Default `standard`. |
| `mimiBg` | `string` | Generative: replace the background, keep the subject. |
| `upscale` | `'2k' \| '4k'` | Export upscale, one tier up. |
| `sig` | `string` | Delivery signature for a generative render. |
| `signedUrl` | `string` | A complete signed URL. Rendered as-is; every transformation prop is ignored. |
| `force`, `cb` | `boolean`, `string` | Force a re-render; cache-busting value. |

The `url` prop (render an external image) goes through `/v1/fetch`, which needs authentication and cannot be called from a browser. Ingest the external URL server-side instead.

### Generative props need a signature

`mimi`, `mimiBg`, `generativeRemove` and `removeBackground` are billed operations. An unsigned request for one is rejected with `401`. Sign the exact set of parameters on your server, then pass the signature to the component.

`buildPicshaQueryParams` returns the same parameters the component puts in the URL, so both sides agree:

```ts
// Server
import { buildPicshaQueryParams } from '@picsha-ai/react';

const queryParams = buildPicshaQueryParams({ width: 800, mimi: 'golden hour light' });

const res = await fetch(`https://api.picsha.ai/v1/assets/${id}/sign-delivery`, {
    method: 'POST',
    headers: {
        Authorization: `Bearer ${process.env.PICSHA_API_KEY}`,
        'Content-Type': 'application/json',
    },
    body: JSON.stringify({ urlPath: `/v1/assets/${id}/render`, queryParams }),
});
const { signature } = await res.json();
```

```tsx
// Client
<PicshaImage
    deliveryEndpoint="https://api.picsha.ai"
    assetId={id}
    width={800}
    mimi="golden hour light"
    sig={signature}
/>
```

If any prop differs from what was signed, the signature no longer matches and the request is refused. `hasGenerativeParams(props)` tells you whether a set of props needs signing.

## `<PicshaUploadWidget>`

A drag-and-drop uploader built on [Uppy](https://uppy.io). Each file is uploaded straight to storage, then registered as an asset; `onUploadSuccess` receives the registered asset.

```tsx
import { PicshaUploadWidget } from '@picsha-ai/react';

<PicshaUploadWidget
    apiUrl="https://api.picsha.ai"
    getToken={async () => getSessionToken()}
    onUploadSuccess={(asset) => console.log('Uploaded', asset.id)}
    onError={(err) => console.error(err)}
    config={{ tags: ['spring-campaign'], metadata: { shoot: 'A12' } }}
/>
```

`getToken` returns the bearer token sent with each request. Do not put a secret API key in browser code: return a short-lived session token for the signed-in user.

### Props

| Prop | Type | Default | Notes |
|---|---|---|---|
| `apiUrl` | `string` | | Required. Your API origin. |
| `getToken` | `() => Promise<string \| null>` | | Bearer token for upload and registration requests. |
| `onUploadSuccess` | `(asset) => void` | | Called once per file, after it is registered. |
| `onError` | `(error: Error) => void` | | |
| `onIsUploadingChange` | `(isUploading: boolean) => void` | | `true` when a batch starts, `false` when it completes or is cancelled. |
| `config` | `object` | `{}` | `tags` and `metadata` are stored on each asset; other keys are sent as the asset's `config`. |
| `useResumable` | `boolean` | `false` | Use resumable (tus) uploads. Recommended for large files. |
| `maxFileSize` | `number` | 2 GB | In bytes. |
| `autoProceed` | `boolean` | `false` | Start uploading as soon as files are added. |
| `theme` | `'light' \| 'dark' \| 'auto'` | `'dark'` | |
| `width`, `height` | `string \| number` | `'100%'`, `450` | |
| `orgId` | `string` | | Sent as metadata with resumable uploads. |
| `companionUrl` | `string` | | URL of an [Uppy Companion](https://uppy.io/docs/companion/) server. Adds cloud import tabs. |
| `companionSources` | `PicshaRemoteSource[]` | `['Dropbox', 'GoogleDrive', 'Url']` | Each source also needs credentials on your Companion server. |

## Development

```bash
npm install
npm run build
```

## Documentation

Full API and delivery documentation: [picsha.ai/docs](https://www.picsha.ai/docs?utm_source=github&utm_medium=readme&utm_campaign=react-sdk).

## License

[MIT](LICENSE)
