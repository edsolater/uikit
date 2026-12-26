/**
 * 有序成员的分层导航插件。
 *
 * 在当前层移动，进入下一层时保存原位置，返回时按成员标识恢复。
 *
 * 让不同的交互方式共用同一处导航位置，焦点和选中值由使用方决定。
 */
import { clamp, createStack, type ID } from '@edsolater/fnkit'
import { createState, state, val, type Source, type Val } from '@/foundation'
import { createInactivePlugin } from '../../tools/createInactivePlugin'

/** 各层使用相同的边界规则，成员按来源中的顺序排列。 */
export interface NavigatableOptions<T extends ID> {
  /** 根层可到达的成员标识，同层内唯一。 */
  items: Source<readonly T[]>

  /** 是否允许从一端绕到另一端，默认停在边界。 */
  loop?: boolean
}

/** 保存列表来源以跟随重排，按标识找回离开时的成员。 */
interface NavigationLevel<T extends ID> {
  items: Source<readonly T[]>
  target?: T
}

/** 当前层的成员与位置。空列表没有当前位置，移动操作不生效。 */
export interface NavigatableController<T extends ID> {
  /** 当前层的有序标识。 */
  readonly items: Source<readonly T[]>

  /** 默认指向首项。目标暂时缺失时使用首项，空列表时为 undefined。 */
  readonly current: Source<Val<T> | undefined>

  /** 从零开始的位置，空列表时为 undefined。 */
  readonly currentIndex: Source<number | undefined>

  /**
   * 移到下一项。
   */
  next(): void

  /**
   * 移到上一项。
   */
  previous(): void

  /**
   * 移到首项。
   */
  first(): void

  /**
   * 移到末项。
   */
  last(): void

  /**
   * 跳到当前层的指定成员，未找到时保持原位。
   * @param value - 成员标识
   */
  goTo(value: T): void

  /**
   * 保存当前位置，进入新一层并从首项开始。
   * @param items - 新一层按顺序排列的可到达成员标识，同层内唯一。
   */
  enter(items: Source<readonly T[]>): void

  /**
   * 恢复上一层的列表和位置，已经在根层时保持原位。
   */
  back(): void
}

/**
 * 为一组有序标识创建独立导航，所有层共用循环设置。
 * @param options - 根层列表与边界规则
 * @returns 可交给宿主 use 的插件和负责移动、进退层级的控制器。
 * @example
 * const { plugin: letNavigatable_, controller } = letNavigatable<string>({ items: ['首页', '文档'] })
 * controller.next()
 * controller.enter(['指南', '参考'])
 * controller.back()
 * val(controller.current) // '文档'
 */
export function letNavigatable<T extends ID>(options: NavigatableOptions<T>) {
  return createInactivePlugin<NavigatableOptions<T>, NavigatableController<T>>({
    name: 'navigatable',
    // 每次创建插件时独立持有当前层和返回路径。
    pluginCore({ pluginOptions }) {
      const parents = createStack<NavigationLevel<T>>()
      const level = createState<NavigationLevel<T>>({ items: pluginOptions.items })

      /** 连续移动读取整层位置，不依赖宿主何时刷新各个显示字段。 */
      const position = state(
        // 列表顺序改变后，同一个标识可能出现在新的位置。
        () => {
          const { items, target } = val(level)
          const values = val(items)
          const index = target === undefined ? 0 : Math.max(0, values.indexOf(target))
          return { items: values, current: values[index], currentIndex: values.length ? index : undefined }
        },
      )

      /**
       * 记录列表中实际存在的目标。
       * @param index - 当前层内的位置，越界时保持原位。
       */
      function moveTo(index: number) {
        const target = val(position).items[index]
        if (target !== undefined) level.set({ items: val(level).items, target })
      }

      /**
       * 从当前位置移动一步，按配置处理首尾边界。
       * @param step - 前进用 1，后退用 -1。
       */
      function move(step: 1 | -1) {
        const { items, currentIndex } = val(position)
        if (currentIndex === undefined) return
        const size = items.length
        const next = currentIndex + step
        moveTo(pluginOptions.loop ? (next + size) % size : clamp(0, next, size - 1))
      }

      return {
        items: position.items,
        current: position.current,
        currentIndex: position.currentIndex,
        next: () => move(1),
        previous: () => move(-1),
        first: () => moveTo(0),
        last: () => moveTo(val(position).items.length - 1),
        goTo: value => moveTo(val(position).items.indexOf(value)),
        // 保存实际停留的成员，父层仍使用原来的列表来源。
        enter(items) {
          parents.push({ items: val(level).items, target: val(position).current })
          level.set({ items })
        },
        // 逐层恢复，保留根层。
        back() {
          const parent = parents.pop()
          if (parent) level.set(parent)
        },
      }
    },
  })(options)
}
