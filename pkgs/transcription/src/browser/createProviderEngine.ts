import { moonshine } from '../adapters/moonshine/moonshine';
import { whisper } from '../adapters/whisper/whisper';
import type { TranscriptionModelId } from './catalog';
import { checkBrowserSupport } from './support';
import { transcriptionAssetUrl } from './assetUrls';
import type { TranscriptionEngine } from '../lifecycle/types';

/** Load a provider inside its execution context; all SDK details stay in the utility. */
export const createProviderEngine =
  (model: TranscriptionModelId, assetsBaseUrl: string): TranscriptionEngine =>
  async events => {
    checkBrowserSupport(model);
    return (
      model === 'whisper-tiny'
        ? whisper({
            createWorker: () =>
              new Worker(transcriptionAssetUrl(assetsBaseUrl, 'whisper-worker.js'), {
                type: 'module',
              }),
          })
        : moonshine({
            model:
              model === 'moonshine-tiny'
                ? 'tiny'
                : model === 'moonshine-medium'
                  ? 'medium'
                  : 'small',
            loadSdk: () =>
              import(/* @vite-ignore */ transcriptionAssetUrl(assetsBaseUrl, 'moonshine/index.js')),
          })
    )(events);
  };
