/** 组合能力的构建、内部共享身份与角色配置类型。 */
import { createRoot } from 'solid-js'
import { expect, expectTypeOf, test } from 'vitest'
import { configPlugin } from './configPlugin'
import { createInactivePlugins } from './createInactivePlugins'
import { pluginMarker, type PluginCoreContext } from './createInactivePlugin'

test('组合返回可调用函数；同次调用共享内部身份，不同调用互相隔离', () => {
  createRoot(dispose => {
    const group = createInactivePlugins({
      first: {
        name: 'sample-first',
        pluginCore: ({
          pluginOptions,
          id,
        }: PluginCoreContext<{ payload: string }>) => ({
          id,
          payload: pluginOptions.payload,
        }),
      },
      second: {
        name: 'sample-second',
        pluginCore: ({ id }: PluginCoreContext<{ disabled?: boolean }>) => ({ id }),
      },
    })

    const firstCall_ = group({ first: { payload: '材料' }, second: {} })
    expect(firstCall_.plugins.first.plugin[pluginMarker]).toBe('sample-first')
    expect(firstCall_.controller.first.payload).toBe('材料')
    expect(firstCall_.controller.first).toBe(firstCall_.plugins.first.controller)
    expect(firstCall_.controller.second).toBe(
      firstCall_.plugins.second.controller,
    )
    expect(firstCall_.controller.first.id).toBe(firstCall_.controller.second.id)
    expect(firstCall_.plugins.first.plugin).not.toBe(
      firstCall_.plugins.second.plugin,
    )

    const secondCall_ = group({ first: { payload: '材料' }, second: {} })
    expect(secondCall_.controller.first.id).not.toBe(
      firstCall_.controller.first.id,
    )
    dispose()
  })
})

test('全部角色可缺省时允许无参数调用；必填角色配置仍必填', () => {
  createRoot(dispose => {
    const optional = createInactivePlugins({
      first: {
        name: 'sample-first',
        pluginCore: ({}: PluginCoreContext<Record<string, never>>) => ({}),
      },
      second: {
        name: 'sample-second',
        pluginCore: ({}: PluginCoreContext<{ flag?: boolean }>) => ({}),
      },
    })
    expect(() => optional()).not.toThrow()
    expect(() => optional({ second: { flag: true } })).not.toThrow()

    const required = createInactivePlugins({
      draggable: {
        name: 'sample-draggable',
        pluginCore: ({ pluginOptions }: PluginCoreContext<{ payload: string }>) =>
          pluginOptions,
      },
      droppable: {
        name: 'sample-droppable',
        pluginCore: ({}: PluginCoreContext<{ onDrop?: () => void }>) => ({}),
      },
    })
    expect(() => required({ draggable: { payload: '材料' } })).not.toThrow()

    if (false) {
      // @ts-expect-error draggable 的 payload 必填。
      required({})
      // @ts-expect-error 角色名拼错。
      required({ draggable: { payload: '材料' }, droppableItem: {} })
      // @ts-expect-error 公开组合配置不再接受共享 id。
      required({ draggable: { payload: '材料', id: {} } })
      // @ts-expect-error 每个角色已是结果，不能再次调用。
      required({ draggable: { payload: '材料' } }).plugins.draggable()
      required({
        draggable: { payload: '材料' },
      })
        .controller.draggable // @ts-expect-error Controller 方法拼错。
        .unrelated()
      createInactivePlugins({
        bad: {
          name: 'sample-bad',
          // @ts-expect-error pluginOptions 必须是对象，不能声明为 string。
          pluginCore: ({
            pluginOptions,
          }: PluginCoreContext<object> & { pluginOptions: string }) =>
            pluginOptions,
        },
      })
    }
    dispose()
  })
})

test('configPlugin 配置组合时保留角色类型、必填参数和快捷方法引用', () => {
  createRoot(dispose => {
    let calls = 0
    const group = createInactivePlugins(
      {
        first: {
          name: 'sample-first',
          pluginCore: ({ pluginOptions }: PluginCoreContext<{ value: number }>) => ({
            run: () => pluginOptions.value,
          }),
        },
        second: {
          name: 'sample-second',
          pluginCore: ({}: PluginCoreContext<{}>) => ({ active: true }),
        },
      },
      {
        controller(controllers) {
          calls++
          expectTypeOf(controllers.second.active).toEqualTypeOf<boolean>()
          if (false) {
            // @ts-expect-error 回调中的角色保持准确类型。
            controllers.first.unrelated()
          }
          return { run: controllers.first.run }
        },
      },
    )
    const result_ = configPlugin(group, { first: { value: 7 } })
    expect(calls).toBe(1)
    expect(result_.controller.run).toBe(result_.controller.first.run)
    expect(result_.controller.first).toBe(result_.plugins.first.controller)
    expect(result_.controller.run()).toBe(7)
    expectTypeOf(result_.controller.run).returns.toEqualTypeOf<number>()
    if (false) {
      // @ts-expect-error 扩展 Controller 不改变角色配置的必填要求。
      configPlugin(group, {})
      // @ts-expect-error 组合中的每个角色都必须提供插件和控制器。
      configPlugin(() => ({ plugins: { first: 1 }, controller: {} }))
    }
    dispose()
  })
})
