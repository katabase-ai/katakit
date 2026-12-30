/**
 * Requirements for the current microphone/text demos, not connection readiness or active capture.
 * Remote inference explicitly declares text processing; it never implies sending microphone audio.
 */
export type GalleryRequiredCapabilities = {
  readonly microphone: true;
  readonly localTranscription: { readonly audio: 'device' };
  readonly remoteModel?: { readonly transcribedText: 'cloud' };
};

/** Presentation derived from requirements, never independently declared by a demo. */
export type GalleryDataHandling = {
  readonly audio: 'device';
  readonly transcribedText: 'device' | 'cloud';
};

export const galleryDataHandling = (
  requirements: GalleryRequiredCapabilities
): GalleryDataHandling => ({
  audio: requirements.localTranscription.audio,
  transcribedText: requirements.remoteModel?.transcribedText ?? 'device',
});

/** Tests a declared requirement without downloading, connecting, or probing a provider. */
export const requiresGalleryCapability = (
  requirements: GalleryRequiredCapabilities,
  capability: keyof GalleryRequiredCapabilities
) => requirements[capability] !== undefined;

/** Navigation sections in display order; hosts still select which demos to publish. */
export const galleryDemoSections = ['Basics', 'Games', 'Meetings'] as const;
export type GalleryDemoSection = (typeof galleryDemoSections)[number];

export type GalleryDemoMetadata = {
  readonly id: string;
  readonly sourcePath: string;
  readonly title: string;
  readonly section: GalleryDemoSection;
  readonly description: string;
  readonly requiredCapabilities: GalleryRequiredCapabilities;
  readonly tags: readonly ('game' | 'transcription' | 'productivity')[];
  /** Directory name for a local copy; only demos with their own example directory have one. */
  readonly copyDirectory?: string;
  readonly load: () => Promise<{ default: import('react').ComponentType }>;
};

/**
 * Named entries pair metadata with loaders independent of display order.
 * Browser/runtime imports occur only inside loaders, never while reading metadata.
 */
