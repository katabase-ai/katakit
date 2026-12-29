import type { KatakitEvent } from '@katakit/core';

export const colorClashColors = ['red', 'blue', 'green', 'yellow'] as const;
export type Color = (typeof colorClashColors)[number];
export type Target = { word: Color; ink: Color; sequence: number; left: number; top: number };

/** The first target and deadline are chosen once, when the instruction screen completes. */
export type GameStartedEvent = KatakitEvent<{
  type: 'gameStarted';
  target: Target;
  deadline: number;
}>;
/** A correct answer also records the next randomly chosen target. */
export type TargetMatchedEvent = KatakitEvent<{
  type: 'targetMatched';
  targetSequence: number;
  spokenColor: Color;
  nextTarget: Target;
}>;
export type TargetMissedEvent = KatakitEvent<{
  type: 'targetMissed';
  targetSequence: number;
  spokenColor: Color;
}>;
export type GameEndedEvent = KatakitEvent<{
  type: 'gameEnded';
  reason: 'deadlineReached' | 'captureStopped';
}>;
export type ColorClashEvent =
  | GameStartedEvent
  | TargetMatchedEvent
  | TargetMissedEvent
  | GameEndedEvent;
