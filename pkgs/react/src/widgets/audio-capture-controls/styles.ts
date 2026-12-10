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
.multi-controls { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
.source-list { display: flex; flex-wrap: wrap; gap: 8px; width: 100%; margin: 0; padding: 0; list-style: none; }
.source-instance { position: relative; min-width: 0; max-width: 100%; }
.source-trigger {
  display: flex; align-items: center; gap: 8px; max-width: 100%; min-height: 52px;
  padding: 4px 10px 4px 4px; border: 1px solid var(--color-rule-2, #778599);
  border-radius: var(--radius-input, 8px); background: var(--color-paper-2, #f0f3f8);
  color: var(--color-ink, #1a2333); font: inherit; text-align: left; cursor: pointer;
}
.source-trigger:hover:not(:disabled) { border-color: var(--color-accent, #2563eb); }
.source-trigger:focus-visible, .source-menu-action:focus-visible {
  outline: 2px solid var(--color-focus, #175fc9); outline-offset: 2px;
}
.source-trigger:disabled { opacity: 0.6; cursor: default; }
.source-text { display: flex; flex-direction: column; min-width: 0; max-width: 14rem; font-size: 0.8125rem; line-height: 1.4; }
.source-text strong, .source-text span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.source-text span { color: var(--color-muted, #667085); }
.source-instance[data-ignored='true'] .source-text strong { color: var(--color-muted, #667085); }
.source-caret { width: 0.4rem; height: 0.4rem; margin: -0.2rem 0.25rem 0 0.5rem;
  border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor;
  transform: rotate(45deg); flex-shrink: 0;
}
.source-menu {
  position: absolute; right: 0; top: calc(100% + 6px); z-index: 30;
  min-width: 10rem; max-width: calc(100vw - 32px); padding: 6px;
  border: 1px solid var(--color-rule-2, #778599); border-radius: var(--radius-input, 8px);
  background: var(--color-paper-2, #f0f3f8); color: var(--color-ink, #1a2333);
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.2);
}
.source-menu[data-above='true'] { top: auto; bottom: calc(100% + 6px); }
.source-menu-action {
  display: block; width: 100%; min-height: 44px; padding: 8px 12px;
  border: 0; border-radius: 6px; background: transparent; color: inherit;
  font: inherit; text-align: left; cursor: pointer;
}
.source-menu-action:hover:not(:disabled) { background: var(--color-accent-wash, #e8f0fd); }
.source-menu-action[data-destructive='true'] { color: var(--color-error, #b42318); }
.source-menu-action:disabled { opacity: 0.6; cursor: default; }
.source-error { margin: 4px 0; color: var(--color-error, #b42318); font-size: 0.8125rem; }
.empty-status { margin: 0; color: var(--color-muted, #667085); font-size: 0.8125rem; }
`;
