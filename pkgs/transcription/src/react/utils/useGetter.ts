import { useCallback, useRef } from 'react';

export const useGetter = <T>(value: T) => {
  const latest = useRef(value);
  latest.current = value;

  return useCallback(() => latest.current, []);
};
