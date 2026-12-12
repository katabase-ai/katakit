const traceKey = 'katakit.transcription.captureTrace';

export const captureTraceEnabled = () => {
  if (
    typeof window === 'undefined' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
  )
    return false;
  const requested = new URLSearchParams(window.location.search).get('captureTrace');
  try {
    if (requested === '0') window.sessionStorage.removeItem(traceKey);
    if (requested === '1') window.sessionStorage.setItem(traceKey, '1');
    return requested === '1' || window.sessionStorage.getItem(traceKey) === '1';
  } catch {
    return requested === '1';
  }
};

export const traceCapture = (
  event: string,
  details: Record<string, string | number | boolean | undefined> = {}
) => {
  if (captureTraceEnabled())
    console.info(`[Katakit capture +${Math.round(performance.now())}ms] ${event}`, details);
};

if (captureTraceEnabled() && typeof PerformanceObserver !== 'undefined') {
  try {
    const observer = new PerformanceObserver(list => {
      for (const entry of list.getEntries())
        traceCapture('gallery.main-thread.long-task', {
          durationMs: Math.round(entry.duration),
          startedMs: Math.round(entry.startTime),
        });
    });
    observer.observe({ entryTypes: ['longtask'] });
  } catch {
    // Some browsers do not expose long-task entries.
  }
}
