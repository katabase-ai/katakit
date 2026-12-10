/** Bundled widget styles: the host document never receives these rules or font settings. */
export const transcriptTurnsStyles = `
:host { display: block; min-width: 0; min-height: 0; }
*, *::before, *::after { box-sizing: border-box; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.transcript { display: grid; column-gap: .6rem; min-width: 0; color: var(--color-ink, light-dark(#252833, #e7e9ee)); background: var(--color-paper-2, light-dark(#f9f9fb, #1b1c20)); border: 1px solid var(--color-rule, light-dark(#d5d7df, #383b44)); border-radius: 8px; font: 13px/1.5 system-ui, sans-serif; }
.transcript[data-layout="compact"] { max-height: 24rem; overflow-y: auto; scrollbar-width: thin; }
.entry { display: grid; grid-template-columns: subgrid; grid-column: 1 / -1; align-items: baseline; padding: .6rem .8rem; border-bottom: 1px solid var(--color-rule, light-dark(#d5d7df, #30323a)); }
.entry:last-child { border-bottom: 0; }
.transcript[data-layout="full"] { column-gap: 1rem; }
.transcript[data-layout="full"] .entry { padding: .8rem 1rem; }
.index, .time, .duration { color: var(--color-muted, light-dark(#626776, #a6aab5)); font: 11px/1.5 ui-monospace, monospace; font-variant-numeric: tabular-nums; }
.index { min-width: 2ch; }
.time { min-width: 5ch; }
.duration { min-width: 4ch; text-align: right; }
.participant { min-width: 0; max-width: 8rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--color-muted, light-dark(#626776, #a6aab5)); font: 11px/1.5 system-ui, sans-serif; }
.body { min-width: 0; }
.body p { margin: 0; overflow-wrap: anywhere; }
.entry[data-state="current"] .body p, .entry[data-state="provisional"] .body p { color: var(--color-ink-2, light-dark(#4b5563, #aeb3be)); }
.entry[data-state="provisional"] .body p { font-style: italic; }
.meta { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .3rem; color: var(--color-muted, light-dark(#626776, #a6aab5)); font-size: 11px; }
.empty { grid-column: 1 / -1; margin: 0; padding: .9rem 1rem; color: var(--color-muted, light-dark(#626776, #a6aab5)); }
@media (max-width: 420px) { .transcript { column-gap: .4rem; } .entry { padding-inline: .55rem; } }
`;
