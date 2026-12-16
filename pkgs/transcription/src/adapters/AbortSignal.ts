export const isAbortError = (error: unknown) => {
  return error instanceof Error && error.name === 'AbortError';
};

export const getAbortSignalPromise = (abortSignal: AbortSignal) => {
  return new Promise<never>((_resolve, reject) => {
    if (abortSignal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
    }
    const onAbort = () => {
      reject(new DOMException('Aborted', 'AbortError'));
      abortSignal.removeEventListener('abort', onAbort);
    };
    abortSignal.addEventListener('abort', onAbort);
  });
};
