import { promptFor, type CleanupPreset } from './presets';

export class CleanupError extends Error {
  constructor(
    message: string,
    public policy: { terminal?: boolean; code?: string; clearable?: boolean } = {}
  ) {
    super(message);
  }
}

export type CleanupConnection = {
  model: string;
  maxBodyBytes: number;
  maxOutputTokens: number;
  requestCompletion: (input: { body: string; signal: AbortSignal }) => Promise<unknown>;
  reportFailure?: (failure: CleanupError) => void;
};
export type CleanupConnect = (input: { signal: AbortSignal }) => Promise<CleanupConnection>;

export const createCleanupRequest = (
  transcript: string,
  preset: CleanupPreset,
  custom: string,
  connection: CleanupConnection
) => {
  const prompt = promptFor(preset, custom);
  if (!prompt || prompt.length > 2000)
    throw new CleanupError('Enter a custom prompt of up to 2,000 characters.');
  const body = JSON.stringify({
    model: connection.model,
    stream: false,
    max_completion_tokens: connection.maxOutputTokens,
    messages: [
      { role: 'system', content: prompt },
      { role: 'user', content: JSON.stringify({ transcript }) },
    ],
  });
  if (new TextEncoder().encode(body).byteLength > connection.maxBodyBytes)
    throw new CleanupError('The transcript is too long for this model connection.', {
      code: 'context_limit',
      clearable: true,
    });
  return { body, prompt };
};

/** Validate remote output before recording a successful transformation. */
export const readCleanup = (response: unknown): string => {
  const choice =
    response && typeof response === 'object' && 'choices' in response
      ? (response as { choices?: unknown }).choices
      : undefined;
  const first = Array.isArray(choice) ? choice[0] : undefined;
  if (!first || first.finish_reason !== 'stop' || typeof first.message?.content !== 'string')
    throw new CleanupError('The model did not return a complete result. Try again.', {
      code: 'response_unfinished',
    });
  const text = first.message.content.trim();
  if (!text || text.length > 20_000)
    throw new CleanupError('The model returned an empty or oversized result. Try again.', {
      code: 'response_text',
    });
  return text;
};
