import { createTranscriber } from '../lifecycle/createTranscriber';
import type { TranscriptionCallbacks } from '../lifecycle/types';
import { createBrowserRecognitionEngine, type BrowserEngineOptions } from './createBrowserEngine';

export type BrowserTranscriberOptions = TranscriptionCallbacks & BrowserEngineOptions;

export const createBrowserTranscriber = (options: BrowserTranscriberOptions) =>
  createTranscriber({ ...options, engine: createBrowserRecognitionEngine(options) });
