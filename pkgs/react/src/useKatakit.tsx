import { AliveKatakit, Katakit } from '@katakit/core';
import { useEffect, useState } from 'react';

export const useKatakit = (katakit: Katakit) => {
  const [alive, setAlive] = useState<AliveKatakit | null>(null);

  useEffect(() => {
    if (alive) return;

    const aliveKatakit = katakit.start();

    setAlive(aliveKatakit);

    return aliveKatakit.stop;
  }, [katakit]);

  return alive;
};

export const useKatakitInit = (katakitFn: () => Katakit) => {
  const [katakit] = useState(katakitFn);
  return useKatakit(katakit);
};
