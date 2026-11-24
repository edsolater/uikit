/**
 * NumberInput 是可键入和拖动调值的原生数字框。
 *
 * 管理焦点、未发布的拖动预览及输入与提交事件。
 *
 * 让调用方直接持有业务值，浏览器持有原生编辑串和表单有效性。
 */
import { createEffect, createState, state, val, withDefault, type Val } from '@/foundation'
import { isFinite } from '@edsolater/fnkit'
import { Piv } from '../../Piv/Piv'
import { kit, type KitComponent } from '../../tools/kit'
import { dragGesture, type DragGestureSample } from '../../plugins/kits/dragGesture/dragGesture'
import { createFormFieldId, useFormFieldId } from '../FormField/FormField'
import {
  componentName,
  numberInputPropDefinition,
  type NumberInputController,
  type NumberInputProps,
} from './NumberInput.prop'
import {
  acceptsNumberText,
  normalizeNumberInput,
  numberInputBounds,
  numberInputPrecisionStep,
  numberInputSliderBounds,
  numberInputStep,
  sliderPosition,
} from './numeric-control'
import './NumberInput.style'

/** 当前拖动段的数值和位移基准。 */
type NumberDrag = {
  /** 相对于整个手势起点的横向基准。 */
  x: number
  /** 相对于整个手势起点的纵向基准。 */
  y: number
  /** 空值首次调整时按展示范围定位。 */
  value: number | undefined
  /** 修饰键切换时变更步长，同时以相同的预览值重新定位。 */
  increment: number
}

/** 原生草稿及允许它继续显示的两个业务值。 */
type NumberDraft = {
  /** 输入框保留的原文。 */
  raw: string
  /** 输入事件发生时已有的来源值。 */
  source: string
  /** 同次通知交给调用方的值。 */
  published: string
}

/**
 * 编辑数字串，可在同一控件中查看范围和拖动调值。
 */
