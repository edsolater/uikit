/**
 * Select 的有限选项示例。
 *
 * 选择工作阶段，并显示对应的业务读数。
 *
 * 让使用者验证选择结果，而非只看到静态控件。
 */
import { Field, Flex, Select, Text } from '@/components'
import { createState, val } from '@/foundation'
/**
 * 选择工作阶段并显示当前结果。
 * @returns 选项和选中结果
 * @example
 * <OptionSelectionExample /> // 选中后显示工作阶段
 */
export function OptionSelectionExample() {
  const value = createState('pending')
  const labels: Record<string, string> = {
    pending: '待开始',
    running: '进行中',
    done: '已完成',
  }
  return (
    <Flex>
      <Field label="工作阶段">
        <Select
          value={value}
          options={[
            { value: 'pending', label: '待开始' },
            { value: 'running', label: '进行中' },
            { value: 'done', label: '已完成' },
          ]}
          onChange={value.set}
        />
      </Field>
      <Text>{'当前阶段：' + labels[val(value)]}</Text>
    </Flex>
  )
}
