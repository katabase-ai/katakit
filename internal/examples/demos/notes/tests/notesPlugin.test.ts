import { afterEach, describe, expect, it, vi } from 'vitest';
import * as v from 'valibot';
import { EventLogPlugin, makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { createNotesDemo } from '../src/createNotesDemo';
import { makeNotesPlugin } from '../src/notesPlugin';
import { readNotesEvent } from '../src/notesEvents';
import {
  createNotesRequest,
  NotesRequestError,
  NotesResultSchema,
  type NotesConnection,
} from '../src/notesModel';

// Hosts hand back the provider's response body; the example reads its own result out of it.
const completion = (result: unknown, finish_reason = 'stop') => ({
  choices: [{ finish_reason, message: { content: JSON.stringify(result) } }],
});

const setup = (
  requestCompletion: NotesConnection['requestCompletion'],
  reportFailure?: NotesConnection['reportFailure']
) => {
  const runtime = createNotesDemo();
  const methods = runtime.notes;
  const input = runtime;
  methods.connect({
    model: 'z-ai/glm-5.3',
    maxBodyBytes: 16_384,
    maxOutputTokens: 1024,
    requestCompletion,
    reportFailure,
  });
  return {
    methods,
    input,
    runtime,
    ...runtime,
    turn: (text: string, id: string = crypto.randomUUID()) => {
      input.ingestSegment({ sourceId: 'test', id, text });
      input.completeTurn();
    },
    close: runtime.close,
  };
};

afterEach(() => vi.useRealTimers());

describe('structured notes', () => {
  it('restores the complete history before startup and does not repeat completed work after startup', async () => {
    const request = vi
      .fn<NotesConnection['requestCompletion']>()
      .mockResolvedValue(completion({ additions: [{ text: 'Keep this decision' }], rewords: [] }));
    const demo = setup(request);
    demo.updateProvisional('Keep this');
    demo.turn('Keep this decision');
    await expect.poll(() => demo.cursor$.get()).toBe(1);
    demo.close();
    const history = JSON.parse(JSON.stringify(demo.events$.getAll())).map(readNotesEvent);
    const transcript = makeTranscriptIngestionPlugin();
    const notes = makeNotesPlugin();
    const uuid = vi.spyOn(crypto, 'randomUUID');
    const kit = makeKatakit({
      existingEvents: history,
      plugins: [transcript.configure({}), notes.configure({ transcript })],
    });
    const views = kit.getObservables(notes);
    expect(views.outline$.get()).toEqual(demo.outline$.get());
    expect(views.pendingTurns$.get()).toEqual([]);
    expect(views.markdown$.get()).toBe('- Keep this decision');
    expect(kit.getObservables(transcript).collectedConversationTurns$.get()).toHaveLength(1);
    expect(kit.getObservables(EventLogPlugin).events$.getAll()).toEqual(history);
    const running = kit.start();
    const resumedRequest = vi.fn();
    running.getMethods(notes).connect({
      model: 'test',
      maxBodyBytes: 16384,
      maxOutputTokens: 1024,
      requestCompletion: resumedRequest,
    });
    await Promise.resolve();
    expect(resumedRequest).not.toHaveBeenCalled();
    expect(uuid).not.toHaveBeenCalled();
    expect(kit.getObservables(EventLogPlugin).events$.getAll()).toEqual(history);
    running.stop();
    uuid.mockRestore();
  });

  it('retains the last recognized input when closing before the silence boundary', () => {
    vi.useFakeTimers();
    const demo = createNotesDemo();
    demo.ingestSegment({ sourceId: 'mic', id: 'last', text: 'The final thought.' });
    demo.flush();
    demo.close();
    expect(vi.getTimerCount()).toBe(0);
    expect(demo.pendingTurns$.get()).toMatchObject([{ text: 'The final thought.' }]);
    expect(demo.events$.getAll().map(event => event.type)).toEqual([
      'transcriptionSegmentAdded',
      'conversationTurnAdded',
    ]);
    const replay = createNotesDemo({
      initialEvents: JSON.parse(JSON.stringify(demo.events$.getAll())),
    });
    expect(replay.pendingTurns$.get()).toEqual(demo.pendingTurns$.get());
    const before = replay.events$.getAll();
    replay.ingestSegment({ sourceId: 'mic', id: 'last', text: 'The final thought.' });
    expect(replay.events$.getAll()).toEqual(before);
    replay.close();
  });

  it('replaces an aborted unsettled request and ignores its eventual result', async () => {
    const obsolete = Promise.withResolvers<unknown>();
    const request = vi.fn<NotesConnection['requestCompletion']>().mockReturnValue(obsolete.promise);
    const demo = setup(request);
    demo.turn('Pending idea');
    await expect.poll(() => request.mock.calls.length).toBe(1);
    const replacement = vi
      .fn<NotesConnection['requestCompletion']>()
      .mockResolvedValue(completion({ additions: [{ text: 'Current decision' }], rewords: [] }));
    demo.methods.connect({
      model: 'test',
      maxBodyBytes: 16384,
      maxOutputTokens: 1024,
      requestCompletion: replacement,
    });
    expect(request.mock.calls[0]![0].signal.aborted).toBe(true);
    await expect.poll(() => demo.outline$.get()[0]?.text).toBe('Current decision');
    const before = demo.events$.getAll();
    obsolete.resolve(completion({ additions: [{ text: 'Obsolete decision' }], rewords: [] }));
    await Promise.resolve();
    expect(demo.events$.getAll()).toEqual(before);
    expect(replacement).toHaveBeenCalledOnce();
    demo.close();
  });

  it('rejects malformed imported ingestion events and accepted outlines', () => {
    expect(() =>
      createNotesDemo({ initialEvents: [{ type: 'utteranceAdded', text: 'missing fields' }] })
    ).toThrow(v.ValiError);
    expect(() =>
      createNotesDemo({ initialEvents: [{ type: 'notesUpdated', notes: [], cursor: -1 }] })
    ).toThrow(v.ValiError);
  });

  it('restores pre-rename ingestion histories without losing recognized or provisional input', () => {
    const runtime = createNotesDemo({
      initialEvents: [
        { type: 'provisionalUtteranceAdded', text: 'Working', speaker: 'input' },
        {
          type: 'utteranceAdded',
          id: '["mic","one"]',
          speaker: 'mic',
          text: 'First thought',
          startMs: 0,
          endMs: 120,
        },
      ],
    });
    expect(runtime.events$.getAll().map(event => event.type)).toEqual([
      'provisionalTranscriptionSegmentAdded',
      'transcriptionSegmentAdded',
    ]);
    expect(runtime.transcript.currentTurn$).toBeDefined();
    runtime.close();
    expect(runtime.pendingTurns$.get()).toMatchObject([{ text: 'First thought' }]);
  });

  it('replays accepted outlines, corrections and clears without generating IDs or model calls', async () => {
    const request = vi.fn<NotesConnection['requestCompletion']>().mockResolvedValue(
      completion({
        additions: [{ text: 'Meet **John** on Tuesday.' }],
        rewords: [],
      })
    );
    const demo = setup(request);
    demo.turn('Meet John on Tuesday.');
    await expect.poll(() => demo.outline$.get().length).toBe(1);
    const originalId = demo.outline$.get()[0]!.id;
    request.mockResolvedValue(
      completion({
        additions: [{ text: 'Bring the agenda.', underId: originalId }],
        rewords: [{ id: originalId, text: 'Meet **Jon** on Tuesday.' }],
      })
    );
    demo.turn('His name is Jon, J O N. Bring the agenda.');
    await expect.poll(() => demo.pendingTurns$.get().length).toBe(0);
    const events = JSON.parse(JSON.stringify(demo.runtime.events$.getAll()));
    const uuid = vi.spyOn(crypto, 'randomUUID');
    const replay = createNotesDemo({ initialEvents: events });
    expect(replay.events$.getAll()).toEqual(demo.runtime.events$.getAll());
    expect(replay.outline$.get()).toEqual(demo.outline$.get());
    expect(replay.outline$.get()[0]!.id).toBe(originalId);
    expect(replay.markdown$.get()).toBe('- Meet **Jon** on Tuesday.\n  - Bring the agenda.');
    expect(replay.cursor$.get()).toBe(2);
    expect(uuid).not.toHaveBeenCalled();
    const replayRequest = vi.fn();
    replay.notes.connect({
      model: 'test',
      maxBodyBytes: 16384,
      maxOutputTokens: 1024,
      requestCompletion: replayRequest,
    });
    await Promise.resolve();
    expect(replayRequest).not.toHaveBeenCalled();
    replay.close();
    uuid.mockRestore();
    demo.methods.clear();
    const cleared = createNotesDemo({ initialEvents: demo.runtime.events$.getAll() });
    expect(cleared.markdown$.get()).toBe('');
    expect(cleared.pendingTurns$.get()).toHaveLength(0);
    expect(cleared.cursor$.get()).toBe(2);
    cleared.close();
    demo.close();
  });

  it('does not record a late model response after closing the visit', async () => {
    const pending = Promise.withResolvers<unknown>();
    const request = vi.fn<NotesConnection['requestCompletion']>().mockReturnValue(pending.promise);
    const demo = setup(request);
    demo.turn('Keep the captured turn.');
    await expect.poll(() => request.mock.calls.length).toBe(1);
    demo.close();
    const before = demo.runtime.events$.getAll();
    pending.resolve(completion({ additions: [{ text: 'Too late' }], rewords: [] }));
    await Promise.resolve();
    expect(demo.runtime.events$.getAll()).toEqual(before);
    expect(request.mock.calls[0]![0].signal.aborted).toBe(true);
  });

  it('retains a long replayed transcript and waits for admission before processing pending turns', async () => {
    const runtime = createNotesDemo({
      initialEvents: Array.from({ length: 12 }, (_, index) => ({
        type: 'transcriptTurn',
        turn: { id: String(index), sourceId: 'test', text: `Retain idea ${index}.` },
      })),
    });
    await Promise.resolve();
    expect(runtime.pendingTurns$.get()).toHaveLength(12);
    expect(runtime.events$.getAll()).toHaveLength(12);
    const request = vi
      .fn<NotesConnection['requestCompletion']>()
      .mockResolvedValue(completion({ additions: [], rewords: [] }));
    runtime.notes.connect({
      model: 'test',
      maxBodyBytes: 16384,
      maxOutputTokens: 1024,
      requestCompletion: request,
    });
    await expect.poll(() => runtime.pendingTurns$.get().length).toBe(0);
    expect(request).toHaveBeenCalledOnce();
    for (let index = 0; index < 12; index++)
      expect(request.mock.calls[0]![0].body).toContain(`Retain idea ${index}.`);
    expect(runtime.cursor$.get()).toBe(12);
    runtime.close();
  });

  it('starts on a finalized turn, retains turns received in flight, and rewords the original note', async () => {
    const pending = Promise.withResolvers<unknown>();
    const request = vi
      .fn<NotesConnection['requestCompletion']>()
      .mockReturnValueOnce(pending.promise);
    const demo = setup(request);
    demo.input.updateProvisional('Meet John');
    await Promise.resolve();
    expect(request).not.toHaveBeenCalled();
    demo.turn('Meet John on Tuesday.', 'first');
    await expect.poll(() => request.mock.calls.length).toBe(1);
    demo.turn('His name is Jon. J O N.', 'second');
    demo.turn('His name is Jon. J O N.', 'second');
    request.mockImplementation(async () =>
      completion({
        additions: [],
        rewords: [{ id: demo.outline$.get()[0]!.id, text: 'Meet Jon on Tuesday.' }],
      })
    );
    pending.resolve(completion({ additions: [{ text: 'Meet John on Tuesday.' }], rewords: [] }));
    await expect.poll(() => demo.outline$.get()[0]?.text).toBe('Meet Jon on Tuesday.');
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]![0].body).toContain('J O N');
    expect(demo.outline$.get()).toHaveLength(1);
    expect(demo.pendingTurns$.get()).toHaveLength(0);
    demo.close();
  });

  it('discards a late response after clear and continues with only later turns', async () => {
    const pending = Promise.withResolvers<unknown>();
    const request = vi
      .fn<NotesConnection['requestCompletion']>()
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValue(completion({ additions: [{ text: 'New topic' }], rewords: [] }));
    const demo = setup(request);
    demo.turn('Old topic');
    await expect.poll(() => request.mock.calls.length).toBe(1);
    demo.methods.clear();
    expect(request.mock.calls[0]![0].signal.aborted).toBe(true);
    demo.turn('New topic');
    pending.resolve(completion({ additions: [{ text: 'Old topic' }], rewords: [] }));
    await expect.poll(() => demo.outline$.get()[0]?.text).toBe('New topic');
    expect(demo.outline$.get()).toHaveLength(1);
    demo.close();
  });

  it('retries a busy request after silence, then pauses exhausted requests despite new turns', async () => {
    const request = vi
      .fn<NotesConnection['requestCompletion']>()
      .mockRejectedValueOnce(new NotesRequestError('Busy', { retryAfterMs: 1, retryLimit: 3 }))
      .mockRejectedValue(new NotesRequestError('Allowance exhausted', { terminal: true }));
    const demo = setup(request);
    demo.turn('A useful idea');
    await expect.poll(() => demo.request$.get().status).toBe('paused');
    expect(request).toHaveBeenCalledTimes(2);
    demo.turn('Another useful idea');
    await Promise.resolve();
    expect(request).toHaveBeenCalledTimes(2);
    await expect.poll(() => demo.pendingTurns$.get().length).toBe(2);
    demo.methods.clear();
    demo.turn('Clearing cannot restore allowance');
    await expect.poll(() => demo.pendingTurns$.get().length).toBe(1);
    expect(demo.request$.get().status).toBe('paused');
    expect(request).toHaveBeenCalledTimes(2);
    demo.close();
  });

  it.each(['clear', 'close'] as const)('%s cancels a pending retry delay', async action => {
    vi.useFakeTimers();
    const request = vi
      .fn<NotesConnection['requestCompletion']>()
      .mockRejectedValue(new NotesRequestError('Busy', { retryAfterMs: 5_000, retryLimit: 1 }));
    const demo = setup(request);
    demo.ingestSegment({ id: 'one', sourceId: 'test', text: 'A useful idea' });
    demo.completeTurn();
    await vi.advanceTimersByTimeAsync(0);
    expect(demo.request$.get().status).toBe('waiting');

    if (action === 'clear') demo.methods.clear();
    else demo.close();
    expect(request.mock.calls[0]![0].signal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(request).toHaveBeenCalledOnce();

    demo.close();
  });

  it('starts a fresh retry budget after each accepted batch', async () => {
    vi.useFakeTimers();
    const failure = new NotesRequestError('Busy', { retryAfterMs: 20, retryLimit: 1 });
    const request = vi
      .fn<NotesConnection['requestCompletion']>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(completion({ additions: [{ text: 'First note' }], rewords: [] }))
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(completion({ additions: [{ text: 'Second note' }], rewords: [] }));
    const demo = setup(request);
    demo.ingestSegment({ sourceId: 'test', id: 'first', text: 'First thought' });
    demo.completeTurn();
    await vi.advanceTimersByTimeAsync(20);
    expect(request).toHaveBeenCalledTimes(2);
    expect(demo.cursor$.get()).toBe(1);
    demo.ingestSegment({ sourceId: 'test', id: 'second', text: 'Second thought' });
    demo.completeTurn();
    await vi.advanceTimersByTimeAsync(20);
    expect(request).toHaveBeenCalledTimes(4);
    expect(demo.outline$.get().map(note => note.text)).toEqual(['First note', 'Second note']);
    expect(demo.cursor$.get()).toBe(2);
    expect(demo.request$.get()).toEqual({ status: 'idle' });
    demo.close();
  });

  it.each([
    ['response_format', { unexpected: 'envelope' }],
    ['response_truncated', completion({ additions: [], rewords: [] }, 'length')],
    ['response_unfinished', completion({ additions: [], rewords: [] }, 'content_filter')],
    ['response_json', { choices: [{ finish_reason: 'stop', message: { content: 'not JSON' } }] }],
  ])('pauses on a completion it cannot read: %s', async (code, response) => {
    const request = vi.fn<NotesConnection['requestCompletion']>().mockResolvedValue(response);
    const reportFailure = vi.fn();
    const demo = setup(request, reportFailure);
    demo.turn('Keep this pending');
    await expect.poll(() => demo.request$.get().status).toBe('paused');
    expect(demo.pendingTurns$.get()).toHaveLength(1);
    expect(reportFailure).toHaveBeenCalledWith(expect.objectContaining({ policy: { code } }));
    demo.close();
  });

  it('retries invalid output twice, then keeps the turn pending and pauses', async () => {
    const request = vi
      .fn<NotesConnection['requestCompletion']>()
      .mockResolvedValue(completion({ additions: 'invalid' }));
    const reportFailure = vi.fn();
    const demo = setup(request, reportFailure);
    demo.turn('Keep this pending');
    await expect.poll(() => demo.request$.get().status, { timeout: 3000 }).toBe('paused');
    expect(demo.pendingTurns$.get()).toHaveLength(1);
    expect(demo.outline$.get()).toEqual([]);
    expect(request).toHaveBeenCalledTimes(3);
    expect(reportFailure).toHaveBeenCalledWith(
      expect.objectContaining({ policy: { code: 'notes_schema' } })
    );
    demo.close();
  });

  it('applies what it can when the model misuses a note ID', async () => {
    const request = vi.fn<NotesConnection['requestCompletion']>().mockResolvedValue(
      completion({
        additions: [{ text: 'Valid note' }, { text: 'Invented parent', underId: 'missing' }],
        rewords: [{ id: 'missing', text: 'No such note' }],
      })
    );
    const demo = setup(request);
    demo.turn('A thought');
    await expect
      .poll(() => demo.outline$.get().map(note => note.text))
      .toEqual(['Valid note', 'Invented parent']);
    expect(demo.request$.get().status).toBe('idle');
    expect(request).toHaveBeenCalledOnce();
    demo.close();
  });

  it('keeps blank-note validation out of the provider grammar', () => {
    const { body } = createNotesRequest({
      notes: [],
      turns: [{ text: 'Meet John on Tuesday.' }],
      cursor: 0,
      connection: {
        model: 'z-ai/glm-5.3',
        maxBodyBytes: 16_384,
        maxOutputTokens: 1024,
        requestCompletion: vi.fn(),
      },
    });
    expect(JSON.parse(body).response_format.json_schema.schema).not.toHaveProperty(
      'properties.additions.items.properties.text.pattern'
    );
    expect(JSON.parse(body).response_format.json_schema.schema).not.toHaveProperty(
      'properties.rewords.items.properties.text.pattern'
    );
    expect(
      v.safeParse(NotesResultSchema, { additions: [{ text: ' \n' }], rewords: [] }).success
    ).toBe(false);
    expect(
      v.safeParse(NotesResultSchema, { additions: [], rewords: [{ id: 'first', text: ' \n' }] })
        .success
    ).toBe(false);
  });

  it('does not report a later context-limit failure against the preceding request', async () => {
    const request = vi.fn<NotesConnection['requestCompletion']>().mockResolvedValue(
      completion({
        additions: [{ text: 'Keep the successful note' }],
        rewords: [],
      })
    );
    const reportFailure = vi.fn();
    const demo = setup(request, reportFailure);
    demo.turn('A useful idea');
    await expect.poll(() => demo.outline$.get().length).toBe(1);
    demo.turn('語'.repeat(6000));
    await expect.poll(() => demo.request$.get().status).toBe('paused');
    expect(demo.request$.get().failure?.message).toContain('context limit');
    expect(demo.pendingTurns$.get()).toHaveLength(1);
    expect(request).toHaveBeenCalledOnce();
    expect(reportFailure).not.toHaveBeenCalled();
    demo.close();
  });

  it('fits the complete UTF-8 wire body without dropping pending turns', () => {
    const connection = {
      model: 'z-ai/glm-5.3',
      maxBodyBytes: 16_384,
      maxOutputTokens: 1024,
      requestCompletion: vi.fn(),
    };
    const turns = [0, 1, 2].map(index => ({
      id: String(index),
      sourceId: 'test',
      text: '語'.repeat(2000),
    }));
    const request = createNotesRequest({ notes: [], turns, cursor: 0, connection });
    expect(new TextEncoder().encode(request.body).byteLength).toBeLessThanOrEqual(
      connection.maxBodyBytes
    );
    expect(request.end).toBeLessThan(turns.length);
    expect(() =>
      createNotesRequest({
        notes: [],
        turns,
        cursor: 0,
        connection: { ...connection, maxBodyBytes: 100 },
      })
    ).toThrow('context limit');
  });
});
