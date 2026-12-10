// Bundled inside a shadow root; the host may override the supported color tokens.
export const timelineStyles = `
:host { display: block; min-width: 0; }
* { box-sizing: border-box; }
.timeline {
  --paper: var(--color-paper, #fafbfd);
  --soft: var(--color-paper-2, #f0f3f8);
  --ink: var(--color-ink, #1a2333);
  --muted: var(--color-muted, #586476);
  --rule: var(--color-rule, #dce1e9);
  --accent: var(--color-accent, #175fc9);
  color: var(--ink); font: .875rem/1.5 system-ui, sans-serif;
}
button, input { font: inherit; color: inherit; }
button { cursor: pointer; }
button:focus-visible, .viewport:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; background: var(--soft); border-radius: 8px 8px 0 0; }
.clock, .timing { color: var(--muted); font-size: .75rem; }
.tools { display: flex; gap: 3px; margin-left: auto; }
.tools button { background: transparent; border: 0; border-radius: 5px; padding: 5px 9px; min-height: 32px; font-size: .75rem; }
.tools button:hover { background: var(--paper); }
.tools button[aria-pressed=true] { color: var(--accent); background: var(--color-accent-wash, #e8f0fd); }
.lane-picker { padding: 8px 12px; background: var(--soft); }
.lane-picker > input { width: 100%; border: 1px solid var(--rule); border-radius: 4px; background: var(--paper); padding: 5px 8px; }
.lane-options { display: flex; flex-wrap: wrap; gap: 8px 16px; max-height: 130px; overflow: auto; padding-top: 8px; }
.lane-picker label { font-size: .75rem; display: inline-flex; gap: 4px; align-items: center; }
.viewport { max-height: 320px; overflow: auto; background: var(--soft); border-radius: 0 0 8px 8px; overscroll-behavior: contain; }
.ruler, .lane { display: flex; width: max-content; }
.ruler { position: sticky; top: 0; z-index: 4; background: var(--soft); }
.ruler-compact .lane-label, .ruler-compact .ticks { height: 8px; padding-block: 0; }
.lane-label { position: sticky; left: 0; z-index: 3; flex: 0 0 130px; width: 130px; display: flex; align-items: center; gap: 8px; padding: 8px 12px; background: var(--soft); font-size: .78rem; }
.lane { --lane: var(--color-accent, #175fc9); }
.lane[data-color="0"] { --lane: var(--color-success, #287b3f); }
.key { width: 7px; height: 7px; flex-shrink: 0; border-radius: 50%; background: var(--lane); }
.lane-status { display: block; color: var(--lane); font-size: .65rem; }
.ticks { position: relative; height: 28px; flex-shrink: 0; overflow: hidden; }
.ticks span { position: absolute; top: 2px; font: .65rem ui-monospace, monospace; color: var(--muted); white-space: nowrap; }
.track { position: relative; flex-shrink: 0; border-top: 1px solid var(--rule); }
.grid-line, .playhead { position: absolute; top: 0; bottom: 0; border-left: 1px solid var(--rule); pointer-events: none; }
.playhead { border-color: var(--accent); z-index: 1; }
.interval { position: absolute; display: flex; align-items: center; height: 28px; padding: 0 6px; border: 1px solid var(--lane); border-radius: 4px; background: color-mix(in srgb, var(--lane) 12%, var(--soft)); color: var(--lane); text-align: left; font-size: .72rem; }
.interval span, .provisional-text span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.interval[data-pending=true] { border-style: dashed; background: var(--soft); }
.provisional-text { position: absolute; display: flex; align-items: center; height: 28px; padding: 0 6px; border: 0; background: transparent; color: var(--lane); text-align: left; font-size: .72rem; }
.provisional-text[aria-pressed=true] { text-decoration: underline; text-underline-offset: 3px; }
.interval[data-point=true] { padding: 0; height: 12px; margin-top: 8px; border-radius: 50%; background: var(--lane); }
.interval[data-point=true] span { display: none; }
.interval[aria-pressed=true] { box-shadow: 0 0 0 2px var(--soft), 0 0 0 3px var(--lane); }
.point { position: absolute; top: 17px; width: 22px; height: 22px; transform: translateX(-6px); border: 0; border-radius: 4px; color: var(--lane); background: transparent; font-size: .75rem; }
.point:not([data-cluster=true])::before { content: ''; display: block; width: 9px; height: 9px; transform: rotate(45deg); background: var(--lane); }
.point[data-cluster=true] { background: var(--lane); color: var(--paper); font-weight: bold; }
.point[aria-pressed=true] { outline: 2px solid var(--accent); }
.empty { margin: 0; padding: 10px 12px; color: var(--muted); font-size: .8rem; }
.inspection { margin-top: 10px; padding: 12px 14px; background: var(--color-accent-wash, #e8f0fd); border-radius: 6px; }
.inspection-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; color: var(--accent); font-size: .78rem; }
.inspection-heading button { border: 0; background: transparent; min-width: 28px; min-height: 28px; }
.inspection p { margin: 4px 0; overflow-wrap: anywhere; }
@media (max-width: 480px) { .lane-label { flex-basis: 96px; width: 96px; padding: 8px; font-size: .72rem; } }
`;
