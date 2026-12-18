/** 在原生子内容消费处选择 Value 的自定义或内置呈现。 */
import { formatDate, isFinite, isJSDate } from '@edsolater/fnkit'
import { untrack, val } from '@/foundation'
import { PivInternal } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import type { JSXable } from '../../tools/toJSX'
import { Numeric } from '../Numeric/Numeric'
import { Text } from '../Text/Text'
import { textStyleConfig } from '../Text/Text.style'
import { componentName, type ValueKind, type ValueProps } from './Value.prop'

/** 内置规则按照值类型自动匹配，也能由同名属性显式选中。 */
const builtInRules: Record<ValueKind, {
  when: (value: unknown) => boolean
  render: (value: unknown, props: Pick<ValueProps, 'percent' | 'significantDigits' | 'maxLength' | 'dateFormat'>) => JSXable
}> = {
  number: {
    when: value => typeof value === 'number',
    render: (value, props) => <Numeric value={Number(value)} percent={props.percent} significantDigits={props.significantDigits} />,
  },
  string: {
    when: value => typeof value === 'string',
    render: (value, props) => <Text inline>{formatString(String(value), val(props.maxLength))}</Text>,
  },
  boolean: {
    when: value => typeof value === 'boolean',
    render: value => Boolean(value) ? '是' : '否',
  },
  date: {
    when: isJSDate,
    render: (value, props) => formatLocalDate(value, val(props.dateFormat)),
  },
}

/** 属性名与内置规则共享同一组类型。 */
const builtInKinds = Object.keys(builtInRules) as ValueKind[]

/** Dode 交付原值时，根据当前实例选项选择渲染规则。 */
export const Value = kit(
  { name: componentName, $styleConfig: textStyleConfig },
  // 缺省值域写成联合，避免 unknown 吞掉函数式 children 的 Controller 提示。
  <ValueType = {} | null | undefined,>(props: ValueProps<ValueType>, { name }) => {
    /** 自定义规则收到转换前的值，首个命中的空结果同样生效。 */
    function transformChild(rawValue: unknown): JSXable {
      // Dode 的通用入口只知道 unknown，这里只转换本实例传入的子值。
      const value = rawValue as ValueType
      const customRule = val(props.render)?.find(rule => rule.when(value))
      if (customRule) return customRule.render(value)
      if (value == null) return '/'
      const kind = builtInKinds.find(kind => val(props[kind])) ??
        builtInKinds.find(kind => builtInRules[kind].when(value))
      return kind ? builtInRules[kind].render(value, props) : '/'
    }

    return (
      <PivInternal as={untrack(() => val(props.as)) ?? 'span'} shadowProps={props} class={name} _transformChild={transformChild}>
        {props.children}
      </PivInternal>
    )
  },
)

/** 给被截断的文本补一个省略号。 */
function formatString(value: string, maxLength?: number): string {
  return maxLength !== undefined && value.length > maxLength ? `${value.slice(0, maxLength)}…` : value
}

/** 数字日期输入以毫秒为单位，合法日期按本地时区显示。 */
function formatLocalDate(value: unknown, format = 'YYYY-MM-DD HH:mm:ss'): string {
  const date = isJSDate(value) ? value : new Date(typeof value === 'string' ? value : Number(value))
  return isFinite(date.getTime()) ? formatDate(date, { format, zone: 'local' }) : '/'
}
