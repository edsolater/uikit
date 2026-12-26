/**
 * 有序成员的分层导航插件。
 *
 * 在当前层移动，进入下一层时保存原位置，返回时按成员标识恢复。
 *
 * 让不同的交互方式共用同一处导航位置，焦点和选中值由使用方决定。
 */
import { clamp, createStack, type ID } from '@edsolater/fnkit'
import { createState, state, val, type Source, type Val } from '@/foundation'
import { configPlugin } from '../../tools/configPlugin'
import { createInactivePlugin } from '../../tools/createInactivePlugin'
import { keyboard } from '../keyboard/keyboard'

/** 各层使用相同的边界规则，成员按来源中的顺序排列。 */
export interface NavigationOptions<T extends ID> {
  /** 根层可到达的成员标识，同层内唯一。 */
  items: Source<T[]>

  /** 是否允许从一端绕到另一端，默认停在边界。 */
  loop?: boolean

  /** 默认支持逐层进退。设为 false 时只在当前列表移动。 */
  stack?: boolean

  /**
   * 开启导航栈且有当前项时，按 Enter 或调用 enter() 会查找下一层。
   * @param current - 当前成员的标识
   * @returns 返回下一层的列表来源。返回 undefined 时留在原层，返回空数组会进入空层。
   * @example
   * const { plugin: navigation_, controller } = configPlugin(navigation, {
   *   items: ['首页', '文档'],
   *   getChildren: page => page === '文档' ? ['指南', '参考'] : undefined,
   * })
   * const view = <Card use={navigation_}>{controller.current}</Card>
   * // 卡片挂载并聚焦后，在“首页”按 Enter 仍显示“首页”。
   * // 按 → 到“文档”，按 Enter 显示“指南”，再按 Esc 回到“文档”。
   */
  getChildren?: (current: T) => Source<T[]> | undefined
}

/** 保存列表来源以跟随重排，按标识找回离开时的成员。 */
interface NavigationLevel<T extends ID> {
  items: Source<T[]>
  target?: T
}

/** 当前层的成员与位置。空列表没有当前位置，移动操作不生效。 */
export interface NavigationController<T extends ID> {
  /** 当前层的有序标识。 */
  items: Source<T[]>

  /** 默认指向首项。目标暂时缺失时使用首项，空列表时为 undefined。 */
  current: Source<Val<T> | undefined>

  /** 从零开始的位置，空列表时为 undefined。 */
  currentIndex: Source<number | undefined>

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
   * 保存当前位置，进入下一层并从首项开始。关闭导航栈时保持原位。
   * @param items - 直接指定下一层的列表。省略时，若有当前项就用 getChildren 查找下一层，找不到则留在原层。
   * @example
   * const { controller } = configPlugin(navigation, { items: ['江苏'] })
   * const view = (
   *   <Flex>
   *     <Text>{controller.current}</Text>
   *     <Button onClick={() => controller.enter(['南京', '苏州'])}>查看城市</Button>
   *     <Button onClick={controller.back}>返回</Button>
   *   </Flex>
   * )
   * // 挂载后点击“查看城市”显示“南京”，点击“返回”重新显示“江苏”。
   */
  enter(items?: Source<T[]>): void

  /**
   * 返回上一层，按标识找回离开时的成员。已在根层或关闭导航栈时保持原位。
   */
  back(): void
}

/**
 * 用键盘或控制器切换列表中的当前项。
 * 宿主自身聚焦时，方向键同层移动，Home 和 End 定位首尾。
 * 导航栈默认开启。按 Enter 进入 getChildren 提供的下一层，按 Esc 返回原来的位置。
 * @param options - 根层列表与边界规则
 * @returns 可交给宿主 use 的插件和负责移动、进退层级的控制器。
 * @example
 * const { plugin: navigation_, controller } = configPlugin(navigation, {
 *   items: ['首页', '文档', '设置'],
 *   loop: true,
 * })
 * const view = <Card use={navigation_}>{controller.current}</Card>
 * // 卡片挂载后显示“首页”。聚焦卡片，按 ← 绕到“设置”，再按 → 回到“首页”。
 */
export function navigation<T extends ID>(options: NavigationOptions<T>) {
  return createInactivePlugin<NavigationOptions<T>, NavigationController<T>>({
    name: 'navigation',
    // 每次创建插件时独立持有当前层和返回路径。
    pluginCore({ pluginOptions, addProps }) {
      const parents = pluginOptions.stack === false ? undefined : createStack<NavigationLevel<T>>()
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

      const controller = {
        items: position.items,
        current: position.current,
        currentIndex: position.currentIndex,
        next: () => move(1),
        previous: () => move(-1),
        first: () => moveTo(0),
        last: () => moveTo(val(position).items.length - 1),
        goTo: value => moveTo(val(position).items.indexOf(value)),
        // 保存实际停留的成员，父层仍使用原来的列表来源。
        enter(items?: Source<T[]>): void | false {
          if (!parents) return false
          const target = val(position).current
          const children = items ?? (target === undefined ? undefined : pluginOptions.getChildren?.(target))
          if (children === undefined) return false
          parents.push({ items: val(level).items, target })
          level.set({ items: children })
        },
        // 逐层恢复，保留根层。
        back(): void | false {
          const parent = parents?.pop()
          if (!parent) return false
          level.set(parent)
        },
      } satisfies NavigationController<T>

      const { plugin: keyboard_ } = configPlugin(keyboard, {
        shortcuts: {
          'up, left': controller.previous,
          'down, right': controller.next,
          home: controller.first,
          end: controller.last,
          enter: () => controller.enter(),
          escape: controller.back,
        },
      })
      addProps({ use: keyboard_ })
      return controller
    },
  })(options)
}
