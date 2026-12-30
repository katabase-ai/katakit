// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { StrictMode } from 'react';
import { WordRushDemo } from '../../examples/demos/word-rush/src/WordRushDemo';
import { createWordRushSession } from '../../examples/demos/word-rush/src/word-rush/session';
import {
  WordRushRequestError,
  type WordRushConnection,
} from '../../examples/demos/word-rush/src/wordRushModel';
import type { WordRushCapture } from '../../examples/demos/word-rush/src/WordRushReadiness';
import { developmentDemoAlias } from '../demoSourceAlias';

// The promoted copy still extracts through chat. Both fixtures select the first word.
const completion = (text = 'seal') =>
  developmentDemoAlias.length
    ? {
        answers: { word_0: { type: 'choice', choice: 'begin' } },
      }
    : {
        choices: [
          {
            finish_reason: 'stop',
            message: { content: JSON.stringify({ answers: [{ text, evidence: text }] }) },
          },
        ],
      };
type Request = WordRushConnection['decisions']['requestDecision'];
const judge = (
  extract: Request = async ({ body }) => {
    if (!developmentDemoAlias.length) return completion();
    return {
      answers: Object.fromEntries(
        Object.keys(JSON.parse(body).questions).map(key => [
          key,
          { type: 'choice', choice: key === 'word_0' ? 'begin' : 'outside' },
        ])
      ),
    };
  }
) => ({
  model: 'test',
  maxOutputTokens: 2048,
  requestCompletion: extract,
  maxBodyBytes: 16384,
  decisions: {
    model: 'judge',
    maxQuestions: 16,
    requestDecision: async (input: Parameters<Request>[0]) => {
      const keys = Object.keys(JSON.parse(input.body).questions);
      if (keys[0]?.startsWith('word_')) return extract(input);
      return {
        answers: Object.fromEntries(
          keys.map(key => [key, { type: 'noul', noul: key.startsWith('duplicate_') ? 0 : 1 }])
        ),
      };
    },
  },
});
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(_resolve => {
    resolve = _resolve;
  });
  return { promise, resolve };
};
const sessions: ReturnType<typeof createWordRushSession>[] = [];
const fixture = ({
  capture: changes,
  connect = async () => judge(),
}: {
  capture?: Partial<WordRushCapture>;
  connect?: (input: { signal: AbortSignal }) => Promise<WordRushConnection>;
} = {}) => {
  const session = createWordRushSession();
  sessions.push(session);
  const capture: WordRushCapture = {
    state: { phase: 'running' },
    start: vi.fn(async () => true),
    stop: vi.fn(async () => {}),
    isListening: () => true,
    ...changes,
  };
  const view = render(<WordRushDemo session={session} capture={capture} connect={connect} />);
  return { session, capture, view, connect };
};
const hear = (
  session: ReturnType<typeof createWordRushSession>,
  text = 'seal',
  id: string = crypto.randomUUID()
) => session.ingestSegment({ sourceId: 'mic', id, text });
const note = (text: string) => screen.getByText(text, { selector: '.word-rush-note p' });
const start = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Start round' }));
  await act(async () => {});
};
const end = async () => {
  fireEvent.click(
    screen.getByRole('button', { name: developmentDemoAlias.length ? 'Stop round' : 'End round' })
  );
  await act(async () => {});
};
const settings = () => {
  const name = developmentDemoAlias.length ? 'Word rush settings' : 'Game settings';
  fireEvent.click(screen.getByRole('button', { name }));
  return within(screen.getByRole('dialog', { name }));
};
afterEach(() => {
  cleanup();
  sessions.splice(0).forEach(session => session.close());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('the transcript retains rejected text, shows provisional input, and a new round has a fresh runtime and history', async () => {
  const { session } = fixture();
  const transcript = () => within(screen.getByRole('complementary', { name: 'Transcript' }));
  expect(transcript().getByText('Your words will appear here.')).toBeDefined();
  expect(screen.queryByText('Name ocean animals.')).toBeNull();
  await start();
  const first = session.round$.get()!;
  act(() => session.updateProvisional('maybe a seal'));
  expect(transcript().getByRole('article', { name: 'In progress' }).textContent).toContain(
    'maybe a seal'
  );
  await act(async () => hear(session, '  seal and a bicycle.  '));
  expect(transcript().queryByRole('article', { name: 'In progress' })).toBeNull();
  expect(transcript().getByRole('article', { name: 'Entry 1' }).textContent).toContain(
    '  seal and a bicycle.  '
  );
  expect(note('seal')).toBeDefined();
  expect(Boolean(screen.queryByRole('button', { name: 'Remove seal' }))).toBe(
    !developmentDemoAlias.length
  );
  await act(async () => hear(session, 'seal again'));
  expect(
    transcript()
      .getAllByRole('article')
      .map(item => item.getAttribute('aria-label'))
  ).toEqual(['Entry 2', 'Entry 1']);
  act(() => first.game.remove(first.content$.get()!.notes[0]!.id));
  expect(screen.queryByText('seal', { selector: '.word-rush-note p' })).toBeNull();
  await end();
  expect(transcript().getAllByRole('article')).toHaveLength(2);
  const history = first.events$.getAll();
  fireEvent.click(screen.getByRole('button', { name: 'Next round' }));
  await act(async () => {});
  const next = session.round$.get()!;
  expect(next).not.toBe(first);
  expect(next.content$.get()?.challenge.id).not.toBe(first.content$.get()?.challenge.id);
  expect(first.events$.getAll().slice(0, history.length)).toEqual(history);
  expect(first.events$.getAll().slice(history.length)).toMatchObject([
    { type: 'conversationTurnAdded', text: '  seal and a bicycle.   seal again' },
  ]);
  expect(next.events$.getAll()).toHaveLength(1);
  expect(transcript().queryAllByRole('article')).toHaveLength(0);
});

test.skipIf(!developmentDemoAlias.length)(
  'the compact live transcript follows provisional and finalized speech without duplicating announcements',
  async () => {
    const { session } = fixture();
    const live = () => screen.getByRole('log', { name: 'Live transcript' });
    expect(live().textContent).toBe('');
    expect(live().getAttribute('aria-live')).toBe('off');
    expect(screen.getByRole('heading', { name: 'How many can you name?' })).toBeDefined();
    expect(screen.getByText('Start the round to reveal the category')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Microphone off' }).hasAttribute('disabled')).toBe(
      true
    );
    expect(screen.queryByText('Your answers will appear here.')).toBeNull();
    expect(screen.queryByRole('timer')).toBeNull();
    expect(screen.queryByText('1 min', { selector: '.word-rush-settings-summary' })).toBeNull();
    const dialog = settings();
    expect(
      dialog.getByRole('heading', { name: 'Word rush settings' }).querySelector('svg')
    ).not.toBeNull();
    expect(dialog.queryByText('Category and length apply to a fresh round.')).toBeNull();
    for (const label of ['Category', 'Round length']) {
      const field = dialog.getByText(label).closest('.site-field');
      expect(field?.querySelector('select')).not.toBeNull();
    }
    for (const label of ['30 sec', '1 min', '2 min'])
      expect(dialog.getByRole('option', { name: label })).toBeDefined();
    expect(dialog.queryByRole('option', { name: 'Unlimited' })).toBeNull();
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await start();
    expect(screen.queryByRole('button', { name: 'Microphone off' })).toBeNull();
    expect(screen.getByRole('timer').textContent).toBe('60s');
    expect(screen.getByRole('timer').closest('.word-rush-game-header')).not.toBeNull();
    expect(
      screen.getByRole('button', { name: 'Stop round' }).closest('.word-rush-live-strip')
    ).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'End round' })).toBeNull();
    const header = screen.getByText('Score').closest('.word-rush-game-header');
    expect(header?.querySelector('.word-rush-header-start .word-rush-score')).not.toBeNull();
    expect(header?.querySelector('.word-rush-clock')?.parentElement).toBe(header);
    expect(
      screen.getByText(/Listening\.\.\.Your answers will appear here\./).querySelector('br')
    ).not.toBeNull();
    expect(screen.queryByText('Listening for your ideas…')).toBeNull();
    expect(screen.queryByText('Judge connected.')).toBeNull();
    expect(screen.queryByText(/Accept plants with true bulbs/)).toBeNull();
    expect(screen.queryByText('Name ocean animals.', { selector: '.word-rush-rule' })).toBeNull();
    expect(
      screen
        .getByRole('timer')
        .closest('.word-rush-game-header')
        ?.querySelector('.word-rush-time-bar > div')
    ).not.toBeNull();
    expect(
      screen.getByRole('heading', { name: 'Name ocean animals.' }).closest('.word-rush-board')
    ).not.toBeNull();
    act(() => session.updateProvisional('maybe a seal'));
    expect(live().textContent).toBe(' maybe a seal');
    await act(async () => hear(session, 'seal and a bicycle.'));
    expect(live().textContent).toBe('seal and a bicycle.');
    expect(note('seal').closest('.word-rush-note')?.querySelector('button')).toBeNull();
    await end();
    expect(screen.getByRole('button', { name: 'Microphone off' }).hasAttribute('disabled')).toBe(
      true
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next round' }));
    await act(async () => {});
    expect(live().textContent).toBe('');
  }
);

