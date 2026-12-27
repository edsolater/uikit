/**
 * Text 承载文字及随文字排版的行内内容。
 *
 * 保留文字的行内、块级或段落排版与来源更新，开启组件定位框时只隐藏文字显示。
 *
 * 共同接线交给 kit，不复制查看状态或修改原文字。
 */
import { val, untrack } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'

import {
  componentName,
  type TextProps,
} from './Text.prop'
import { textStyleConfig } from './Text.style'

/**
 * 显示纯文字，缺省使用段落，inline 使用 span，strong 表达原生重要性；显式 as 优先。
 * 定位框开启只改变可见性，关闭后显示来源的最新文字。
 */
export const Text = kit<TextProps>(
  {
    name: componentName,
    $styleConfig: textStyleConfig,
  },
  // 按强调方式选择文本标签
  (props, { name }) => (
    <Piv
      as={untrack(() => val(props.as) ?? (val(props.strong) ? 'strong' : val(props.inline) ? 'span' : 'p'))}
      shadowProps={props}
      class={name}
      style={declareTokenStyles({ 'text-tone': props.tone })}
      htmlProps={{ 'data-tone': props.tone }}
    >
      {props.children}
    </Piv>
  ),
)
