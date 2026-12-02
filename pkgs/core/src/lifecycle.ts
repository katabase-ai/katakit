import { startEffects } from './effect';
import { GetMethods, MethodsObj } from './methods';
import { GetObservables } from './observables';
import { ConfiguredKatakitPlugin } from './plugin';
import { assert } from './utils/assert';

/**
 * Optional hook on a plugin's `methods` object. Katakit calls `[START]()` in
 * registration order, before subscribing effects. Return a cleanup function
 * to release plugin-owned resources when the running instance stops.
 * Katakit invokes the cleanups in reverse order, without awaiting them.
 */
export const START = Symbol('KATAKIT_START');

export const startPlugins = (
  plugins: ConfiguredKatakitPlugin<any, MethodsObj>[],
  getMethods: GetMethods,
  getObservables: GetObservables
) => {
  const cleanups = plugins
    .map(plugin => {
      const methods = getMethods(plugin);
      return methods[START]?.();
    })
    .filter(x => typeof x === 'function');

  startEffects({ plugins, getObservables, getMethods });

  let stopped = false;

  return () => {
    assert(!stopped, 'Katakit is already stopped');
    stopped = true;

    // IMPORTANT: run cleanups in reverse order to properly teardown dependencies
    for (const cleanup of cleanups.toReversed()) {
      cleanup?.();
    }
  };
};
