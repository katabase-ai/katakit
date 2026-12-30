import { expect, test, vi } from 'vitest';
import { findChallenge } from '../src/challenges';
import {
  judgeWordRushCandidates,
  extractWordRushCandidates,
  requestWordRushModel,
  takeFailedResponse,
  WordRushRequestError,
  type WordRushConnection,
} from '../src/wordRushModel';

const candidates = Array.from({ length: 20 }, (_, i) => ({
  text: `garment ${i}`,
  evidence: `garment ${i}`,
}));
const judge = (input: Partial<Pick<WordRushConnection, 'maxBodyBytes'>> = {}) => ({
  challenge: findChallenge('clothing-and-accessories-04'),
  candidates,
  text: candidates.map(candidate => candidate.text).join(', '),
  connection: {
    maxBodyBytes: 16384,
    decisions: {
      model: 'typesafe/jev-1.13',
      maxQuestions: 16,
      requestDecision: vi.fn<WordRushConnection['decisions']['requestDecision']>(
        async ({ body }) => ({
          answers: Object.fromEntries(
            Object.keys(JSON.parse(body).questions).map(key => [key, { type: 'noul', noul: 0.9 }])
          ),
        })
      ),
    },
    ...input,
  },
  signal: new AbortController().signal,
});

test('decision batches respect question and byte limits while preserving every candidate', async () => {
  const input = judge({ maxBodyBytes: 5000 });
  const result = await judgeWordRushCandidates(input);
  expect(result.map(candidate => candidate.text)).toEqual(
    candidates.map(candidate => candidate.text)
  );
  expect(input.connection.decisions.requestDecision.mock.calls.length).toBeGreaterThan(1);
  for (const [request] of input.connection.decisions.requestDecision.mock.calls) {
    expect(new TextEncoder().encode(request.body).byteLength).toBeLessThanOrEqual(5000);
    expect(Object.keys(JSON.parse(request.body).questions).length).toBeLessThanOrEqual(16);
  }
});

test('a single oversized decision pauses before making a request rather than dropping a candidate', async () => {
  const input = judge({ maxBodyBytes: 50 });
  await expect(judgeWordRushCandidates(input)).rejects.toMatchObject({
    policy: { code: 'context_limit', terminal: true },
  });
  expect(input.connection.decisions.requestDecision).not.toHaveBeenCalled();
});

test('empty extraction needs no decision request, and cancellation prevents decision calls', async () => {
  const input = judge();
  expect(await judgeWordRushCandidates({ ...input, candidates: [] })).toEqual([]);
  const controller = new AbortController();
  controller.abort();
  await expect(
    judgeWordRushCandidates({ ...input, signal: controller.signal })
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(input.connection.decisions.requestDecision).not.toHaveBeenCalled();
});

test('tags preserve exact spans across batches, including punctuation, repeat words and orphan continuations', async () => {
  const input = judge();
  const tags = ['outside', 'begin', 'inside', 'outside', 'inside', 'inside', 'begin'];
  const requestDecision = vi.fn<WordRushConnection['decisions']['requestDecision']>(
    async ({ body }) => {
      const { questions, model } = JSON.parse(body);
      expect(model).toBe('typesafe/jev-1.13');
      expect(Object.keys(questions).length).toBeLessThanOrEqual(2);
      return {
        answers: Object.fromEntries(
          Object.keys(questions).map(key => {
            expect(questions[key].type).toBe('choice');
            return [key, { type: 'choice', choice: tags[Number(key.slice(5))] }];
          })
        ),
      };
    }
  );
  input.connection.decisions = { ...input.connection.decisions, maxQuestions: 2, requestDecision };
  expect(
    await extractWordRushCandidates({
      ...input,
      text: '🐋 maybe sea  turtle, and blue-whale whale!',
    })
  ).toEqual([
    { text: 'sea turtle', evidence: 'sea  turtle' },
    { text: 'blue-whale', evidence: 'blue-whale' },
    { text: 'whale', evidence: 'whale' },
  ]);
  expect(requestDecision).toHaveBeenCalledTimes(4);
  expect(await extractWordRushCandidates({ ...input, text: '...' })).toEqual([]);
  expect(requestDecision).toHaveBeenCalledTimes(4);
});

test('a continuation cannot merge answers across a list separator or a finalized segment boundary', async () => {
  const input = judge();
  input.connection.decisions.requestDecision.mockResolvedValue({
    answers: {
      word_0: { type: 'choice', choice: 'begin' },
      word_1: { type: 'choice', choice: 'inside' },
      word_2: { type: 'choice', choice: 'inside' },
    },
  });
  const candidates = await extractWordRushCandidates({ ...input, text: 'seal, shark\nwhale' });
  expect(candidates.map(item => item.text)).toEqual(['seal', 'shark', 'whale']);
});

test('invalid model replies retain their actual response only until the failure is consumed', async () => {
  const completion = { answers: { word_0: { type: 'choice', choice: 'invented' } } };
  const input = judge();
  input.connection.decisions.requestDecision.mockResolvedValue(completion);
  let failure: WordRushRequestError | undefined;
  try {
    await extractWordRushCandidates({ ...input, text: 'seal' });
  } catch (error) {
    failure = error as WordRushRequestError;
  }
  expect(failure?.policy.code).toBe('decision_format');
  expect(JSON.stringify(failure)).not.toContain('invented');
  expect(takeFailedResponse(failure!)).toBe(JSON.stringify(completion, null, 2));
  expect(takeFailedResponse(failure!)).toBeUndefined();

  const decision = { answers: {} };
  input.connection.decisions.requestDecision.mockResolvedValue(decision);
  try {
    await judgeWordRushCandidates({ ...input, candidates: candidates.slice(0, 1) });
  } catch (error) {
    failure = error as WordRushRequestError;
  }
  expect(failure?.policy.code).toBe('decision_format');
  expect(takeFailedResponse(failure!)).toBe(JSON.stringify(decision, null, 2));
});

test('only transient host failures retry the same request and cancellation clears backoff', async () => {
  vi.useFakeTimers();
  try {
    const request = vi
      .fn<WordRushConnection['decisions']['requestDecision']>()
      .mockRejectedValueOnce(
        new WordRushRequestError('Busy', { retryLimit: 1, retryAfterMs: 5000 })
      )
      .mockResolvedValueOnce({ answers: {} });
    const controller = new AbortController();
    const input = { body: 'same candidate batch', signal: controller.signal };
    const pending = requestWordRushModel(request, input);
    await vi.advanceTimersByTimeAsync(4999);
    expect(request).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual({ answers: {} });
    expect(request.mock.calls).toEqual([[input], [input]]);
    request.mockRejectedValue(
      new WordRushRequestError('Busy', { retryLimit: 1, retryAfterMs: 5000 })
    );
    const pendingCancellation = requestWordRushModel(request, input);
    const canceled = (async () => {
      try {
        return await pendingCancellation;
      } catch (error) {
        return error;
      }
    })();
    await vi.advanceTimersByTimeAsync(0);
    controller.abort();
    expect(await canceled).toMatchObject({ name: 'AbortError' });
    expect(vi.getTimerCount()).toBe(0);
    expect(request).toHaveBeenCalledTimes(3);
  } finally {
    vi.useRealTimers();
  }
});
