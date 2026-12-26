// @vitest-environment jsdom
import { createRoot, flush } from 'solid-js'
import { render } from '@solidjs/web'
import { describe, expect, test } from 'vitest'
import { createState, Errored } from '@/foundation'
import { Piv } from '../Piv'
import { mergePivProps } from './mergePivProps'
import { configPlugin } from '../../plugins/tools/configPlugin'
import { createInactivePlugin } from '@/components/plugins/tools/createInactivePlugin'

describe('配置插件消费', () => {
  test('合并 class 时空来源保留其他层的类名与单个来源的身份', () => {
    const { missing, value, merged, trailing, literal, dispose } = createRoot(
      dispose => {
        const missing = createState<string | undefined>(undefined)
        const value = [['nested']]
        const merged = mergePivProps({
          class: value,
          shadowProps: { class: missing },
        })
        const trailing = mergePivProps({
          class: missing,
          shadowProps: { class: 'low' },
        })
        const literal = mergePivProps({
          class: undefined,
          shadowProps: { class: 'low' },
        })
        return { missing, value, merged, trailing, literal, dispose }
      },
    )
    try {
      expect(merged.class).toBe(value)
      missing.set('prefix')
      flush()
      expect(merged.class).toEqual(['prefix', ['nested']])
      missing.set(undefined)
      flush()
      expect(merged.class).toBe(value)
      expect(trailing.class).toBe('low')
      expect(literal.class).toBe('low')
    } finally {
      dispose()
    }
  })

  test('多来源只展开顶层数组，稀疏洞消失但显式 undefined 和来源读取顺序保留', () => {
    createRoot(dispose => {
      const sparse = new Array<string | undefined>(4)
      sparse[1] = 'low'
      sparse[3] = undefined
      const reads: string[] = []
      const merged = mergePivProps({
        get class() {
          reads.push('high')
          return 'high'
        },
        shadowProps: [
          {
            get class() {
              reads.push('low')
              return sparse
            },
          },
          {
            get class() {
              reads.push('middle')
              return [['nested'], 'middle']
            },
          },
        ],
      })
      reads.length = 0
      expect(merged.class).toEqual([
        'low',
        undefined,
        ['nested'],
        'middle',
        'high',
      ])
      expect(reads).toEqual(['high', 'middle', 'low'])
      dispose()
    })
  })

  test('完整声明进入原绑定链，构建一次并提供节点接入清理', () => {
    const host = document.createElement('div')
    let builds = 0
    let nestedBuilds = 0
    let refs = 0
    let cleaned = 0
    let nestedCleaned = 0
    let clicks = 0
    const dispose = render(() => {
      const nested_ = configPlugin(createInactivePlugin({
        name: 'nested',
        pluginCore({ addProps }) {
          nestedBuilds += 1
          addProps({
            htmlProps: { 'data-nested': 'complete' },
            domRef: () => {
              return () => {
                nestedCleaned += 1
              }
            },
          })
          addProps({
            domRef: () => () => {
              nestedCleaned += 1
            },
          })
          return {}
        },
      }))
      const injected_ = configPlugin(createInactivePlugin({
        name: 'injected',
        pluginCore({ addProps }) {
          builds += 1
          addProps({
            id: 'complete',
            class: 'complete',
            style: { color: 'red' },
            htmlProps: { title: 'complete' },
            on: {
              click: () => {
                clicks += 1
              },
            },
            use: nested_,
          })
          addProps({
            domRef: () => {
              refs += 1
              return () => {
                cleaned += 1
              }
            },
          })
          return {}
        },
      }))
      return <Piv use={injected_} />
    }, host)
    const element = host.firstElementChild as HTMLElement
    expect([builds, nestedBuilds]).toEqual([1, 1])
    expect([
      element.id,
      element.className,
      element.style.color,
      element.title,
    ]).toEqual(['complete', 'complete', 'red', 'complete'])
    expect(refs).toBe(1)
    expect(element.dataset.nested).toBe('complete')
    element.click()
    expect(clicks).toBe(1)
    dispose()
    expect([cleaned, nestedCleaned]).toEqual([1, 2])
  })

  test('addProps 提交的 as 与 if 参与结构选择，首次隐藏不创建，之后显隐复用元素', () => {
    const host = document.createElement('div')
    const visible = createState(false)
    const attached: HTMLElement[] = []
    const released: HTMLElement[] = []
    const dispose = render(() => {
      const capability_ = configPlugin(createInactivePlugin({
        name: 'structural',
        pluginCore({ addProps }) {
          addProps({ as: 'button', if: visible })
          addProps({
            domRef: el => {
              attached.push(el)
              return () => released.push(el)
            },
          })
          return {}
        },
      }))
      return <Piv use={capability_}>内容</Piv>
    }, host)
    expect(host.firstElementChild).toBeNull()
    expect(attached).toEqual([])

    visible.set(true)
    flush()
    const button = host.querySelector('button')!
    expect(button.textContent).toBe('内容')
    expect(attached).toEqual([button])

    visible.set(false)
    flush()
    expect(host.firstElementChild).toBeNull()
    expect(released).toEqual([])

    visible.set(true)
    flush()
    const next = host.querySelector('button')!
    expect(next).toBe(button)
    expect(attached).toEqual([button])
    dispose()
    expect(released).toEqual([button])
  })

  test('use 数组后项优先，与 shadowProps 数组后项优先一致', () => {
    const host = document.createElement('div')
    const first = createInactivePlugin({
      name: 'first',
      pluginCore({ addProps }) {
        addProps({ as: 'button' })
        return {}
      },
    })
    const second = createInactivePlugin({
      name: 'second',
      pluginCore({ addProps }) {
        addProps({ as: 'a' })
        return {}
      },
    })
    const dispose = render(
      () => (
        <>
          <Piv use={[first(), second()]} />
          <Piv use={[second(), first()]} />
          <Piv shadowProps={[{ as: 'span' }, { as: 'p' }]} />
        </>
      ),
      host,
    )
    expect(host.children[0].localName).toBe('a')
    expect(host.children[1].localName).toBe('button')
    expect(host.children[2].localName).toBe('p')
    dispose()
  })

  test('返回无效结果的配置函数与缺少有效 plugin 的对象被拒绝，能力结果与 plugin 均可使用', () => {
    createRoot(dispose => {
      const capability_ = configPlugin(createInactivePlugin({
        name: 'valid',
        pluginCore({ addProps }) {
          addProps({ htmlProps: { title: 'valid' } })
          return {}
        },
      }))
      const plainCallback = () => undefined
      /**
       * 在错误边界内挂载声明，使非法 Plugin 的拒绝不终止整个响应式调度器。
       */
      const mount = (use: Parameters<typeof Piv>[0]['use']) => {
        let error: unknown
        const release = render(
          () => (
            <Errored
              fallback={caught => {
                error = caught()
                return null
              }}
            >
              <Piv use={use} />
            </Errored>
          ),
          document.createElement('div'),
        )
        return { error, release }
      }

      for (const invalid of [plainCallback, { plugin: plainCallback }, {}]) {
        const rejected = mount(invalid as never)
        expect(rejected.error).toBeInstanceOf(TypeError)
        expect((rejected.error as Error).message).toContain('需要 Plugin')
        rejected.release()
      }

      mount(capability_).release()
      mount(capability_.plugin).release()
      mount([capability_, capability_.plugin]).release()
      dispose()
    })
  })

  test('多次提交与 shadowProps 数组的嵌套声明使用相同优先级', () => {
    const host = document.createElement('div')
    const dispose = render(() => {
      const first = { shadowProps: { as: 'button' as const } }
      const second = { shadowProps: { as: 'a' as const } }
      const capability_ = configPlugin(createInactivePlugin({
        name: 'nestedPriority',
        pluginCore({ addProps }) {
          addProps(first)
          addProps(second)
          return {}
        },
      }))
      return (
        <>
          <Piv use={capability_} />
          <Piv shadowProps={[first, second]} />
        </>
      )
    }, host)
    expect([...host.children].map(element => element.localName)).toEqual([
      'a',
      'a',
    ])
    dispose()
  })
})
