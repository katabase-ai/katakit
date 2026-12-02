import { startEffects } from './effect';
import { GetMethods, MethodsObj } from './methods';
import { GetObservables } from './observables';
import { ConfiguredKatakitPlugin } from './plugin';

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

  return () => {
    // IMPORTANT: run cleanups in reverse order to properly teardown dependencies
    for (const cleanup of cleanups.toReversed()) {
      cleanup?.();
    }
  };
};
