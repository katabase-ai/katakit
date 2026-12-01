/** A particular recording or live stream with one audio time reference. */
export type AudioSource = {
  id: string;
  /** Wall-clock instant corresponding to audio offset zero. */
  startedAt: Date;
  /** Application-defined metadata, such as a description or timing explanation. */
  meta?: any;
};

/** An audio span; absent offsets remain unknown rather than defaulting to zero. */
export type AudioSegment = {
  audioSourceId: string;
  startMs?: number;
  endMs?: number;
};

/** An identified linguistic word, not a model token. Preserve its supplied spelling. */
export type Word = {
  id: string;
  text: string;
  audio?: AudioSegment;
  speakerId?: string;
};

/** Either authoritative text or an ordered composition, never two writable text values. */
export type UtteranceContent =
  | { kind: 'text'; text: string }
  | {
      kind: 'words';
      wordIds: readonly string[];
      /** Literal separator between words; defaults to ''. No whitespace is inferred. */
      separator?: string;
    };

/** One speaker's speech span under the producer's explicit segmentation rule. */
export type Utterance = {
  id: string;
  content: UtteranceContent;
  audio?: AudioSegment;
  speakerId?: string;
};

/** Either authoritative text or an ordered composition of utterances. */
export type TurnContent =
  | { kind: 'text'; text: string }
  | {
      kind: 'utterances';
      utteranceIds: readonly string[];
      /** Literal separator between utterances; defaults to ''. */
      separator?: string;
    };

/** One speaker's conversational contribution under the producer's turn policy. */
export type Turn = {
  id: string;
  content: TurnContent;
  audio?: AudioSegment;
  speakerId?: string;
};
