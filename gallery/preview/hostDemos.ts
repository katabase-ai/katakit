import { galleryDemos as published, registerGalleryDemo } from '../shared/galleryDemos';
import type { GalleryDemoMetadata } from '../shared/galleryDemoDetails';

// Move into the public catalogue after the processor package and demo snapshot ship.
export const noiseSuppression = {
  id: 'noise-suppression',
  title: 'Noise suppression',
  section: 'Basics',
  sourcePath: 'internal/examples/demos/noise-suppression',
  description:
    'Play a noisy sample and switch tracks to hear what RNNoise changes. Or try your own audio.',
  requiredCapabilities: { microphone: 'optional', localAudioProcessing: { audio: 'device' } },
  tags: ['audio'],
  load: async () => ({
    default: (await import('./NoiseSuppressionGalleryDemo')).NoiseSuppressionGalleryDemo,
  }),
} as const satisfies GalleryDemoMetadata;

export const galleryDemos = [...published, registerGalleryDemo(noiseSuppression)];
