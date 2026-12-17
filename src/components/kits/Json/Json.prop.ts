/** Json 展示可序列化的值。 */
import type { Source } from '@/foundation'
import { type KitProps, type KitController } from '../../tools/kit'

export const componentName = 'Json'
export type JsonProps = KitProps<{ props: JsonProps; controller: JsonController }> & { data: Source<unknown> }
export interface JsonController extends KitController<{ props: JsonProps }> {}
