import type { Val } from '../read'
import type { Source } from '../source'
import type { StateView } from '../state-view'
import { stateView } from './state-view'

/** 从任意 Source 映射出只读视图，结果持续跟随 mapper 返回的来源。 */
export function mapSource<T, U>(
  source: Source<T>,
  mapper: (value: Awaited<T>) => U,
): StateView<Val<U>> {
  return stateView(source)._map(mapper)
}
