import { createRoot } from 'react-dom/client';
import { Transcription } from './transcription/transcription';
import './standalone.css';

createRoot(document.getElementById('root')!).render(<Transcription />);
