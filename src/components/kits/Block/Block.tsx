/**
 * Block 为非叶子组件提供承载子结构的真实边界。
 *
 * 将语义标签、节点声明与子内容交给同一个 Piv。
 *
 * 共享块首尾裁切，各容器继续拥有自己的排列、语义和皮肤。
 */
import { Piv, type PivProps } from '../../Piv/Piv'
import type { PivSupportedElementTag } from '../../Piv/domMap'
import { pivPropAccumulation } from '../../Piv/plugin/mergePivProps'
import { ComponentIdentityMarker } from '../../tools/ComponentIdentityMarker/ComponentIdentityMarker'
import { createPropsDeclaration } from '../../tools/propsDeclaration/shadowProps'
import './Block.style'

/** 承载节点的标签及其原生输入沿用 Piv 契约。 */
export type BlockProps<Tag extends PivSupportedElementTag = 'div'> = PivProps<Tag>

/**
 * 定义子结构的组件可以用 Block 作为模板根；实际节点仍由 Piv 创建。
 */
export function Block<Tag extends PivSupportedElementTag = 'div'>(props: BlockProps<Tag>) {
  /** 用 Piv 的规则合并直接字段、补充声明与插件。 */
  const declarations = createPropsDeclaration(props, { accumulate: pivPropAccumulation })
  /** 结构查看只借读名称，实际根节点读取时才认领字段。 */
  const forwardedProps = declarations.markUsedOnRead()
  return (
    <ComponentIdentityMarker
      componentName="Block"
      componentDescription="承载子结构"
      label={declarations.resolvedProps.label}
    >
      <Piv<Tag> shadowProps={forwardedProps} class="Block">
        {props.children}
      </Piv>
    </ComponentIdentityMarker>
  )
}
