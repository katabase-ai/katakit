export const audioSourcePickerStyles = `
:host { display: block; min-width: 0; }
*, *::before, *::after { box-sizing: border-box; }
.field { position: relative; min-width: 0; }
.trigger {
  position: relative; width: 100%; min-height: 44px;
  padding: 0.5rem 2.25rem 0.5rem 0.75rem;
  border: 1px solid var(--color-rule-2, var(--color-rule, #778599));
  border-radius: var(--radius-input, 8px);
  background: var(--color-paper-2, #f0f3f8); color: var(--color-ink, #1a2333);
  font: 500 var(--text-sm, 0.875rem)/1.4 var(--font-body, system-ui, sans-serif);
  text-align: left; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; cursor: pointer;
}
.caret {
  position: absolute; right: 0.875rem; top: 50%; width: 0.4rem; height: 0.4rem;
  margin-top: -0.3rem; border-right: 1.5px solid var(--color-muted, #586476);
  border-bottom: 1.5px solid var(--color-muted, #586476);
  transform: rotate(45deg); pointer-events: none;
}
.trigger:focus-visible { outline: 2px solid var(--color-focus, #175fc9); outline-offset: 2px; }
.trigger:disabled { cursor: not-allowed; opacity: 0.5; }
.card {
  position: absolute; display: grid; grid-template-columns: minmax(132px, 0.85fr) minmax(0, 1.4fr);
  z-index: 20; top: calc(100% + 8px);
  width: min(480px, calc(100vw - 32px)); max-height: calc(100dvh - 32px);
  overflow: auto; border: 1px solid var(--color-rule-2, var(--color-rule, #778599));
  border-radius: 12px; background: var(--color-paper-2, #f0f3f8);
  color: var(--color-ink, #1a2333); box-shadow: 0 12px 32px rgb(0 0 0 / 0.2);
  text-align: left;
}
.card[data-above='true'] { top: auto; bottom: calc(100% + 8px); }
.options { padding: 6px; }
.option {
  display: flex; align-items: center; gap: 8px; width: 100%; min-height: 44px;
  padding: 0.5rem; border: 0; border-radius: 6px; background: transparent;
  color: inherit; font: inherit; font-size: 0.875rem; text-align: left; cursor: pointer;
}
.option::before {
  content: ''; flex: 0 0 0.55rem; width: 0.55rem; height: 0.85rem;
  margin: 0 0.225rem 0.2rem;
  border: solid var(--color-accent, #175fc9); border-width: 0 2px 2px 0;
  transform: rotate(45deg); visibility: hidden;
}
.option[aria-selected='true']::before { visibility: visible; }
:host([data-mode='add']) .option::before { visibility: hidden; }
.option[data-preview='true'] {
  background: var(--color-accent-wash, #e8f0fd);
  color: var(--color-accent-deep, var(--color-ink, #164d9c));
}
.option:focus-visible { outline: 2px solid var(--color-focus, #175fc9); outline-offset: -2px; }
.description {
  display: flex; flex-direction: column; min-width: 0; padding: 14px 16px;
  border-left: 1px solid var(--color-rule, #dce1e9);
  background: var(--color-paper-3, #e8edf5); font-size: 0.8125rem; line-height: 1.5;
}
.description strong { font-weight: 600; }
.description p { margin: 6px 0 0; color: var(--color-muted, #586476); line-height: 1.5; flex: 1; }
.source-action {
  align-self: flex-start; min-height: 44px; margin-top: 12px; padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-accent, #175fc9); border-radius: var(--radius-input, 8px);
  background: var(--color-accent, #175fc9); color: var(--color-accent-ink, #fff);
  font: 600 0.875rem var(--font-body, system-ui, sans-serif); cursor: pointer;
}
.source-action:focus-visible { outline: 2px solid var(--color-focus, #175fc9); outline-offset: 2px; }
.source-action:disabled { opacity: 0.6; cursor: default; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (max-width: 540px) {
  .card { grid-template-columns: 1fr; }
  .description { border-left: 0; border-top: 1px solid var(--color-rule, #dce1e9); }
}
`;
