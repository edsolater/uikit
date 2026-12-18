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
  /**
   * 判断是否选用这个分支。
   * @param value - 当前值
   * @returns 命中分支时为真
   */
  when: (value: unknown) => boolean
  /**
   * 生成当前值对应的内容。
   * @param value - 当前值
   * @param props - 分支与渲染设置
   * @returns 选中分支的内容
   */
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
  // 按当前值选择要渲染的分支
  <ValueType = {} | null | undefined,>(props: ValueProps<ValueType>, { name }) => {
    /**
     * 自定义规则收到转换前的值，首个命中的空结果同样生效。
     * @param rawValue - 转换前的内容
     * @returns 首个匹配规则的结果
     */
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

/**
 * 截短文本，末尾补一个省略号。
 * @param value - 原文
 * @param maxLength - 最多保留多少个 UTF-16 码元，省略号另算
 * @returns 未指定上限或未超长时返回原文，否则返回截短后的文本
 */
function formatString(value: string, maxLength?: number): string {
  return maxLength !== undefined && value.length > maxLength ? `${value.slice(0, maxLength)}…` : value
}

/**
 * 按本地时区显示日期。
 * @param value - 日期、日期字符串或毫秒时间戳
 * @param format - 显示格式，默认精确到秒
 * @returns 格式化后的日期，无效日期显示 /
 */
function formatLocalDate(value: unknown, format = 'YYYY-MM-DD HH:mm:ss'): string {
  const date = isJSDate(value) ? value : new Date(typeof value === 'string' ? value : Number(value))
  return isFinite(date.getTime()) ? formatDate(date, { format, zone: 'local' }) : '/'
}
