import { AliveKatakit, Katakit } from '@katakit/core';
import { useEffect, useRef, useState } from 'react';

export const useKatakit = (katakit: Katakit) => {
  const [alive, setAlive] = useState<AliveKatakit | null>(null);

  const aliveRef = useRef(false);

  useEffect(() => {
    if (aliveRef.current) return;

    const aliveKatakit = katakit.start();

    setAlive(aliveKatakit);
    aliveRef.current = true;

    return aliveKatakit.stop;
  }, [katakit]);

  return alive;
};

export const useKatakitInit = (katakitFn: () => Katakit) => {
  const [katakit] = useState(katakitFn);
  return useKatakit(katakit);
};
