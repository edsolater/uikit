/**
 * Block 表达一片具名的独立内容区域。
 *
 * 用 label 说明区域的使命，用 if 控制整片内容是否存在。
 *
 * 它是 Piv 的轻量结构包装，不承担排列、皮肤或节点交互。
 */
import { untrack, type Source } from '@/foundation'
import { Piv, type PivProps } from '../../Piv/Piv'
import { ComponentIdentityMarker } from '../../tools/ComponentIdentityMarker/ComponentIdentityMarker'
import './Block.style'

/** 区域只接受用途、存在条件和内容，不提供原生节点或事件入口。 */
export interface BlockProps {
  /** 先说明这片区域是什么；同一份用途用于结构查看与无障碍命名。 */
  label: Source<string>
  /** 省略时存在；声明后沿 Piv 的延迟创建及节点复用规则控制整组内容。 */
  if?: Source<boolean>
  /** 区域中的相关内容；首次条件成立以前不创建。 */
  children?: PivProps['children']
}

/**
 * 为相关内容建立可识别的区域边界，不把区域当作可交互节点。
 * label 写在 if 前，先表达区域用途，再表达它的存在条件。
 */
export function Block(props: BlockProps) {
  /** 是否声明条件在创建时确定，条件来源仍由 Piv 持续消费。 */
  const hasCondition = untrack(() => 'if' in props)
  return (
    <ComponentIdentityMarker componentName="Block" componentDescription="表达一片具名的独立内容区域" label={props.label}>
      <Piv label={props.label} if={hasCondition ? props.if : true} class="Block" htmlProps={{ role: 'group' }}>
        {props.children}
      </Piv>
    </ComponentIdentityMarker>
  )
}
