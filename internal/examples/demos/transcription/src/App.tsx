import { createRoot } from 'react-dom/client';
import { SideBySideTranscription, Transcription } from './transcription/transcription';
import './standalone.css';

const root = document.getElementById('root')!;
createRoot(root).render(
  root.hasAttribute('data-comparison') ? <SideBySideTranscription /> : <Transcription />
);
