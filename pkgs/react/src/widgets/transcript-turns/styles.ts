/** Bundled widget styles: the host document never receives these rules or font settings. */
export const transcriptTurnsStyles = `
:host { display: block; min-width: 0; min-height: 0; color-scheme: dark; }
*, *::before, *::after { box-sizing: border-box; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.transcript { min-width: 0; color: #e7e9ee; background: #1b1c20; border: 1px solid #383b44; border-radius: 8px; font: 13px/1.5 system-ui, sans-serif; }
.transcript[data-layout="compact"] { max-height: 24rem; overflow-y: auto; scrollbar-width: thin; }
.entry { display: grid; grid-template-columns: 2rem auto minmax(0, 1fr); align-items: start; gap: .6rem; padding: .6rem .8rem; border-bottom: 1px solid #30323a; }
.entry:last-child { border-bottom: 0; }
.entry[data-no-time="true"] { grid-template-columns: 2rem minmax(0, 1fr); }
.transcript[data-layout="full"] .entry { padding: .8rem 1rem; gap: 1rem; }
.index, .time, .duration { color: #a6aab5; font: 11px/1.5 ui-monospace, monospace; font-variant-numeric: tabular-nums; }
.body { min-width: 0; }
.body p { margin: 0; overflow-wrap: anywhere; }
.entry[data-state="current"] .body p, .entry[data-state="provisional"] .body p { color: #aeb3be; }
.entry[data-state="provisional"] .body p { font-style: italic; }
.meta { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .3rem; color: #a6aab5; font-size: 11px; }
.empty { margin: 0; padding: .9rem 1rem; color: #a6aab5; }
@media (max-width: 420px) { .entry { gap: .4rem; padding-inline: .55rem; } }
`;
