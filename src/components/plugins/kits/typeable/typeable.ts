/** 原生输入与多行输入的文字输入接入：持有节点、组合焦点并统一交付文本与按键事件。 */
import { createState, val, type State } from '@/foundation'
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
  onInput?: (text: string, sample: TypeableSample<Element>) => void
  onKeyDown?: (sample: TypeableSample<Element, KeyboardEvent>) => void
  onFocus?: (sample: TypeableSample<Element, FocusEvent>) => void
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
 * const { plugin: letTypeable } = typeable({ onInput: text => save(text) })
 * <Piv as="input" use={letTypeable} />
 */
export function typeable<Element extends TypeableElement = HTMLInputElement>(options: TypeableOptions<Element> = {}) {
  return createInactivePlugin<TypeableOptions<Element>, TypeableController<Element>>({
    name: 'typeable',
    pluginCore({ pluginOptions, addProps }) {
      /** 当前挂载的输入节点，类型与交付给事件回调的节点一致。 */
      const element = createState<Element | undefined>(undefined, { ownedWrite: true }) as State<Element | undefined>
      const { plugin: letFocusable, controller } = focusable({
        $headless: true,
        onFocus: ({ element, event }) => pluginOptions.onFocus?.({ element: element as Element, event }),
        onBlur: ({ element, event }) => pluginOptions.onBlur?.({ element: element as Element, event }),
      })
      // 内部只提供焦点行为；原生编辑节点由 typeable 自己选择共享外观。
      if (!pluginOptions.$headless) {
        addProps({ htmlProps: { 'data-focusable-appearance': 'self' } })
      }
      addProps({
        use: letFocusable,
        domRef: node => {
          element.set(node as Element)
          return () => {
            if (val(element) === node) element.set(undefined)
          }
        },
        on: {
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
