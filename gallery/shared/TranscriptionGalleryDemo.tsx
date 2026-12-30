import { TranscriptView } from '../sources/transcription/src/transcription/TranscriptView';
import { createTranscriptionDemo } from '../sources/transcription/src/transcription/createTranscriptionDemo';
import { createGalleryDemo, type GalleryDemoViewProps } from './createGalleryDemo';
import { TranscriptionIntroduction } from './TranscriptionIntroduction';

const View = (props: GalleryDemoViewProps<ReturnType<typeof createTranscriptionDemo>>) => (
  <TranscriptView {...props} introduction={<TranscriptionIntroduction />} />
);

export const TranscriptionGalleryDemo = createGalleryDemo({
  captureMode: 'single-source',
  createRuntime: createTranscriptionDemo,
  View,
});
