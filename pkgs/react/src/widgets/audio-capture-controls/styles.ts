export const audioCaptureControlsStyles = `
:host { display: block; }
*, *::before, *::after { box-sizing: border-box; }
.controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.source-picker { flex: 0 1 15rem; min-width: 10rem; }
.status { color: var(--color-muted, #667085); font-size: 0.8125rem; }
.capture-action {
  min-width: 6rem; min-height: 44px; padding: 0 0.85rem;
  border: 1px solid var(--color-accent, #2563eb);
  border-radius: var(--radius-input, 6px);
  background: var(--color-accent, #2563eb);
  color: var(--color-accent-ink, #fff);
  font: inherit; font-weight: 600; cursor: pointer;
}
.capture-action:hover:not(:disabled) { background: var(--color-accent-deep, #1d4ed8); }
.capture-action:disabled { opacity: 0.6; cursor: default; }
.error { color: var(--color-error, #b42318); margin: 0.75rem 0; }
.multi-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.source-list { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
.empty-indicator { display: inline-flex; align-items: center; }
.source-instance { position: relative; min-width: 0; max-width: 100%; }
.source-trigger {
  position: relative; display: flex; align-items: center; justify-content: center; width: 52px; height: 52px;
  padding: 3px; border: 1px solid var(--color-rule-2, #778599);
  border-radius: var(--radius-input, 8px); background: var(--color-paper-2, #f0f3f8);
  color: var(--color-ink, #1a2333); font: inherit; cursor: pointer;
}
.source-trigger:hover:not(:disabled) { border-color: var(--color-accent, #2563eb); }
.source-trigger:focus-visible, .source-card-action:focus-visible {
  outline: 2px solid var(--color-focus, #175fc9); outline-offset: 2px;
}
.source-trigger:disabled { opacity: 0.6; cursor: default; }
.source-error-marker {
  position: absolute; top: 1px; right: 1px; display: grid; place-items: center;
  width: 16px; height: 16px; border-radius: 50%;
  background: var(--color-error, #b42318); color: #fff;
  font: 700 0.75rem/1 system-ui, sans-serif;
}
.source-card {
  position: absolute; top: calc(100% + 8px); z-index: 30;
  width: max-content; min-width: 14rem; max-width: calc(100vw - 32px); padding: 14px;
  border: 1px solid var(--color-rule-2, #778599); border-radius: var(--radius-input, 8px);
  background: var(--color-paper-2, #f0f3f8); color: var(--color-ink, #1a2333);
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.2); font-size: 0.875rem;
}
.source-card[data-above='true'] { top: auto; bottom: calc(100% + 8px); }
.source-card-name { display: block; overflow-wrap: anywhere; font-weight: 600; }
.source-card-status { display: block; margin-top: 2px; color: var(--color-muted, #667085); }
.source-card-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.source-card-action {
  min-height: 44px; padding: 8px 12px;
  border: 1px solid var(--color-accent, #2563eb); border-radius: var(--radius-input, 8px);
  background: var(--color-accent, #2563eb); color: var(--color-accent-ink, #fff);
  font: inherit; font-weight: 600; cursor: pointer;
}
.source-card-action:hover:not(:disabled) { background: var(--color-accent-deep, #1d4ed8); }
.source-card-action[data-destructive='true'] {
  background: transparent; color: var(--color-error, #b42318); border-color: var(--color-error, #b42318);
}
.source-card-action[data-destructive='true']:hover:not(:disabled) { background: var(--color-error-wash, #fdf0ee); }
.source-card-action:disabled { opacity: 0.6; cursor: default; }
.source-error { margin: 4px 0; color: var(--color-error, #b42318); font-size: 0.8125rem; }
.source-visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
`;
