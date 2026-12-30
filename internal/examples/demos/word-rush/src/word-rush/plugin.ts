import {
  EventLogPlugin,
  makeEffect,
  makeKatakitPlugin,
  property,
  skipReplay,
  START,
} from '@katakit/core';
import { BehaviorSubject, filter, merge, scan, startWith, Subject } from 'rxjs';
import { answerKey, drawChallenge, findChallenge, type Challenge } from '../challenges';
import {
  WordRushRequestError,
  extractWordRushCandidates,
  judgeWordRushCandidates,
  qualificationThreshold,
  takeFailedResponse,
  type RetryWait,
  type WordRushConnection,
  type WordRushJudgment,
} from '../wordRushModel';
import type {
  ProvisionalTranscriptionSegment,
  TranscriptionSegment,
} from '@katakit/transcript-ingestion';
import { TranscriptIngestionPlugin } from './transcript';
import type {
  WordRushEvent,
  WordRushNote,
  RoundEndingStartedEvent,
  JudgmentsAcceptedEvent,
  RoundStartedEvent,
  RoundInputSealedEvent,
  AnswerRemovedEvent,
} from './events';

export type RoundSettings = { category: string; seconds: number | null };
export type RoundContent = {
  roundId: string;
  challenge: Challenge;
  seconds: number | null;
  deadline: number | null;
  endedAt: number | null;
  phase: 'running' | 'finishing' | 'finished';
  notes: readonly WordRushNote[];
  judgments: readonly WordRushJudgment[];
  removed: readonly string[];
  cursor: number;
};
export type JudgeStatus = {
  busy: boolean;
  connected: boolean;
  feedback: string;
  failure?: WordRushRequestError;
  retryWait?: RetryWait;
};

const project = (state: RoundContent | null, event: WordRushEvent): RoundContent => {
  if (event.type === 'roundStarted')
    return {
      roundId: event.roundId,
      challenge: event.challenge,
      seconds: event.seconds,
      deadline: event.deadline,
      endedAt: null,
      phase: 'running',
      notes: [],
      judgments: [],
      removed: [],
      cursor: 0,
    };
  if (!state) throw new Error('Missing opening Word Rush round.');
  switch (event.type) {
    case 'judgmentsAccepted':
      return {
        ...state,
        notes: [...state.notes, ...event.notes],
        judgments: [...state.judgments, ...event.judgments],
        cursor: event.cursor,
      };
    case 'answerRemoved': {
      const note = state.notes.find(note => note.id === event.id);
      return note
        ? {
            ...state,
            notes: state.notes.filter(note => note.id !== event.id),
            removed: [...state.removed, note.text],
          }
        : state;
    }
    case 'roundEndingStarted':
      return { ...state, phase: 'finishing', endedAt: event.at };
    case 'roundInputSealed':
      return { ...state, phase: 'finished' };
  }
};

