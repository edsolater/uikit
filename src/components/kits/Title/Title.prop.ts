/**
 * Title 的正文标题与补充说明协议。
 *
 * 声明标题输入、字段读取方式与实例控制。
 *
 * 正文和标题的具体内容由调用方拥有。
 */
import type { JSX, Source } from '@/foundation'
import { kitPropDefinition, type KitProps, type KitPropDefinition, type KitController } from '../../tools/kit'

/** 组件身份。 */
export const componentName = 'Title'
/** 标题内容及其所属说明。 */
export type TitleProps = KitProps<{ controller: TitleController }> & {
  /** 附属于本正文标题的补充说明。 */
  description?: Source<JSX.Element>
}
/** 说明保留响应来源。 */
const titleOwnPropDefinition = { description: 'source' } as const
/** 组件完整字段协议。 */
export type TitlePropDefinition = KitPropDefinition<typeof titleOwnPropDefinition>
/** 公共字段与说明输入共同生效。 */
export const titlePropDefinition: TitlePropDefinition = { ...kitPropDefinition, ...titleOwnPropDefinition }
/** 标题实例控制。 */
export interface TitleController extends KitController<{ props: TitleProps; propDefinition: TitlePropDefinition }> {}