export const transcriptionDemoDetails = {
  id: 'transcription',
  sourcePath: 'examples/demos/transcription',
  copyDirectory: 'local-transcription',
  title: 'Transcription',
  section: 'Basics',
  description: 'Transcribe your microphone, a shared tab, or a local clip on this device.',
  requiredCapabilities: { microphone: true, localTranscription: { audio: 'device' } },
  tags: ['transcription'],
  load: async () => ({
    default: (await import('./TranscriptionGalleryDemo')).TranscriptionGalleryDemo,
  }),
} as const satisfies GalleryDemoMetadata;
export const transcriptCleanupDemoDetails = {
  id: 'transcript-cleanup',
  sourcePath: 'examples/demos/transcript-cleanup',
  copyDirectory: 'transcript-cleanup',
  title: 'Transcript cleanup',
  section: 'Basics',
  description:
    'Speak, choose a cleanup prompt, then compare the model’s result with your original transcript.',
  requiredCapabilities: {
    microphone: true,
    localTranscription: { audio: 'device' },
    remoteModel: { transcribedText: 'cloud' },
  },
  tags: ['transcription', 'productivity'],
  load: async () => ({
    default: (await import('./CleanupGalleryDemo')).CleanupGalleryDemo,
  }),
} as const satisfies GalleryDemoMetadata;
export const sideBySideDemoDetails = {
  id: 'side-by-side-transcription',
  sourcePath: 'examples/demos/side-by-side-transcription',
  copyDirectory: 'side-by-side-transcription',
  title: 'Side-by-side transcription',
  section: 'Basics',
  description:
    'Say a sentence once. Compare how two models transcribe the same audio, from the first draft to the finished turn.',
  requiredCapabilities: { microphone: true, localTranscription: { audio: 'device' } },
  tags: ['transcription'],
  load: async () => ({
    default: (await import('./SideBySideGalleryDemo')).SideBySideGalleryDemo,
  }),
} as const satisfies GalleryDemoMetadata;
export const bingoDemoDetails = {
  id: 'bingo',
  sourcePath: 'examples/demos/bingo',
  copyDirectory: 'conversation-bingo',
  title: 'Bingo',
  section: 'Games',
  description: 'Say it in the conversation. See it on the card. Five in a row wins!',
  requiredCapabilities: { microphone: true, localTranscription: { audio: 'device' } },
  tags: ['game'],
  load: async () => ({ default: (await import('./BingoGalleryDemo')).BingoGalleryDemo }),
} as const satisfies GalleryDemoMetadata;
export const notesDemoDetails = {
  id: 'notes',
  sourcePath: 'examples/demos/notes',
  copyDirectory: 'structured-notes',
  title: 'Structured notes',
  section: 'Meetings',
  description: 'Talk through a plan. Notes take shape as you finish each thought.',
  requiredCapabilities: {
    microphone: true,
    localTranscription: { audio: 'device' },
    remoteModel: { transcribedText: 'cloud' },
  },
  tags: ['productivity'],
  load: async () => ({ default: (await import('./NotesGalleryDemo')).NotesGalleryDemo }),
} as const satisfies GalleryDemoMetadata;
export const colorClashDemoDetails = {
  id: 'color-clash',
  sourcePath: 'examples/demos/color-clash',
  copyDirectory: 'color-clash',
  title: 'Color clash',
  section: 'Games',
  description: 'Say the ink color, not the word. Speech stays on your device.',
  requiredCapabilities: { microphone: true, localTranscription: { audio: 'device' } },
  tags: ['game'],
  load: async () => ({ default: (await import('./ColorClashGalleryDemo')).ColorClashGalleryDemo }),
} as const satisfies GalleryDemoMetadata;
export const wordRushDemoDetails = {
  id: 'word-rush',
  sourcePath: 'examples/demos/word-rush',
  copyDirectory: 'word-rush',
  title: 'Word rush',
  section: 'Games',
  description: 'Race the clock and collect spoken answers on a shared sticky-note board.',
  requiredCapabilities: {
    microphone: true,
    localTranscription: { audio: 'device' },
    remoteModel: { transcribedText: 'cloud' },
  },
  tags: ['game'],
  load: async () => ({ default: (await import('./WordRushGalleryDemo')).WordRushGalleryDemo }),
} as const satisfies GalleryDemoMetadata;

export const listExtractionDemoDetails = {
  id: 'list-extraction',
  sourcePath: 'examples/demos/list-extraction',
  copyDirectory: 'list-extraction',
  title: 'List extraction',
  section: 'Meetings',
  description: 'Tell it what to keep. Speak freely and collect selective lists.',
  requiredCapabilities: {
    microphone: true,
    localTranscription: { audio: 'device' },
    remoteModel: { transcribedText: 'cloud' },
  },
  tags: ['productivity'],
  load: async () => ({
    default: (await import('./ListExtractionGalleryDemo')).ListExtractionGalleryDemo,
  }),
} as const satisfies GalleryDemoMetadata;

export const topicDetectionDemoDetails = {
  id: 'topic-detection',
  sourcePath: 'examples/demos/topic-detection',
  title: 'Topic detection',
  section: 'Meetings',
  description:
    'Combine microphones, clips, and shared tabs in one transcript. Confirm or edit the topic as the conversation develops.',
  requiredCapabilities: {
    microphone: true,
    localTranscription: { audio: 'device' },
    remoteModel: { transcribedText: 'cloud' },
  },
  tags: ['productivity'],
  load: async () => ({
    default: (await import('./TopicDetectionGalleryDemo')).TopicDetectionGalleryDemo,
  }),
} as const satisfies GalleryDemoMetadata;

/** Ordered directory for gallery hosts; the named loaders do not depend on these positions. */
export const galleryDemoDetails = /* @__PURE__ */ [
  transcriptionDemoDetails,
  transcriptCleanupDemoDetails,
  sideBySideDemoDetails,
  colorClashDemoDetails,
  bingoDemoDetails,
  wordRushDemoDetails,
  notesDemoDetails,
  listExtractionDemoDetails,
  topicDetectionDemoDetails,
] satisfies readonly GalleryDemoMetadata[];
