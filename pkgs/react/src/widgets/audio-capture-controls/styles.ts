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
.empty-indicator { display: inline-grid; place-items: center; width: 52px; height: 52px; flex: none; }
.source-instance { position: relative; min-width: 0; max-width: 100%; }
.source-trigger {
  position: relative; display: flex; align-items: center; justify-content: center; width: 52px; height: 52px;
  padding: 4px; border: 0;
  border-radius: 50%; background: transparent;
  color: var(--color-ink, #1a2333); font: inherit; cursor: pointer;
}
.source-trigger:hover:not(:disabled) { background: var(--color-accent-wash, #e8f0fd); }
.source-trigger > span { pointer-events: none; }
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
.source-card::before, .source-card::after {
  content: ''; position: absolute; left: var(--caret-left); transform: translateX(-50%);
  width: 0; height: 0; border-left: 8px solid transparent; border-right: 8px solid transparent;
  border-bottom: 8px solid var(--color-rule-2, #778599); top: -9px;
}
.source-card::after {
  border-left-width: 7px; border-right-width: 7px; border-bottom: 7px solid var(--color-paper-2, #f0f3f8);
  top: -7px;
}
.source-card[data-above='true']::before, .source-card[data-above='true']::after {
  top: auto; bottom: -9px; border-bottom: 0; border-top: 8px solid var(--color-rule-2, #778599);
}
.source-card[data-above='true']::after { bottom: -7px; border-top: 7px solid var(--color-paper-2, #f0f3f8); }
.source-card-name { display: block; padding-right: 30px; overflow-wrap: anywhere; font-weight: 600; }
.source-card-status { display: block; margin-top: 2px; color: var(--color-muted, #667085); }
.source-activity {
  position: absolute; top: 9px; right: 9px; width: 26px; height: 26px;
  display: grid; place-items: center; border-radius: 50%; cursor: help;
}
.source-activity:focus-visible { outline: 2px solid var(--color-focus, #175fc9); }
.source-activity-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--color-muted, #667085); }
.source-activity[data-transcribing='true'] .source-activity-dot { background: var(--color-success, #168a53); }
.source-activity-tooltip, .source-action-tooltip {
  position: absolute; z-index: 2; width: max-content; max-width: calc(100vw - 32px);
  padding: 5px 8px; border-radius: 5px; background: var(--color-ink, #1a2333);
  color: var(--color-paper, #fff); font: 500 0.75rem/1.35 var(--font-body, system-ui, sans-serif);
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.2); pointer-events: none; visibility: hidden;
}
.source-activity-tooltip { right: 0; bottom: calc(100% + 5px); }
.source-activity:hover .source-activity-tooltip, .source-activity:focus-visible .source-activity-tooltip,
.source-action-wrap:hover .source-action-tooltip, .source-action-wrap:focus-within .source-action-tooltip { visibility: visible; }
.source-card-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.source-action-wrap { position: relative; display: inline-flex; }
.source-card-action {
  display: grid; place-items: center; width: 44px; height: 44px; padding: 0;
  border: 1px solid var(--color-accent, #2563eb); border-radius: var(--radius-input, 8px);
  background: var(--color-accent, #2563eb); color: var(--color-accent-ink, #fff);
  font: inherit; cursor: pointer;
}
.source-card-action svg { display: block; width: 20px; height: 20px; }
.source-action-tooltip { top: calc(100% + 6px); left: 0; }
.source-action-wrap:last-child .source-action-tooltip { left: auto; right: 0; }
.source-card-action:hover:not(:disabled) { background: var(--color-accent-deep, #1d4ed8); }
.source-card-action[data-destructive='true'] {
  background: transparent; color: var(--color-error, #b42318); border-color: var(--color-error, #b42318);
}
.source-card-action[data-destructive='true']:hover:not(:disabled) { background: var(--color-error-wash, #fdf0ee); }
.source-card-action:disabled { opacity: 0.6; cursor: default; }
.source-error { margin: 4px 0; color: var(--color-error, #b42318); font-size: 0.8125rem; }
.source-visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
`;
