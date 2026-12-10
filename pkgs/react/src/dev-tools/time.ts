export const stamp = (ms: number) => `${(ms / 1000).toFixed(3)}s`;
export const palette = ['#5eead4', '#c4b5fd', '#93c5fd', '#fdba74', '#f9a8d4', '#bef264'];
export const splitLane = (lane: string) => {
  const dot = lane.lastIndexOf('.');
  return { group: lane.slice(0, dot), name: lane.slice(dot + 1) };
};
