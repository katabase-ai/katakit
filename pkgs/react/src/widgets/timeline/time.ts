export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// Pick readable 1/2/5 intervals at every zoom level.
export const rulerTicks = (offset: number, width: number, scale: number) => {
  const target = 85 / scale;
  const base = 10 ** Math.floor(Math.log10(target));
  const step = ([1, 2, 5, 10].find(n => n * base >= target) ?? 10) * base;
  const first = Math.max(0, Math.floor(offset / scale / step));
  return Array.from(
    { length: Math.ceil(width / (step * scale)) + 2 },
    (_, i) => (first + i) * step
  );
};
