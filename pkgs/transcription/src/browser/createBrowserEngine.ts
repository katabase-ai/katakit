import { workerEngine } from './worker/engine';
import { createProviderEngine } from './createProviderEngine';
import { defaultTranscriptionModel, type TranscriptionModelId } from './catalog';
import { checkBrowserSupport } from './support';
import { defaultTranscriptionAssetsBaseUrl, transcriptionAssetUrl } from './assetUrls';
import type { TranscriptionEngine } from '../lifecycle/types';

export type BrowserEngineOptions = {
  model?: TranscriptionModelId;
  /** Directory served/copied by transcriptionAssetsPlugin or copyTranscriptionAssets. */
  assetsBaseUrl?: string;
};

/** Choose the browser execution context and own its packaged recognition worker. */
export const createBrowserRecognitionEngine = (
  options: BrowserEngineOptions
): TranscriptionEngine => {
  const model = options.model ?? defaultTranscriptionModel;
  const base = options.assetsBaseUrl ?? defaultTranscriptionAssetsBaseUrl;
  return async events => {
    checkBrowserSupport(model);
    return (
      model === 'whisper-tiny'
        ? createProviderEngine(model, base)
        : workerEngine({
            model,
            assetsBaseUrl: transcriptionAssetUrl(base, ''),
            createWorker: () =>
              new Worker(transcriptionAssetUrl(base, 'transcription-worker.js'), {
                type: 'module',
              }),
          })
    )(events);
  };
};
