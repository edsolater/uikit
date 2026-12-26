/**
 * 在同一张卡片上演示两套快捷键。
 *
 * 方向键调整计数，Shift 配合上下键每次调整 10。请求清零后只接收确认和取消。
 *
 * 退出确认时恢复原方案。保存按钮通过点击或 Ctrl+S 记录当前值。
 */
import { createState, val } from '@/foundation'
import { Button } from '@/components/kits/Button/Button'
import { Card } from '@/components/kits/Card/Card'
import { Flex } from '@/components/kits/Flex/Flex'
import { Heading } from '@/components/kits/Heading/Heading'
import { Text } from '@/components/kits/Text/Text'
import { kit, type KitProps } from '@/components/tools/kit'
import { configPlugin } from '../../../tools/configPlugin'
import { focusable } from '../../focusable/focusable'
import { keyboard, shortcut } from '../keyboard'

/**
 * 用可见的计数变化演示单键、组合键和临时按键方案。
 * @example
 * const view = <ShortcutCounterExample />
 * // 挂载后聚焦卡片，按 ↑ 再按 Shift+↑ 得到 11，按 Enter 后按 Esc 保留 11。
 */
export const ShortcutCounterExample = kit<KitProps>(
  {
    name: 'ShortcutCounterExample',
    componentDescription: '用快捷键计数和确认清零',
  },
  // 只在请求清零时压入临时方案，确认和取消都返回计数模式。
  () => {
    const count = createState(0)
    const saved = createState<number>()
    // 点击和按键使用同一个普通动作，保存时才取得当前计数。
    const save = () => { saved.set(val(count)) }
    const confirming = createState(false)
    const { plugin: keyboard_, controller } = configPlugin(keyboard, {
      stack: true,
      shortcuts: {
        'up, right': () => { count.set(n => n + 1) },
        'down, left': () => { count.set(n => n - 1) },
        'shift+up': () => { count.set(n => n + 10) },
        'shift+down': () => { count.set(n => n - 10) },
        // 松开再按 Enter 才能发起下一次确认。
        enter: ({ event }) => {
          if (!event.repeat) requestReset()
        },
      },
    })

    /**
     * 暂停计数，等待确认或取消清零。
     * @example
     * // 卡片已挂载并聚焦，当前正在计数。
     * requestReset() // 卡片提示确认清零。按 Esc 保留原数值并恢复方向键。
     */
    function requestReset() {
      confirming.set(true)
      controller.push({
        // 长按发起确认的 Enter 不会直接清零。
        enter: ({ event }) => {
          if (event.repeat) return
          count.set(0)
          resumeCounting()
        },
        escape: resumeCounting,
      })
    }

    /**
     * 退出清零确认，恢复计数快捷键。
     */
    function resumeCounting() {
      controller.pop()
      confirming.set(false)
    }

    return (
      <Card
        class="example-card"
        use={[keyboard_, focusable()]}
        htmlProps={{ role: 'group', 'aria-label': '快捷键计数器', 'aria-describedby': 'counter-keys' }}
      >
        <Flex $col>
          <Heading>Keyboard</Heading>
          <Text tone="hint">点击卡片或按 Tab 聚焦，再试试下面的快捷键。</Text>
          <Text htmlProps={{ 'aria-live': 'polite' }}>
            当前计数　<Text strong>{count}</Text>
          </Text>
          <Flex $col id="counter-keys" htmlProps={{ 'aria-live': 'polite' }}>
            {val(confirming) ? (
              <>
                <Text tone="warning">要清零吗？确认期间方向键暂停计数。</Text>
                <Text><Text strong>Enter</Text> 确认清零，<Text strong>Esc</Text> 取消</Text>
              </>
            ) : (
              <>
                <Text><Text strong>↑ 或 →</Text> 加 1，<Text strong>↓ 或 ←</Text> 减 1</Text>
                <Text><Text strong>Shift + ↑</Text> 加 10，<Text strong>Shift + ↓</Text> 减 10</Text>
                <Text><Text strong>Enter</Text> 请求清零</Text>
              </>
            )}
          </Flex>
          {/* use 中的 props 是 Promise 代理，未就绪时不能同步取值。传递字段后由 shortcut 跟随当前动作。 */}
          <Text tone="hint">点击保存计数，或先用 Tab 聚焦保存按钮，再按 Ctrl+S。</Text>
          <Button
            onClick={save}
            use={(props) => shortcut({ key: 'ctrl+s', action: props.onClick })}
          >
            保存计数（Ctrl+S）
          </Button>
          <Text htmlProps={{ 'aria-live': 'polite' }}>上次保存　{val(saved, '尚未保存')}</Text>
        </Flex>
      </Card>
    )
  },
)