export const NumberInput: KitComponent<{
  props: NumberInputProps
  controller: NumberInputController
}> = kit(
  {
    name: componentName,
    componentDescription: '编辑与调整数字',
    propDefinition: numberInputPropDefinition,
  },
  (props, { name }) => {
    /** Field 与实际获得焦点的原生输入使用同一身份。 */
    const id = createFormFieldId(props, useFormFieldId())
    /** Piv 的名称声明保留在真实输入上。 */
    const label = props.label
    /** 真实输入持有文字光标、编辑文本与原生校验状态。 */
    const input = createState<HTMLInputElement | undefined>(undefined, { ownedWrite: true })
    /** 格式化显示只在输入未聚焦时使用。 */
    const focused = createState(false)
    /** 实际编辑过的原文；调用方未回写时也独立保留到失焦。 */
    const draft = createState<NumberDraft>()
    /** 拖动终值发布前的数字串，空闲与未越过阈值均为 undefined。 */
    const preview = createState<string>()
    /** 当前仍持有指针捕获的拖动段。 */
    let drag: NumberDrag | undefined
    /** 已由拖动释放提交时，跳过尚未再编辑的失焦。 */
    let skipBlurCommit = false

    /** 手动输入时使用的实际验证范围。 */
    const bounds = state(() => numberInputBounds(val(props.mode), val(props.min), val(props.max)))
    /** 背景展示和调值共同使用的范围。 */
    const sliderBounds = state(() =>
      numberInputSliderBounds(val(props.mode), val(bounds), val(props.sliderMin), val(props.sliderMax)),
    )

    /**
     * 启用词法验证时保留原文，其余值按交互步长归一精度。
     */
    const normalize = (value: string) =>
      val(props.mode) || val(props.pattern) || val(props.acceptValue)
        ? value
        : normalizeNumberInput(value, numberInputPrecisionStep(val(props.step)))

    /** 当前来源与草稿的关系区分同次通知回流和外部替换。 */
    const editor = state(() => {
      const source = val(props.value)
      const current = val(draft)
      const replaced = current !== undefined && source !== current.source && source !== current.published
      return { text: current && !replaced ? current.raw : source, replaced }
    })
    /** 拖动期间以预览覆盖编辑内容。 */
    const displayText = state(() => val(preview) ?? val(editor).text)

    /**
     * 持续读取滑块开关，省略或返回 undefined 时沿用默认开启。
     */
    const showSlider = withDefault(props.showSlider, true)

    /**
     * 输出背景填充比例；展示裁剪不回写输入值。
     */
    const progress = () => {
      if (!val(showSlider)) return undefined
      const { minimum, maximum } = val(sliderBounds)
      const negative = val(props.mode) === 'negative'
      const position = sliderPosition(val(displayText), minimum, maximum, negative ? maximum : minimum)
      const ratio = maximum > minimum ? (negative ? maximum - position : position - minimum) / (maximum - minimum) : 0
      return `${ratio * 100}%`
    }

    /**
     * 按实际原文重新验证，自定义规则与浏览器原生规则共同生效。
     */
    const setValidity = (
      element: HTMLInputElement,
      text: string,
      pattern: RegExp | undefined,
      accept: Val<NumberInputProps['acceptValue']>,
    ) => {
      element.setCustomValidity(acceptsNumberText(text, pattern, accept) ? '' : '请输入符合要求的数值')
    }

    // Effect 读取各来源，真实节点挂载后由动作同步文本和校验。
    createEffect(
      [input, displayText, editor, focused, props.formatValue, props.pattern, props.acceptValue],
      ([element, text, currentEditor, editing, format, pattern, accept]) => {
        if (!element) return
        if (currentEditor.replaced) draft.set(undefined)
        const visible = editing ? text : (format?.(text) ?? text)
        if (element.value !== visible) element.value = visible
        setValidity(element, editing ? element.value : text, pattern, accept)
      },
    )

    /**
     * 保存实际编辑文本，等待本次输入事件回流或外部更换来源。
     */
    const rememberDraft = (raw: string, published: string) => {
      draft.set({ raw, source: val(props.value), published })
    }

    /**
     * 发布新的编辑数字串，附上真实输入的当前有效性。
     */
    const publish = (element: HTMLInputElement, text: string) => {
      rememberDraft(element.value, text)
      setValidity(element, element.value, val(props.pattern), val(props.acceptValue))
      props.onInput(text, element.validity.valid)
    }

    /**
     * 校验并提交当前文本。已发布的拖动终值无需再次通知 onInput。
     */
    const commit = (element: HTMLInputElement, alreadyPublished = false) => {
      const original = element.value
      setValidity(element, original, val(props.pattern), val(props.acceptValue))
      if (!element.reportValidity()) return
      const normalized = normalize(original)
      const text = Number(normalized) === element.valueAsNumber ? normalized : original
      if (text !== original) {
        element.value = text
        rememberDraft(text, text)
      }
      if (!alreadyPublished && (text !== original || text !== val(props.value))) props.onInput(text, true)
      props.onCommit?.(text)
    }

    /**
     * 让完成拖动的输入从末尾继续键入。
     */
    const moveCaretToEnd = (element: HTMLInputElement) => {
      const text = element.value
      element.value = ''
      element.value = text
    }

    /**
     * 手势激活时开始数字预览，短按仍由原生输入处理。
     */
    const startDrag = ({ element: target, event }: DragGestureSample) => {
      const element = target as HTMLInputElement
      element.focus()
      element.readOnly = true
      drag = {
        x: 0,
        y: 0,
        value: element.value === '' ? undefined : element.valueAsNumber,
        increment: numberInputStep(val(props.step), event, Boolean(val(props.mode))),
      }
    }

    /**
     * 根据指针位置预览数字，修饰键切换时从当前预览继续。
     */
    const moveDrag = ({ element, event, deltaX, deltaY }: DragGestureSample) => {
      if (!drag) return
      const previous = val(preview)
      const increment = numberInputStep(val(props.step), event, Boolean(val(props.mode)))
      if (previous !== undefined && drag.increment !== increment) {
        drag.x = deltaX
        drag.y = deltaY
        drag.value = Number(previous)
        drag.increment = increment
        return
      }
      const dx = deltaX - drag.x
      const dy = drag.y - deltaY
      const distance = dx + 10 * dy
      drag.increment = increment

      const { minimum, maximum } = val(sliderBounds)
      let next: number
      if (drag.value === undefined) {
        const surface = element.getBoundingClientRect()
        const ratio = (event.clientX - surface.left) / surface.width
        next =
          ratio <= 0
            ? minimum
            : ratio >= 1
              ? maximum
              : minimum + Math.round((ratio * (maximum - minimum)) / increment) * increment
      } else {
        next = drag.value + Math.round(distance / 8) * increment
      }
      preview.set(
        normalizeNumberInput(
          String(Math.max(minimum, Math.min(maximum, next))),
          numberInputPrecisionStep(val(props.step)),
        ),
      )
    }

    /**
     * 恢复原生编辑，正常释放才发布并提交预览。
     */
    const finishDrag = (element: HTMLInputElement, released: boolean) => {
      if (!drag) return
      const text = val(preview)
      drag = undefined
      element.readOnly = false
      preview.set(undefined)
      if (released && text !== undefined) {
        element.value = text
        skipBlurCommit = true
        publish(element, text)
        commit(element, true)
      } else if (text !== undefined) {
        element.value = val(displayText)
        setValidity(element, element.value, val(props.pattern), val(props.acceptValue))
      }
      if (document.activeElement === element) moveCaretToEnd(element)
    }

    /** 将原生输入上的拖动手势交给数字预览与提交。 */
    const scrub = dragGesture({
      activationDistance: 4,
      canStart(event, target) {
        const element = target as HTMLInputElement
        return val(showSlider) && !event.altKey && !element.disabled && !element.readOnly && !element.validity.badInput
      },
      onStart: startDrag,
      onMove: moveDrag,
      onEnd: ({ element }) => finishDrag(element as HTMLInputElement, true),
      onCancel: element => finishDrag(element as HTMLInputElement, false),
    })

    /**
     * 按方向调值并发布输入。开启背景范围时，调值限于该范围。
     */
    const adjustValue = (element: HTMLInputElement, direction: 1 | -1, event: KeyboardEvent | WheelEvent) => {
      const step = val(props.step)
      skipBlurCommit = false
      const range = val(val(showSlider) ? sliderBounds : bounds)
      const minimum = range.minimum ?? -Infinity
      const maximum = range.maximum ?? Infinity
      const value = element.valueAsNumber
      const base = isFinite(value) ? value : isFinite(minimum) ? minimum : 0
      const next = base + direction * numberInputStep(step, event, Boolean(val(props.mode)))
      element.value = normalizeNumberInput(
        String(Math.max(minimum, Math.min(maximum, next))),
        numberInputPrecisionStep(step),
      )
      publish(element, element.value)
    }

    /**
     * 上下方向键调值，Enter 提交，左右键继续由原生输入处理。
     */
    const handleKey = (event: KeyboardEvent, element: HTMLInputElement) => {
      if (drag) {
        if (!['Tab', 'Alt', 'Shift', 'Control', 'Meta'].includes(event.key)) event.preventDefault()
        return
      }
      if (event.key === 'Enter') {
        event.preventDefault()
        commit(element)
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        adjustValue(element, event.key === 'ArrowUp' ? 1 : -1, event)
      }
    }

    /**
     * 仅接管聚焦控件范围内的纵向调值，保留 Ctrl 滚轮和页面滚动。
     */
    const handleWheel = (event: WheelEvent, surface: HTMLElement) => {
      if (event.deltaY === 0 || !surface.matches(':hover')) return
      const element = val(input)!
      if (element.disabled || element.readOnly || element.ownerDocument.activeElement !== element) return
      if (event.ctrlKey) {
        if (event.target === element) {
          // 浏览器会在事件分发后执行原生 number 步进，暂时让它跳过当前输入。
          element.readOnly = true
          setTimeout(() => {
            element.readOnly = drag !== undefined
          }, 0)
        }
        return
      }
      event.preventDefault()
      if (element.validity.badInput) return
      adjustValue(element, event.deltaY < 0 ? 1 : -1, event)
    }

    return (
      <Piv
        shadowProps={props}
        class={name}
        label={undefined}
        style={{
          get '--number-input-progress'() {
            return progress()
          },
        }}
        htmlProps={{
          'data-uikit-number-input': '',
          get 'data-number-size'() {
            return props.size
          },
          get 'data-number-slider'() {
            return val(showSlider)
          },
          get 'data-number-negative'() {
            return val(props.mode) === 'negative'
          },
          get 'data-number-disabled'() {
            return props.disabled
          },
        }}
        on={{
          wheel: { passive: false, callback: ({ event, element }) => handleWheel(event, element as HTMLElement) },
        }}
      >
        <Piv
          as="input"
          class="NumberInput-editor"
          label={label}
          id={id}
          is={scrub}
          htmlProps={{
            'type': 'number',
            'attr:min': bounds.minimum,
            'attr:max': bounds.maximum,
            get 'step'() {
              return val(props.mode)
                ? 1
                : (val(props.inputStep) ?? Number((numberInputStep(val(props.step)) / 10).toPrecision(12)))
            },
            get 'required'() {
              return props.required
            },
            get 'disabled'() {
              return props.disabled
            },
          }}
          domRef={[
            (element: HTMLInputElement) => {
              input.set(element)
            },
            props.inputRef,
          ]}
          on={{
            focus: ({ element }) => {
              focused.set(true)
              if (val(props.formatValue)) (element as HTMLInputElement).value = val(displayText)
            },
            input: ({ element }) => {
              skipBlurCommit = false
              const editor = element as HTMLInputElement
              publish(editor, editor.value)
            },
            blur: ({ element }) => {
              scrub.controller.cancel()
              if (!skipBlurCommit && val(props.commitOnBlur) !== false) commit(element as HTMLInputElement)
              skipBlurCommit = false
              draft.set(undefined)
              focused.set(false)
            },
            keydown: {
              passive: false,
              callback: ({ event, element }) => handleKey(event, element as HTMLInputElement),
            },
          }}
        />
      </Piv>
    )
  },
)