test.skipIf(!developmentDemoAlias.length)(
  'the idle header shows a selected category but not its duration',
  () => {
    fixture();
    for (const value of ['30', '120', '60']) {
      const dialog = settings();
      fireEvent.change(dialog.getByLabelText('Round length'), { target: { value } });
      fireEvent.click(dialog.getByRole('button', { name: 'Apply' }));
      expect(document.querySelector('.word-rush-settings-summary')).toBeNull();
    }
    const dialog = settings();
    fireEvent.change(dialog.getByLabelText('Category'), { target: { value: 'animals' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Apply' }));
    expect(screen.getByText('Animals', { selector: '.word-rush-settings-summary' })).toBeDefined();
    expect(screen.queryByText('1 min', { selector: '.word-rush-settings-summary' })).toBeNull();
  }
);

test.each([
  ['30', 30],
  ['60', 60],
  ['120', 120],
] as const)(
  'duration %s expires, drains final speech, and keeps the scored board after capture stops',
  async (selection, seconds) => {
    vi.useFakeTimers();
    const { session, capture } = fixture();
    capture.stop = vi.fn(async () => {
      hear(session);
      session.flush();
    });
    const dialog = settings();
    fireEvent.change(dialog.getByLabelText('Round length'), { target: { value: selection } });
    fireEvent.click(dialog.getByRole('button', { name: 'Apply' }));
    await start();
    const timeBar = screen
      .getByRole('timer')
      .closest('.word-rush-game-header')
      ?.querySelector<HTMLElement>('.word-rush-time-bar > div');
    expect(timeBar?.style.width).toBe(developmentDemoAlias.length ? '100%' : undefined);
    expect(
      screen
        .getByRole('button', {
          name: developmentDemoAlias.length ? 'Word rush settings' : 'Game settings',
        })
        .hasAttribute('disabled')
    ).toBe(true);
    await act(async () => vi.advanceTimersByTimeAsync((seconds - 1) * 1000));
    expect(screen.getByRole('timer').textContent).toBe(developmentDemoAlias.length ? '1s' : '0:01');
    expect(developmentDemoAlias.length ? parseFloat(timeBar?.style.width ?? '') : 0).toBeLessThan(
      4
    );
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(capture.stop).toHaveBeenCalledOnce();
    expect(screen.getByRole('timer').textContent).toBe(developmentDemoAlias.length ? '0s' : '0:00');
    expect(timeBar?.style.width).toBe(developmentDemoAlias.length ? '0%' : undefined);
    expect(note('seal')).toBeDefined();
    expect(session.round$.get()?.content$.get()?.phase).toBe('finished');
    await act(async () => vi.advanceTimersByTimeAsync(1400));
    expect(vi.getTimerCount()).toBe(0);
  }
);

test('settings drafts can be cancelled, applying prepares an empty board, and the mic can stop a timed round', async () => {
  const { session } = fixture();
  await start();
  await act(async () => hear(session));
  await end();
  const previous = session.round$.get()!;
  let dialog = settings();
  fireEvent.change(dialog.getByLabelText('Category'), { target: { value: 'animals' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
  expect(session.round$.get()).toBe(previous);
  expect(note('seal')).toBeDefined();
  dialog = settings();
  fireEvent.change(dialog.getByLabelText('Category'), { target: { value: 'animals' } });
  fireEvent.change(dialog.getByLabelText('Round length'), { target: { value: '120' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Apply' }));
  expect(session.round$.get()).toBeNull();
  expect(
    screen.getByRole('heading', {
      name: developmentDemoAlias.length ? 'How many can you name?' : 'Ready when you are.',
    })
  ).toBeDefined();
  vi.useFakeTimers();
  await start();
  await act(async () => vi.advanceTimersByTimeAsync(30000));
  expect(screen.getByRole('timer').textContent).toBe(developmentDemoAlias.length ? '90s' : '1:30');
  expect(session.round$.get()?.content$.get()?.phase).toBe('running');
  await end();
  expect(vi.getTimerCount()).toBe(0);
});

test('Start waits for microphone and judge without consuming round time or accepting setup speech', async () => {
  vi.useFakeTimers();
  const mic = deferred<boolean>();
  const admission = deferred<WordRushConnection>();
  const connect = vi.fn(() => admission.promise);
  const { session } = fixture({ capture: { start: () => mic.promise }, connect });
  await start();
  expect(connect).not.toHaveBeenCalled();
  expect(screen.queryByRole('timer')?.textContent ?? null).toBe(
    developmentDemoAlias.length ? null : '1:00'
  );
  await act(async () => vi.advanceTimersByTimeAsync(120000));
  expect(session.round$.get()).toBeNull();
  expect(screen.queryByRole('timer')?.textContent ?? null).toBe(
    developmentDemoAlias.length ? null : '1:00'
  );
  await act(async () => mic.resolve(true));
  expect(screen.getByText('Connecting judge…')).toBeDefined();
  act(() => hear(session));
  await act(async () => vi.advanceTimersByTimeAsync(120000));
  expect(screen.queryByText('Name ocean animals.')).toBeNull();
  await act(async () => admission.resolve(judge()));
  expect(screen.getByRole('heading', { name: 'Name ocean animals.' })).toBeDefined();
  expect(
    session.round$
      .get()
      ?.events$.getAll()
      .map(event => event.type)
  ).toEqual(['roundStarted']);
});

test.each(['microphone', 'judge'] as const)(
  'cancelling %s setup ignores late readiness and permits a fresh Start',
  async stage => {
    const mic = deferred<boolean>();
    const admission = deferred<WordRushConnection>();
    let micSignal!: AbortSignal;
    let judgeSignal: AbortSignal | undefined;
    const startMic = vi.fn((signal: AbortSignal) => {
      micSignal = signal;
      return stage === 'microphone' ? mic.promise : Promise.resolve(true);
    });
    const connect = vi.fn(({ signal }: { signal: AbortSignal }) => {
      judgeSignal = signal;
      return admission.promise;
    });
    const { session, capture } = fixture({ capture: { start: startMic }, connect });
    await start();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel setup' }));
    await act(async () => {});
    expect(micSignal.aborted).toBe(true);
    expect(stage === 'microphone' || judgeSignal?.aborted).toBe(true);
    await act(async () => {
      mic.resolve(true);
      admission.resolve(judge());
    });
    expect(session.round$.get()).toBeNull();
    expect(capture.stop).toHaveBeenCalledOnce();
    startMic.mockResolvedValue(true);
    connect.mockResolvedValue(judge());
    await start();
    expect(session.round$.get()?.content$.get()?.phase).toBe('running');
  }
);

test.each(['microphone', 'judge'] as const)(
  'unmount during %s setup aborts admission and cannot create a late runtime',
  async stage => {
    const mic = deferred<boolean>();
    const admission = deferred<WordRushConnection>();
    let signal!: AbortSignal;
    const { session, capture, view } = fixture({
      capture: { start: () => (stage === 'microphone' ? mic.promise : Promise.resolve(true)) },
      connect: input => {
        signal = input.signal;
        return admission.promise;
      },
    });
    await start();
    view.unmount();
    await act(async () => {
      mic.resolve(true);
      admission.resolve(judge());
    });
    expect(stage === 'microphone' || signal.aborted).toBe(true);
    expect(session.round$.get()).toBeNull();
    expect(capture.stop).toHaveBeenCalledOnce();
  }
);

test('a microphone failure or loss during admission never starts a round', async () => {
  const admission = deferred<WordRushConnection>();
  const connect = vi.fn(() => admission.promise);
  const { session, capture, view } = fixture({ capture: { start: async () => false }, connect });
  await start();
  expect(connect).not.toHaveBeenCalled();
  expect(screen.getByRole('alert').textContent).toContain('microphone');
  let listening = true;
  capture.start = async () => true;
  capture.isListening = () => listening;
  view.rerender(<WordRushDemo session={session} capture={capture} connect={connect} />);
  await start();
  listening = false;
  await act(async () => admission.resolve(judge()));
  expect(session.round$.get()).toBeNull();
  expect(screen.getByRole('alert').textContent).toContain('stopped during setup');
  expect(session.service$.get().connected).toBe(false);
  listening = true;
  await start();
  expect(connect).toHaveBeenCalledTimes(2);
  expect(session.round$.get()?.content$.get()?.phase).toBe('running');
});

test('a next round waits for both capture stop completion and in-flight judgments', async () => {
  const stopped = deferred<void>();
  const result = deferred<unknown>();
  const { session } = fixture({
    capture: {
      stop: async () => {
        session.flush();
        await stopped.promise;
      },
    },
    connect: async () => judge(() => result.promise),
  });
  await start();
  await act(async () => hear(session));
  await end();
  expect(
    screen
      .getByRole('button', { name: developmentDemoAlias.length ? 'Finishing round' : 'Finishing…' })
      .hasAttribute('disabled')
  ).toBe(true);
  await act(async () => stopped.resolve());
  expect(screen.getByRole('button', { name: 'Next round' }).hasAttribute('disabled')).toBe(true);
  await act(async () => result.resolve(completion()));
  expect(note('seal')).toBeDefined();
  expect(screen.getByRole('button', { name: 'Next round' }).hasAttribute('disabled')).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Next round' }));
  await act(async () => {});
  expect(session.round$.get()?.content$.get()?.phase).toBe('running');
});

test('a ready keyed mount starts once in Strict Mode and survives capture stopping and delayed judging', async () => {
  const session = createWordRushSession();
  sessions.push(session);
  const admission = deferred<WordRushConnection>();
  const judged = deferred<unknown>();
  const connect = vi.fn(() => admission.promise);
  let listening = true;
  const capture: WordRushCapture = {
    state: { phase: 'running' },
    start: vi.fn(async () => {
      listening = true;
      return true;
    }),
    stop: vi.fn(async () => {
      listening = false;
      session.flush();
    }),
    isListening: () => listening,
  };
  const view = render(
    <StrictMode>
      <WordRushDemo session={session} capture={capture} connect={connect} />
    </StrictMode>
  );
  await start();
  expect(session.round$.get()).toBeNull();
  await act(async () => admission.resolve(judge(() => judged.promise)));
  const round = session.round$.get()!;
  expect(round.events$.getAll().filter(event => event.type === 'roundStarted')).toHaveLength(1);
  await act(async () => hear(session));
  await end();
  capture.state = { phase: 'ready' };
  view.rerender(
    <StrictMode>
      <WordRushDemo session={session} capture={capture} connect={connect} />
    </StrictMode>
  );
  expect(session.round$.get()).toBe(round);
  expect(screen.getByRole('button', { name: 'Next round' }).hasAttribute('disabled')).toBe(true);
  await act(async () => judged.resolve(completion()));
  expect(note('seal')).toBeDefined();
  expect(session.round$.get()).toBe(round);
  expect(screen.getByRole('button', { name: 'Next round' }).hasAttribute('disabled')).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Next round' }));
  await act(async () => {});
  const next = session.round$.get()!;
  expect(screen.queryByRole('alert')?.textContent).toBeUndefined();
  expect(next).not.toBe(round);
  expect(next.events$.getAll().filter(event => event.type === 'roundStarted')).toHaveLength(1);
  expect(next.content$.get()?.phase).toBe('running');
  expect(capture.stop).toHaveBeenCalledOnce();
  expect(connect).toHaveBeenCalledOnce();
});

test.each(['microphone', 'round', 'exception'] as const)(
  'failed %s readiness at mount drains capture and permits a fresh admission',
  async failure => {
    const signals: AbortSignal[] = [];
    const connect = vi.fn(async ({ signal }: { signal: AbortSignal }) => {
      signals.push(signal);
      return judge();
    });
    const isListening = vi.fn(() => true);
    if (failure === 'microphone') isListening.mockReturnValueOnce(true).mockReturnValueOnce(false);
    const { session, capture } = fixture({ connect, capture: { isListening } });
    if (failure === 'round') vi.spyOn(session, 'begin').mockReturnValueOnce(false);
    if (failure === 'exception')
      vi.spyOn(session, 'begin').mockImplementationOnce(() => {
        throw new Error('Round startup failed');
      });
    await start();
    expect(session.round$.get()).toBeNull();
    expect(session.service$.get().connected).toBe(false);
    expect(signals[0]?.aborted).toBe(true);
    expect(capture.stop).toHaveBeenCalledOnce();
    expect(screen.getByRole('alert')).toBeDefined();
    await start();
    expect(session.round$.get()?.content$.get()?.phase).toBe('running');
    expect(connect).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  }
);

test('changing inference aborts old work and retains the board until an explicit next Start', async () => {
  const result = deferred<unknown>();
  let requestSignal!: AbortSignal;
  const request = vi
    .fn()
    .mockResolvedValueOnce(completion())
    .mockImplementationOnce(({ signal }: { signal: AbortSignal }) => {
      requestSignal = signal;
      return result.promise;
    });
  const connect = vi.fn(async () => judge(request));
  const { session, capture, view } = fixture({ connect });
  await start();
  await act(async () => hear(session));
  await act(async () => hear(session, 'orca'));
  view.rerender(<WordRushDemo session={session} capture={capture} />);
  await act(async () => {});
  expect(requestSignal.aborted).toBe(true);
  await act(async () => result.resolve(completion('orca')));
  expect(note('seal')).toBeDefined();
  expect(screen.queryByText('orca', { selector: '.word-rush-note p' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Next round' }).hasAttribute('disabled')).toBe(true);
  view.rerender(<WordRushDemo session={session} capture={capture} connect={connect} />);
  expect(connect).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: 'Next round' }));
  await act(async () => {});
  expect(connect).toHaveBeenCalledTimes(2);
});

test('retry retains failed input and terminal allowance survives settings and round disposal', async () => {
  const request = vi
    .fn()
    .mockRejectedValueOnce(new WordRushRequestError('Offline'))
    .mockResolvedValueOnce(completion())
    .mockRejectedValue(new WordRushRequestError('Exhausted', { terminal: true, code: 'quota' }));
  const { session } = fixture({
    connect: async () => judge(request),
  });
  await start();
  await act(async () => hear(session));
  if (developmentDemoAlias.length)
    fireEvent.click(screen.getByRole('button', { name: 'Judging error' }));
  fireEvent.click(screen.getByRole('button', { name: 'Retry judging' }));
  await act(async () => {});
  expect(note('seal')).toBeDefined();
  await act(async () => hear(session));
  await end();
  const dialog = settings();
  fireEvent.change(dialog.getByLabelText('Round length'), { target: { value: '120' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Apply' }));
  expect(session.round$.get()).toBeNull();
  expect(screen.getByRole('alert').textContent).toContain('Exhausted');
  expect(screen.getByRole('button', { name: 'Start round' }).hasAttribute('disabled')).toBe(true);
});

test.skipIf(!developmentDemoAlias.length)(
  'a terminal judging error stays outside the board after settings replace its round',
  async () => {
    const { session } = fixture({
      connect: async () =>
        judge(async () => {
          throw new WordRushRequestError('Exhausted', { terminal: true, code: 'quota' });
        }),
    });
    await start();
    await act(async () => hear(session));
    await end();
    const dialog = settings();
    fireEvent.change(dialog.getByLabelText('Round length'), { target: { value: '120' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Apply' }));
    expect(session.round$.get()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Judging error' }));
    expect(screen.getByText('This failure cannot be retried.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Retry judging' })).toBeNull();
    expect(screen.queryByText('Exhausted', { selector: '.word-rush-connection p' })).toBeNull();
  }
);

test.skipIf(!developmentDemoAlias.length)(
  'a rejected model reply is inspectable only for the failed round, then retry clears it',
  async () => {
    const rejected = {
      answers: { word_0: { type: 'refusal' } },
    };
    const extract = vi.fn().mockResolvedValueOnce(rejected).mockResolvedValue(completion());
    const { session } = fixture({
      connect: async () => judge(extract),
    });
    await start();
    await act(async () => hear(session));
    const round = session.round$.get()!;
    expect(round.judge$.get().failure?.message).toBe(
      'Jev returned an incomplete decision. Try again.'
    );
    expect(JSON.stringify(round.judge$.get())).not.toContain('refusal');
    expect(JSON.stringify(round.events$.getAll())).not.toContain('refusal');
    expect(screen.queryByRole('button', { name: 'Retry judging' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Judging error' }).closest('.word-rush-game')
    ).toBeNull();
    expect(
      screen.queryByText('Jev returned an incomplete decision. Try again.', {
        selector: '.word-rush-connection p',
      })
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Judging error' }));
    const panel = within(screen.getByRole('region', { name: 'Judging error details' }));
    expect(panel.getByText('Jev returned an incomplete decision. Try again.')).toBeDefined();
    expect(panel.getByLabelText('Model response').textContent).toBe(
      JSON.stringify(rejected, null, 2)
    );
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    fireEvent.click(panel.getByRole('button', { name: 'Copy model response' }));
    await act(async () => {});
    expect(writeText).toHaveBeenCalledExactlyOnceWith(JSON.stringify(rejected, null, 2));
    expect(panel.getByRole('status').textContent).toBe('Model response copied.');
    const rejectedWrite = vi.fn(async () => {
      throw new Error('Clipboard unavailable');
    });
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: rejectedWrite } });
    fireEvent.click(panel.getByRole('button', { name: 'Copy model response' }));
    await act(async () => {});
    expect(rejectedWrite).toHaveBeenCalledExactlyOnceWith(JSON.stringify(rejected, null, 2));
    expect(panel.getByRole('alert').textContent).toContain('Select the model response');
    fireEvent.keyDown(panel.getByRole('button', { name: 'Close judging error' }), {
      key: 'Escape',
    });
    expect(screen.queryByRole('region', { name: 'Judging error details' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Judging error' }));
    expect(screen.getByRole('button', { name: 'Copy model response' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Retry judging' }));
    await act(async () => {});
    expect(screen.queryByRole('button', { name: 'Judging error' })).toBeNull();
    expect(note('seal')).toBeDefined();
    expect(extract).toHaveBeenCalledTimes(2);
  }
);

test.skipIf(!developmentDemoAlias.length)(
  'transport failures show no model response in the floating panel',
  async () => {
    const { session } = fixture({
      connect: async () =>
        judge(async () => {
          throw new WordRushRequestError('Offline');
        }),
    });
    await start();
    await act(async () => hear(session));
    fireEvent.click(screen.getByRole('button', { name: 'Judging error' }));
    expect(screen.getByText('No model response available.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Copy model response' })).toBeNull();
    expect(screen.queryByText('Offline', { selector: '.word-rush-connection p' })).toBeNull();
  }
);

test('without a judge Start is disabled and no alternate input or judging mode appears', () => {
  const { session, capture, view } = fixture();
  view.rerender(<WordRushDemo session={session} capture={capture} />);
  expect(screen.getByRole('button', { name: 'Start round' }).hasAttribute('disabled')).toBe(true);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
});

test('restart-required judging failures reconnect on the next Start, and manual ending freezes the display', async () => {
  vi.useFakeTimers();
  const connect = vi.fn(async () =>
    judge(async () => {
      throw new WordRushRequestError('Reconnect', { restart: true });
    })
  );
  const { session } = fixture({ connect });
  await start();
  await act(async () => hear(session));
  await act(async () => vi.advanceTimersByTimeAsync(10000));
  await end();
  await act(async () => vi.advanceTimersByTimeAsync(10000));
  expect(screen.getByRole('timer').textContent).toBe(developmentDemoAlias.length ? '50s' : '0:50');
  fireEvent.click(screen.getByRole('button', { name: 'Next round' }));
  await act(async () => {});
  expect(connect).toHaveBeenCalledTimes(2);
  expect(session.round$.get()?.content$.get()?.phase).toBe('running');
});
