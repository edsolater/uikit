/** Json 展示可序列化的值。 */
import { type KitProps, type KitController } from '../../tools/kit'

export const componentName = 'Json'
export type JsonProps = KitProps<{
  controller: JsonController
  props: {
    /** 必填。要展示的值。 */
    data: unknown
  }
}>
export interface JsonController extends KitController<{ props: JsonProps }> {}
