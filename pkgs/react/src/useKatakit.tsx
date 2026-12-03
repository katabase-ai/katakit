import type { AliveKatakit, Katakit } from '@katakit/core';
import { useEffect, useState } from 'react';

export const useKatakit = (katakit: Katakit) => {
  const [mounted, setMounted] = useState(false);
  const [owner, setOwner] = useState<{ kit: Katakit; running: AliveKatakit } | null>(null);

  // Each kit can start only once. Acquire it on the update after mount effects replay.
  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const running = katakit.start();
    setOwner({ kit: katakit, running });
    return running.stop;
  }, [mounted, katakit]);

  return owner?.kit === katakit ? owner.running : null;
};

export const useKatakitInit = (katakitFn: () => Katakit) => {
  const [katakit] = useState(katakitFn);
  return useKatakit(katakit);
};
