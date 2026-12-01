import { installWhisperWorker } from '../adapters/whisper/worker';

installWhisperWorker(self, new URL(/* @vite-ignore */ './onnx/', import.meta.url).href);
