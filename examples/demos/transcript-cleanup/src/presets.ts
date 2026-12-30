/** Each preset is an actual model instruction, not a fabricated sample response. */
export const cleanupPresets = {
  'Clean transcript': {
    description: 'Punctuation, casing, and paragraph breaks without a rewrite.',
    prompt:
      'Edit the dictated transcript for punctuation, capitalization, and paragraph breaks. Preserve the speaker’s words, repetitions, uncertainty, and self-corrections. Do not summarize, add information, or answer the speaker. Return only the edited text.',
  },
  Message: {
    description: 'Make a readable, natural message while keeping the speaker’s intent.',
    prompt:
      'Turn the dictated transcript into a clear, conversational message. Remove filler words and abandoned repetitions, fix grammar and punctuation, and keep the speaker’s tone. Preserve names, dates, commitments, uncertainty, and the final version of any correction. Do not invent a recipient or new facts. Return only the message.',
  },
  Email: {
    description: 'Shape the dictation into an email without inventing details.',
    prompt:
      'Format the dictated transcript as an email. Use short paragraphs, a greeting or sign-off only when the dictation gives enough context, and a natural professional tone. Remove fillers and fix grammar. Preserve the speaker’s actual facts and uncertainty; do not invent recipients, dates, or commitments. Return only the email.',
  },
  'Bullet points': {
    description: 'Organize the same ideas into concise bullets.',
    prompt:
      'Format the dictated transcript into concise bullet points. Preserve every distinct point, qualification, name, and date; reflect self-corrections rather than repeating superseded information. Do not add a summary, infer an action item, or invent details. Return only the bullet list.',
  },
} as const;

export type CleanupPreset = keyof typeof cleanupPresets | 'Custom';
export const promptFor = (preset: CleanupPreset, custom: string) =>
  preset === 'Custom' ? custom.trim() : cleanupPresets[preset].prompt;
