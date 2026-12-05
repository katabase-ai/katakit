export const audioCaptureControlsStyles = `
:host { display: block; }
*, *::before, *::after { box-sizing: border-box; }
.controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.status { color: var(--color-muted, #667085); font-size: 0.8125rem; }
button {
  min-width: 6rem; min-height: 44px; padding: 0 0.85rem;
  border: 1px solid var(--color-accent, #2563eb);
  border-radius: var(--radius-input, 6px);
  background: var(--color-accent, #2563eb);
  color: var(--color-accent-ink, #fff);
  font: inherit; font-weight: 600; cursor: pointer;
}
button:hover:not(:disabled) { background: var(--color-accent-deep, #1d4ed8); }
button:disabled { opacity: 0.6; cursor: default; }
.error { color: var(--color-error, #b42318); margin: 0.75rem 0; }
`;
