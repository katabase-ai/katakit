export const isAbortError = (error: unknown) => {
  return error instanceof Error && error.name === 'AbortError';
};

export const getAbortSignalPromise = (abortSignal: AbortSignal) => {
  const promise = new Promise<never>((_resolve, reject) => {
    if (abortSignal.aborted) return reject(abortSignal.reason);

    abortSignal.addEventListener('abort', () => reject(abortSignal.reason), {
      once: true,
    });
  });

  // oxlint-disable-next-line promise/prefer-await-to-then
  promise.catch(() => {});
  return promise;
};
