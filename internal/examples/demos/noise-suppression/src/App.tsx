import { createRoot } from 'react-dom/client';
import { NoiseSuppression } from './NoiseSuppression';
import './standalone.css';

createRoot(document.getElementById('root')!).render(<NoiseSuppression />);
