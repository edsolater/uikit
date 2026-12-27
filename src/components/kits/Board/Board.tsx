/**
 * Board 是信息主体的底层承载组件。
 *
 * 为上层信息主体提供承载材质与原生节点，不增加额外容器。
 *
 * 上层主体复用同一承载行为，并保留自己的语义身份。
 */
import { Piv, type PivProps } from '../../Piv/Piv'
import { kit, type KitComponentContext } from '../../tools/kit'
import { source } from '@/foundation'
import { contextSize, declareTokenStyles } from '@/style-system'

import type { PivSupportedElementTag } from '../../Piv/domMap'
import { createVariantPropsParser } from '../utils/parseVariantProps'
import {
  componentName,
  boardVariantGroups,
  type BoardProps,
} from './Board.prop'
import './Board.style'

/**
 * 将材质和尺度分类转换为根节点声明。
 */
const parseBoardVariantProps = createVariantPropsParser(boardVariantGroups)

/**
 * 固定定义供不同原生根使用，实例状态由 kit 各自创建。
 */
export const Board = kit(
  {
    name: componentName,
    componentDescription: '承载上层信息主体',
    variantGroups: boardVariantGroups,
  },
  <Tag extends PivSupportedElementTag = 'div'>(props: BoardProps<Tag>, { name }: KitComponentContext) => renderBoard(props, name),
)

/**
 * 按调用方选择的样式类呈现承载节点，保留原生字段及动态材质、尺寸。
 * @param props - 面板输入
 * @param className - 根节点类名
 * @returns 带样式和节点声明的容器
 * @example
 * renderBoard(props, className) // 生成带指定类名的面板
 */
export function renderBoard<Tag extends PivSupportedElementTag>(
  props: Omit<BoardProps<Tag>, 'ref'>,
  className: string,
) {
  const { selectedVariants, effectResult: variantEffectResultProps } =
    parseBoardVariantProps(props)
  return (
    <Piv
      as={props.as}
      shadowProps={[props, ...variantEffectResultProps]}
      class={className}
      style={declareTokenStyles({
        'board-material': selectedVariants.variant,
        size: source(selectedVariants.size, size => size ?? contextSize.default),
      })}
    >
      {/* 泛型签名保留上游回调，Kit 在交给根节点前已绑定实例。 */}
      {props.children as PivProps['children']}
    </Piv>
  )
}
