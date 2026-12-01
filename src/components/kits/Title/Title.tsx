/**
 * 承载从正文提取的标题及其可选说明。
 *
 * 将任意标题内容与所属 Description 组织为一个单元。
 *
 * 正文内容仍由调用方独立组合。
 */
import { Show, val } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit, type KitComponent } from '../../tools/kit'
import { Description } from '../Description/Description'
import { componentName, titlePropDefinition, type TitleProps, type TitleController } from './Title.prop'
import './Title.style'

/**
 * 显示正文标题；标题内容可以包含图片或其他组件。
 */
export const Title: KitComponent<{ props: TitleProps; controller: TitleController }> = kit(
  { name: componentName, componentDescription: '概括正文内容', propDefinition: titlePropDefinition },
  (props, { name }) => (
    <Piv shadowProps={props} class={name}>
      <Piv class="Title-content">{props.children}</Piv>
      <Show when={val(props.description) != null && val(props.description) !== false && val(props.description) !== ''}>
        <Description>{props.description}</Description>
      </Show>
    </Piv>
  ),
)