/** One round owns judging and its deadline. Construction and START never resume recorded work. */
export const WordRushPlugin = makeKatakitPlugin({
  type: 'WordRush',
  configure: (_options: {}) => ({
    status: new BehaviorSubject<JudgeStatus>({ busy: false, connected: false, feedback: '' }),
    wake: new Subject<void>(),
  }),
  observables: ({ getObservables, options }) => ({
    content$: property(
      getObservables(EventLogPlugin).events$.pipe(
        filter((event): event is WordRushEvent =>
          [
            'roundStarted',
            'judgmentsAccepted',
            'answerRemoved',
            'roundEndingStarted',
            'roundInputSealed',
          ].includes(event.type)
        ),
        scan(project, null as RoundContent | null),
        startWith(null as RoundContent | null)
      )
    ),
    judge$: property(options.status.asObservable()),
  }),
  methods: ({ getMethods, getObservables, observables: { content$ }, options }) => {
    const { emitEvent } = getMethods(EventLogPlugin);
    const input = getMethods(TranscriptIngestionPlugin);
    const { collectedTranscriptionSegments$: transcript$, provisionalTranscriptionSegment$ } =
      getObservables(TranscriptIngestionPlugin);
    let connection: WordRushConnection | undefined;
    let controller: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failedResponse: string | undefined;
    let closed = false;
    // Live admission belongs to the game. Restoring a running round never reopens capture.
    let accepting = false;
    const status = (update: Partial<JudgeStatus>) =>
      options.status.next({ ...options.status.value, ...update });
    const cancelRequest = () => {
      controller?.abort();
      controller = undefined;
      status({ busy: false, retryWait: undefined });
    };
    const finish = () => {
      if (closed || content$.get()?.phase !== 'running') return;
      clearTimeout(timer);
      emitEvent({ type: 'roundEndingStarted', at: Date.now() } satisfies Omit<
        RoundEndingStartedEvent,
        'meta'
      >);
    };
    const connect = (next: WordRushConnection) => {
      if (closed) return;
      cancelRequest();
      failedResponse = undefined;
      connection = next;
      status({ connected: true, failure: undefined });
      options.wake.next();
    };
    const accept = (judgments: WordRushJudgment[], cursor: number) => {
      const content = content$.get()!;
      const answers = judgments.filter(answer => answer.probability >= qualificationThreshold);
      const keys = new Set(
        [...content.notes.map(note => note.text), ...content.removed].map(answerKey)
      );
      const notes: WordRushNote[] = [];
      for (const answer of answers) {
        const key = answerKey(answer.text);
        if (!key || keys.has(key) || (answer.duplicateProbability ?? 0) >= qualificationThreshold)
          continue;
        keys.add(key);
        notes.push({ text: answer.text, evidence: answer.evidence, id: crypto.randomUUID() });
      }
      emitEvent({ type: 'judgmentsAccepted', notes, judgments, cursor } satisfies Omit<
        JudgmentsAcceptedEvent,
        'meta'
      >);
      status({
        feedback: notes.length
          ? `Added ${notes.length} ${notes.length === 1 ? 'answer' : 'answers'}.`
          : answers.length
            ? 'Already on the board.'
            : 'No new qualifying answers.',
      });
    };
    return {
      /** Start a fresh history only after the application has admitted both services. */
      begin: (settings: RoundSettings, next: WordRushConnection, previousChallengeId?: string) => {
        if (closed || content$.get()) return;
        if (
          settings.seconds !== null &&
          (!Number.isFinite(settings.seconds) || settings.seconds <= 0)
        )
          return;
        const challenge =
          previousChallengeId || settings.category
            ? drawChallenge(settings.category, previousChallengeId)
            : findChallenge('animals-01');
        const deadline = settings.seconds === null ? null : Date.now() + settings.seconds * 1000;
        emitEvent({
          type: 'roundStarted',
          roundId: crypto.randomUUID(),
          challenge: structuredClone(challenge),
          seconds: settings.seconds,
          deadline,
        } satisfies Omit<RoundStartedEvent, 'meta'>);
        accepting = true;
        if (deadline !== null) timer = setTimeout(finish, Math.max(0, deadline - Date.now()));
        connect(next);
      },
      /** Explicit resumption judges recorded pending input, without reopening capture or the clock. */
      connect,
      finish,
      ingestTranscriptionSegment: (segment: TranscriptionSegment) => {
        if (closed || !accepting || !segment.text.trim()) return false;
        input.ingestTranscriptionSegment(segment);
        return true;
      },
      updateProvisional: (segment: ProvisionalTranscriptionSegment) => {
        if (!closed && accepting) input.updateProvisionalTranscriptionSegment(segment);
      },
      sealInput: () => {
        if (closed || !content$.get() || content$.get()?.phase === 'finished') return;
        finish();
        accepting = false;
        const provisional = provisionalTranscriptionSegment$.get();
        if (provisional?.text)
          input.updateProvisionalTranscriptionSegment({ ...provisional, text: '' });
        emitEvent({ type: 'roundInputSealed' } satisfies Omit<RoundInputSealedEvent, 'meta'>);
      },
      remove: (id: string) => {
        if (!closed && content$.get()?.notes.some(note => note.id === id))
          emitEvent({ type: 'answerRemoved', id } satisfies Omit<AnswerRemovedEvent, 'meta'>);
      },
      retry: () => {
        if (closed || options.status.value.failure?.policy.terminal) return;
        failedResponse = undefined;
        status({ failure: undefined });
        options.wake.next();
      },
      failedResponse: () => failedResponse,
      disconnect: () => {
        if (closed) return;
        cancelRequest();
        failedResponse = undefined;
        connection = undefined;
        status({ connected: false, failure: undefined });
        finish();
      },
      process: async () => {
        if (
          closed ||
          controller ||
          !connection ||
          options.status.value.failure ||
          !content$.get() ||
          content$.get()!.cursor >= transcript$.get().length
        )
          return;
        const activeConnection = connection;
        const abort = new AbortController();
        controller = abort;
        status({ busy: true });
        try {
          while (!abort.signal.aborted) {
            const content = content$.get()!;
            const segments = transcript$.get();
            if (content.cursor >= segments.length) break;
            let end = content.cursor;
            let text = '';
            while (
              end < segments.length &&
              (end === content.cursor || text.length + segments[end]!.text.length < 3000)
            )
              text += `${text ? '\n' : ''}${segments[end++]!.text}`;
            const input = {
              challenge: content.challenge,
              text,
              connection: activeConnection,
              signal: abort.signal,
              onRetryWait: (retryWait?: RetryWait) => {
                if (!closed && controller === abort) status({ retryWait });
              },
            };
            const candidates = await extractWordRushCandidates(input);
            if (closed || abort.signal.aborted) return;
            const judgments = await judgeWordRushCandidates({
              ...input,
              candidates,
              excluded: [...content.notes.map(note => note.text), ...content.removed],
            });
            if (closed || abort.signal.aborted) return;
            // Accept against the current board so a removal during a request remains excluded.
            accept(judgments, end);
          }
        } catch (error) {
          if (closed || abort.signal.aborted) return;
          const failure =
            error instanceof WordRushRequestError
              ? error
              : new WordRushRequestError('Judging is delayed. Try again.');
          failedResponse = takeFailedResponse(failure);
          status({ failure });
          activeConnection.reportFailure?.(failure);
        } finally {
          if (controller === abort) {
            controller = undefined;
            status({ busy: false, retryWait: undefined });
          }
        }
      },
      [START]: () => () => {
        closed = true;
        accepting = false;
        clearTimeout(timer);
        cancelRequest();
        failedResponse = undefined;
        options.status.complete();
        options.wake.complete();
      },
    };
  },
  effects: ({ getObservables, options, methods }) => [
    makeEffect({
      on: merge(
        getObservables(TranscriptIngestionPlugin).transcriptionSegments$.pipe(skipReplay()),
        options.wake
      ),
      // The single-flight loop retains every pending segment. A replaced connection can
      // start immediately even if its old transport never settles after cancellation.
      handler: () => {
        void methods.process();
      },
      backpressure: 'latest',
    }),
  ],
});
