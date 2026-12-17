/** Json 展示可序列化的值。 */
import type { Source } from '@/foundation'
import { kitPropDefinition, type KitProps, type KitController } from '../../tools/kit'

export const componentName = 'Json'
export type JsonProps = KitProps<{ controller: JsonController }> & { data: Source<unknown> }
export const jsonPropDefinition = { ...kitPropDefinition, data: 'source' } as const
export interface JsonController extends KitController<{
  props: JsonProps
  propDefinition: typeof jsonPropDefinition
}> {}
