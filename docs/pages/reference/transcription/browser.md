# Browser setup and microphone capture

The browser helpers in `@katakit/transcription/browser` capture audio and recognize it locally. Before starting a microphone session, serve the packaged runtime assets and check the host requirements for the selected model.

## Browser quick start

Install `@katakit/transcription`. With Vite, serve and copy its packaged runtime assets:

```ts
import { defineConfig } from 'vite';
import { transcriptionAssetsPlugin } from '@katakit/transcription/vite';

export default defineConfig({ plugins: [transcriptionAssetsPlugin({ isolate: true })] });
```

Moonshine runs WebAssembly on multiple threads and uses `SharedArrayBuffer` to share memory
between them. Browsers restrict shared memory to **cross-origin isolated** pages, which enforce
stricter rules for interacting with other sites. The page must also use HTTPS or localhost.

`isolate: true` enables this isolation in Vite's development and preview servers by adding two
HTTP response headers:

- **Cross-Origin-Opener-Policy (COOP)**: `Cross-Origin-Opener-Policy: same-origin` separates the
  page from windows opened on other origins. See [COOP on MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy).
- **Cross-Origin-Embedder-Policy (COEP)**: `Cross-Origin-Embedder-Policy: require-corp` requires
  resources loaded from other origins to permit that use through CORS or a Cross-Origin-Resource-Policy
  response header. Resources without that permission are blocked. See [COEP on MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy).

For production, configure your web server or hosting provider to send these headers too;
Vite's setting does not configure the deployed host. Check `window.crossOriginIsolated` in
the browser console on the running page: it should be `true` before starting Moonshine.
Whisper does not require cross-origin isolation. Omit `isolate: true` for Whisper-only applications
or when your host already supplies the headers.

```ts
import { createMicrophoneTranscriber } from '@katakit/transcription/browser';

const input = createMicrophoneTranscriber({
  model: 'moonshine-small',
  onFinal: segment => console.log(segment),
});
await input.start(); // From a user action.
// Later: await input.stop(); await input.dispose();
```

For callback shapes and the difference between `stop()` and `dispose()`, see [transcriber configuration and lifecycle](transcriber.md). For a complete browser application, see the [React starter](../../starters/react-web.md).
