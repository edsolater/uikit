/**
 * StableCell 的独立内容与历史占位示例。
 *
 * 展示自然内容改变空间以及卸载后的记忆恢复。
 *
 * 不使用 Table，直接证明尺寸能力可由其他布局消费。
 */
import { Button, Flex, Heading, StableCell, Text } from '../../..'
import { createState, For, Show, val } from '@/foundation'

/**
 * 在真实内容和加载占位之间切换，观察独立容器的平滑空间变化。
 * @returns 可切换内容的占位容器
 * @example
 * <StableCellExample /> // 切换加载状态观察尺寸变化
 */
export function StableCellExample() {
  /** 当前是否挂载内容容器。 */
  const mounted = createState(true)
  /** 当前是否允许用真实内容更新记录。 */
  const ready = createState(true)
  /** 内容段落数量直接决定自然空间，不为容器手填宽高。 */
  const paragraphCount = createState(2)
  return (
    <Flex $col>
      <Heading>StableCell · 独立尺寸记忆</Heading>
      <Text>增加或减少段落可观察空间过渡。卸载后再次挂载，加载阶段先使用已记忆的尺寸；刷新页面也保留记录。</Text>
      <Flex>
        <Button
          onClick={() => {
            paragraphCount.set(6)
          }}
        >
          内容增高
        </Button>
        <Button
          onClick={() => {
            paragraphCount.set(1)
          }}
        >
          内容收小
        </Button>
        <Button
          onClick={() => {
            mounted.set(false)
          }}
        >
          卸载
        </Button>
        <Button
          onClick={() => {
            ready.set(false)
            mounted.set(true)
          }}
        >
          再次挂载，使用记忆
        </Button>
        <Button
          onClick={() => {
            ready.set(true)
          }}
        >
          内容就绪
        </Button>
      </Flex>
      <Show when={mounted}>
        <StableCell
          identity={{ widthKey: 'example', source: 'content' }}
          scope={{ width: 'stable-cell-example-width', height: 'stable-cell-example-height' }}
          ready={ready}
        >
          <Show when={ready}>
            <Flex $col>
              <For each={Array.from({ length: val(paragraphCount) }, (_, index) => index + 1)}>
                {index => <Text>{'第 ' + index + ' 段：这段内容决定自然尺寸。'}</Text>}
              </For>
            </Flex>
          </Show>
        </StableCell>
      </Show>
    </Flex>
  )
}
