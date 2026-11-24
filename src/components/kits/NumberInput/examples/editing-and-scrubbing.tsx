/**
 * NumberInput 的键入、范围调整和校验示例。
 *
 * 直接绑定调用方的 State，并显示拖动完成后提交的值。
 *
 * 让读者从页面操作理解数值编辑与发布的时机。
 */
import { createState, val } from '@/foundation'
import { Field, Flow, Heading, NumberInput, Text } from '@/components'

/**
 * 展示简单绑定、负数范围和自定义验证。
 */
export function EditingAndScrubbingExample() {
  /** 普通小数字段的当前值。 */
  const price = createState('2.5')
  /** 通过输入或拖动发布的偏移量。 */
  const offset = createState('-24')
  /** 拖动松手、Enter 或失焦后取得的有效偏移量。 */
  const committedOffset = createState('-24')
  /** 正偶数字段保留用户刚刚键入的内容。 */
  const batch = createState('8')

  return (
    <Flow $col>
      <Heading level={2}>NumberInput</Heading>
      <Text>点击数字框后可键入，也可用滚轮或上下方向键调值。在框内拖动时先预览，松手后提交。</Text>
      <Text>右拖、上拖增加，左拖、下拖减少。纵向速度是横向的 10 倍，斜拖合并两轴变化。</Text>
      <Field label="单价">
        {id => <NumberInput id={id} value={price} min={0} step={0.1} onInput={value => price.set(value)} />}
      </Field>
      <Text>单价默认步长 0.1，按 Shift 粗调，按 Alt 细调。</Text>
      <Field label="负数偏移">
        {id => (
          <NumberInput
            id={id}
            value={offset}
            mode="negative"
            sliderMin={-40}
            sliderMax={-1}
            step={{ default: 2, 'alt+': 5, 'shift+alt+': 1 }}
            onInput={value => offset.set(value)}
            onCommit={value => committedOffset.set(value)}
          />
        )}
      </Field>
      <Text>步长默认 2。拖动已开始后，按 Alt 调为 5，按 Shift+Alt 调为 1。</Text>
      <Text>{`已提交的偏移量 ${val(committedOffset)}`}</Text>
      <Field label="每批数量" tooltip="输入正偶数，按 Enter 查看校验。">
        {id => (
          <NumberInput
            id={id}
            value={batch}
            mode="positive"
            showSlider={false}
            required
            acceptValue={value => value % 2 === 0}
            onInput={value => batch.set(value)}
          />
        )}
      </Field>
    </Flow>
  )
}
