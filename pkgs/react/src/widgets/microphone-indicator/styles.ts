export const microphoneIndicatorStyles = `
:host { display: inline-grid; vertical-align: middle; }
*, *::before, *::after { box-sizing: border-box; }
.indicator {
  display: grid; place-items: center;
  width: var(--katakit-microphone-size, 44px); height: var(--katakit-microphone-size, 44px); border-radius: 50%;
  background: var(--color-paper-3, #f3f4f6);
  color: var(--color-muted, #667085);
  box-shadow: 0 0 0 1px var(--color-rule, #d0d5dd);
  transition: box-shadow 90ms ease-out;
}
.indicator[data-recording='true'] {
  box-shadow: 0 0 0 1px color-mix(in oklch,
    var(--color-rule-2, #d0d5dd),
    var(--color-accent, #2563eb) calc(18% + var(--response) * 82%));
}
svg { display: block; width: 20px; height: 20px; }
.indicator[data-recording='true'] svg { width: 24px; height: 24px; }
.glyph { position: relative; display: inline-flex; }
.glyph > svg { opacity: 0.5; }
.level {
  position: absolute; inset: 0; color: var(--color-accent, #2563eb);
  clip-path: inset(calc((1 - var(--response)) * 100%) 0 0 0);
  transition: clip-path 90ms ease-out;
}
.indicator[data-size='large'] { width: 56px; height: 56px; }
.indicator[data-size='large'] svg { width: 28px; height: 28px; }
.indicator[data-size='large'][data-recording='true'] svg { width: 32px; height: 32px; }
.indicator[data-size='small'] { width: 32px; height: 32px; }
.indicator[data-size='small'] svg { width: 16px; height: 16px; }
.indicator[data-size='small'][data-recording='true'] svg { width: 18px; height: 18px; }
.indicator[data-size='tiny'] { width: 24px; height: 24px; }
.indicator[data-size='tiny'] svg { width: 12px; height: 12px; }
.indicator[data-size='tiny'][data-recording='true'] svg { width: 14px; height: 14px; }
@media (prefers-reduced-motion: reduce) {
  .indicator, .level { transition: none; }
}
`;
