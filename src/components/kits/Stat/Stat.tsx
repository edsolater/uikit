/** 在内容频繁变化时保持信息单元的阅读位置。 */
import { createEffect, createState, state, val } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit, type KitComponent } from '../../tools/kit'
import {
  componentName,
  statPropDefinition,
  type StatProps,
  type StatController,
} from './Stat.prop'
import { getStatHeightMemory, rememberStatHeight, statWidthBucket } from './statHeightCache'
import './Stat.style'

/**
 * 承载任意读数、说明或组合内容。初次为空时预留一行，随后保留本实例
 * 已呈现内容的最大高度。传入 heightKey 时，加载阶段可复用相近宽度的历史高度。
 * fitContent 使组件随当前内容收放。
 */
export const Stat: KitComponent<{
  props: StatProps
  controller: StatController
}> = kit(
  {
    name: componentName,
    componentDescription: '承载动态信息',
    propDefinition: statPropDefinition,
  },
  (props, { name }) => {
    const content = createState<HTMLDivElement | undefined>(undefined, { ownedWrite: true })
    const tallest = createState(0)
    const remembered = createState(0)
    const fitContentAttribute = state(props.fitContent, fit => fit ? '' : undefined)
    const contentHeight = state(() => `${Math.max(val(tallest), val(remembered))}px`)
    let currentKey: string | undefined
    let currentWidthBucket: number | undefined
    let measured = false

    /** 只有持久化位置需要等待内容就绪，无位置时不消费该异步来源。 */
    const measurementReady = state(() => val(props.heightKey) ? props.ready : undefined)

    createEffect(
      [content, props.heightKey, measurementReady, props.fitContent],
      ([element, heightKey, ready, fitContent]) => {
        if (!element || fitContent) return
        if (heightKey !== currentKey) {
          currentKey = heightKey
          currentWidthBucket = undefined
          measured = false
        }

        const memory = heightKey ? getStatHeightMemory(heightKey) : undefined
        let observing = true
        void memory?.loaded.then(() => {
          // 当前宽度已有真实测量时，迟到的历史记录不再改变布局。
          if (observing && currentWidthBucket !== undefined && !measured) {
            remembered.set(memory.heights.get(currentWidthBucket) ?? 0)
          }
        })

        // ready 变化时重新观察，真实内容和占位等高也会收到一次测量。
        const observer = new ResizeObserver(([entry]) => {
          const { inlineSize, blockSize: height } = entry.borderBoxSize[0]
          const hasRealContent = ready ?? (height > 0)
          if (!memory) remembered.set(0)
          if (heightKey && memory && inlineSize > 0) {
            const widthBucket = statWidthBucket(inlineSize)
            if (widthBucket !== currentWidthBucket) {
              currentWidthBucket = widthBucket
              measured = false
              remembered.set(hasRealContent ? 0 : memory.heights.get(widthBucket) ?? 0)
            }
            if (hasRealContent) {
              measured = true
              void rememberStatHeight(heightKey, memory, widthBucket, height)
            }
          }
          if ((!memory || (hasRealContent && inlineSize > 0)) && height > val(tallest)) {
            tallest.set(height)
          }
        })
        observer.observe(element, { box: 'border-box' })
        return () => {
          observing = false
          observer.disconnect()
        }
      },
    )
    return (
      <Piv
        shadowProps={props}
        class={name}
        htmlProps={{
          'data-fit-content': fitContentAttribute,
        }}
        style={{ '--stat-content-height': contentHeight }}
      >
        <Piv
          class="StatContent"
          domRef={element => {
            content.set(element)
            return () => content.set(undefined)
          }}
        >
          {props.children}
        </Piv>
      </Piv>
    )
  },
)
