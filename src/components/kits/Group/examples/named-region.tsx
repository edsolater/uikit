/**
 * 具名区域的存在条件示例。
 *
 * 用区域外的按钮切换整组输入，观察恢复后仍保留编辑内容。
 *
 * Group 只表达区域，操作与排列分别由 Button 和 Flow 承担。
 */
import { createState } from '@/foundation'
import { Button } from '../../Button/Button'
import { Field } from '../../Field/Field'
import { Flow } from '../../Flow/Flow'
import { Input } from '../../Input/Input'
import { Group } from '../Group'

/**
 * 展示 label 在前、if 在后的区域声明，以及子内容跨显隐复用。
 */
export function NamedRegionExample() {
  /** 编辑区域当前是否存在。 */
  const visible = createState(false)
  return (
    <Flow $col>
      <Button onClick={() => { visible.set(value => !value) }}>切换编辑区域</Button>
      <Group label="研究备注编辑区域" if={visible}>
        <Field label="研究备注">{id => <Input id={id} />}</Field>
      </Group>
    </Flow>
  )
}
