import { useCallback, useMemo, useRef } from 'react';

export const useGetter = <T>(value: T) => {
  const latest = useRef(value);
  latest.current = useMemo(() => value, [value]);

  return useCallback(() => latest.current, []);
};
