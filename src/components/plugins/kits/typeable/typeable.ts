/** 原生输入与多行输入的文字输入接入：持有节点、组合焦点并统一交付文本与按键事件。 */
import { createState, val, type State } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { configPlugin } from '../../tools/configPlugin'
import { createInactivePlugin } from '../../tools/createInactivePlugin'
import { focusable, type FocusableController } from '../focusable/focusable'

/** 支持原生 value 的文字输入节点。 */
export type TypeableElement = HTMLInputElement | HTMLTextAreaElement

/** 已知输入节点类型的原生事件。 */
export interface TypeableSample<Element extends TypeableElement, EventType extends Event = Event> {
  element: Element
  event: EventType
}

/** 文本传输与按键事件回调，不定义值同步、格式化或提交规则。 */
export interface TypeableOptions<Element extends TypeableElement> {
  /** 构建时固定；只控制 typeable 自己选择的外观。 */
  $headless?: boolean
  /**
   * 接收编辑后的文本。
   * @param text - 当前文本
   * @param sample - 输入节点和事件
   */
  onInput?: (text: string, sample: TypeableSample<Element>) => void
  /**
   * 处理按键。
   * @param sample - 输入节点和键盘事件
   */
  onKeyDown?: (sample: TypeableSample<Element, KeyboardEvent>) => void
  /**
   * 获得焦点时触发。
   * @param sample - 聚焦节点及事件
   */
  onFocus?: (sample: TypeableSample<Element, FocusEvent>) => void
  /**
   * 失去焦点时触发。
   * @param sample - 失焦节点及事件
   */
  onBlur?: (sample: TypeableSample<Element, FocusEvent>) => void
}

/** 挂载节点与同一份焦点能力。 */
export interface TypeableController<Element extends TypeableElement> extends FocusableController {
  element: State<Element | undefined>
}

/**
 * 配置原生文字输入能力，输入回调直接取得当前文本和类型化节点。
 * 按键回调允许 preventDefault；格式化、校验与提交策略由组件拥有。
 * 详细用法见 [文字输入能力](./typeable.spec.md)。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const { plugin: typeable_ } = configPlugin(typeable, { onInput: text => save(text) })
 * const view = <Piv as="input" use={typeable_} />
 * @param options - 输入回调与焦点配置
 * @returns 输入插件和控制器
 */
export function typeable<Element extends TypeableElement = HTMLInputElement>(options: TypeableOptions<Element> = {}) {
  return createInactivePlugin<TypeableOptions<Element>, TypeableController<Element>>({
    name: 'typeable',
    // 跟踪当前输入节点并转发文本变化
    pluginCore({ pluginOptions, addProps }) {
      /** 当前挂载的输入节点，类型与交付给事件回调的节点一致。 */
      const element = createState<Element | undefined>(undefined, { ownedWrite: true }) as State<Element | undefined>
      const { plugin: focusable_, controller } = configPlugin(focusable, {
        $headless: true,
        onFocus: ({ element, event }) => pluginOptions.onFocus?.({ element: element as Element, event }),
        onBlur: ({ element, event }) => pluginOptions.onBlur?.({ element: element as Element, event }),
      })
      // 内部只提供焦点行为；原生编辑节点由 typeable 自己选择共享外观。
      if (!pluginOptions.$headless) {
        addProps({
          style: declareTokenStyles({ 'focusable-scope': 'self' }),
          htmlProps: { 'data-focusable-appearance': 'self' },
        })
      }
      addProps({
        use: focusable_,
        // 记录输入节点，退出时解除关联
        domRef: node => {
          element.set(node as Element)
          return () => {
            if (val(element) === node) element.set(undefined)
          }
        },
        on: {
          // 将编辑后的文本和原始事件交给调用方
          input: ({ element, event }) => {
            const inputElement = element as Element
            pluginOptions.onInput?.(inputElement.value, { element: inputElement, event })
          },
          keydown: {
            passive: false,
            callback: ({ element, event }) => pluginOptions.onKeyDown?.({ element: element as Element, event }),
          },
        },
      })
      return { ...controller, element }
    },
  })(options)
}
