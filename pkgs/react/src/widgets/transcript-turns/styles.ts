/** Widget theme rules complement the package's bundled UnoCSS layout utilities. */
export const transcriptTurnsStyles = `
:host { display: block; min-width: 0; min-height: 0; }
.transcript { color: var(--color-ink, light-dark(#252833, #e7e9ee)); background: var(--color-paper-2, light-dark(#f9f9fb, #1b1c20)); border-color: var(--color-rule, light-dark(#d5d7df, #383b44)); font: 13px/1.5 system-ui, sans-serif; }
.entry { border-color: var(--color-rule, light-dark(#d5d7df, #30323a)); }
.index, .time, .duration { color: var(--color-muted, light-dark(#626776, #a6aab5)); font: 11px/1.5 ui-monospace, monospace; font-variant-numeric: tabular-nums; }
.participant { color: var(--color-muted, light-dark(#626776, #a6aab5)); font: 11px/1.5 system-ui, sans-serif; }
.entry[data-state="current"] .body p, .entry[data-state="provisional"] .body p { color: var(--color-ink-2, light-dark(#4b5563, #aeb3be)); }
.entry[data-state="provisional"] .body p { font-style: italic; }
.meta, .empty { color: var(--color-muted, light-dark(#626776, #a6aab5)); }
`;
