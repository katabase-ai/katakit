export const sources = [
  {
    value: 'microphone',
    label: 'Microphone',
    description: 'Transcribe your voice or a conversation in the room using your microphone.',
  },
  {
    value: 'tab',
    label: 'Tab audio',
    description:
      "Transcribe speech from another browser tab. You'll need to choose the tab and confirm “Share with audio”.",
  },
  {
    value: 'clip',
    label: 'Uploaded clip',
    description:
      'Choose an audio or video file from your device. It plays aloud as it’s transcribed. The file stays on your device.',
  },
] as const;
