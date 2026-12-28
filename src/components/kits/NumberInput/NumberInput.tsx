/**
 * NumberInput 是可键入和拖动调值的原生数字框。
 *
 * 管理焦点、未发布的拖动预览及输入与提交事件。
 *
 * 让调用方直接持有业务值，浏览器持有原生编辑串和表单有效性。
 */
import { check, createEffect, createState, source, src, val, withDefault, type Val } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { isFinite } from '@edsolater/fnkit'
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import { configPlugin } from '../../plugins/tools/configPlugin'
import { dragGesture, type DragGestureSample } from '../../plugins/kits/dragGesture/dragGesture'
import { typeable } from '../../plugins/kits/typeable/typeable'
import { createFieldId } from '../Field/id'
import {
  componentName,
  type NumberInputProps,
} from './NumberInput.prop'
import {
  acceptsNumberText,
  srcCalculateSliderProgress,
  formatAdjustedNumber,
  normalizeNumberInput,
  numberInputPrecisionStep,
  numberInputStep,
  srcCreateNumberInputBounds,
  srcCreateNumberInputSliderBounds,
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

/** 外部值没变或写回了刚通知的值时，保留输入原文。换成其他值时才替换草稿。 */
const srcResolveNumberEditor = src(
// 判断外部值是否已替换编辑草稿
(value: string, draft: NumberDraft | undefined) => {
  const replaced = draft !== undefined && value !== draft.source && value !== draft.published
  return { text: draft && !replaced ? draft.raw : value, replaced }
})

/**
 * 按实际原文重新验证，自定义规则与浏览器原生规则共同生效。
 * @param element - 接收校验结果的输入框
 * @param text - 编辑原文
 * @param pattern - 格式限制
 * @param accept - 自定义校验条件
 */
const setValidity = (
  element: HTMLInputElement,
  text: string,
  pattern: RegExp | undefined,
  accept: Val<NumberInputProps['acceptValue']>,
) => {
  element.setCustomValidity(acceptsNumberText(text, pattern, accept) ? '' : '请输入符合要求的数值')
}

/**
 * 让完成拖动的输入从末尾继续键入。
 * @param element - 要恢复编辑的输入框
 */
const moveCaretToEnd = (element: HTMLInputElement) => {
  const text = element.value
  element.value = ''
  element.value = text
}

/**
 * 编辑数字串，可在同一控件中查看范围和拖动调值。
 */
export const NumberInput = kit<NumberInputProps>(
  {
    name: componentName,
    componentDescription: '编辑与调整数字',
  },
  // 让文本编辑、拖动和按键共用数值校验
  (props, { name, addController }) => {
    /** 原生输入框的标识，缺省时沿用所属 Field 的身份。 */
    const id = createFieldId(props)
    /** Piv 的名称声明保留在真实输入上。 */
    const label = props.label
    /** 输入能力持有原生节点与焦点，数字草稿和提交策略仍由本组件决定。 */
    const { plugin: typeable_, controller: { element: input, focused, focus, blur } } = configPlugin(typeable, {
      onFocus: ({ element }) => {
        if (val(props.formatValue)) element.value = val(displayText)
      },
      // 编辑后重新允许失焦提交，并通知调用方
      onInput: (text, { element }) => {
        skipBlurCommit = false
        publish(element, text)
      },
      // 失焦时结束拖动，按需提交当前文本
      onBlur: ({ element }) => {
        cancelScrub()
        if (!skipBlurCommit && val(props.commitOnBlur) !== false) commit(element)
        skipBlurCommit = false
        draft.set(undefined)
      },
      onKeyDown: ({ event, element }) => handleKey(event, element),
    })
    addController({ focus, blur })
    /** 实际编辑过的原文；调用方未回写时也独立保留到失焦。 */
    const draft = createState<NumberDraft>()
    /** 拖动终值发布前的数字串，空闲与未越过阈值均为 undefined。 */
    const preview = createState<string>()
    /** 当前仍持有指针捕获的拖动段。 */
    let drag: NumberDrag | undefined
    /** 松手时已经提交，失焦时不用再提交，除非又编辑过。 */
    let skipBlurCommit = false

    /** 手动输入时使用的实际验证范围。 */
    const bounds = srcCreateNumberInputBounds(props.mode, props.min, props.max)
    /** 背景展示和调值共同使用的范围。 */
    const sliderBounds = srcCreateNumberInputSliderBounds(props.mode, bounds, props.sliderMin, props.sliderMax)
    /** 背景方向与模式标记共用同一个负数模式判断来源。 */
    const isNegative = check(props.mode, 'negative')

    const editor = srcResolveNumberEditor(props.value, draft)
    /** 拖动期间以预览覆盖编辑内容。 */
    const displayText = withDefault(preview, editor.text)

    /**
     * 持续读取滑块开关，省略或返回 undefined 时沿用默认开启。
     */
    const showSlider = withDefault(props.showSlider, true)
    const decimalInputStep = withDefault(props.inputStep, () =>
      Number((numberInputStep(val(props.step)) / 10).toPrecision(12)),
    )

    const sliderProgress = srcCalculateSliderProgress(sliderBounds, isNegative, displayText)

    /**
     * 根据交互发生时的校验规则检查输入原文。
     * @param element - 接收校验结果的输入框
     * @param text - 当前输入原文
     */
    const validateInput = (element: HTMLInputElement, text: string) => {
      setValidity(element, text, val(props.pattern), val(props.acceptValue))
    }

    // Effect 读取各来源，真实节点挂载后由动作同步文本和校验。
    createEffect(
      [input, displayText, editor, focused, props.formatValue, props.pattern, props.acceptValue],
      ([element, text, currentEditor, hasFocus, format, pattern, accept]) => {
        if (!element) return
        if (currentEditor.replaced) draft.set(undefined)
        const visible = hasFocus ? text : (format?.(text) ?? text)
        if (element.value !== visible) element.value = visible
        setValidity(element, hasFocus ? element.value : text, pattern, accept)
      },
    )

    /**
     * 暂存输入框里的原文，等外部传回新值再核对。
     * @param raw - 用户实际输入的文本
     * @param published - 这次通知外部的数字串
     */
    const rememberDraft = (raw: string, published: string) => {
      draft.set({ raw, source: val(props.value), published })
    }

    /**
     * 发布新的编辑数字串，附上真实输入的当前有效性。
     * @param element - 提供有效状态的输入框
     * @param text - 要通知外部的数字串
     */
    const publish = (element: HTMLInputElement, text: string) => {
      rememberDraft(element.value, text)
      validateInput(element, element.value)
      val(props.onInput).call(props, text, element.validity.valid)
    }

    /**
     * 校验并提交当前文本。已发布的拖动终值无需再次通知 onInput。
     * @param element - 当前输入框
     * @param alreadyPublished - 拖动终值是否已通知过
     * @example
     * commit(element) // 校验通过才提交当前文本
     */
    const commit = (element: HTMLInputElement, alreadyPublished = false) => {
      const original = element.value
      validateInput(element, original)
      if (!element.reportValidity()) return
      // 整数模式或自定义校验保留原文。其他输入按步长整理小数位，数值不变才替换原文。
      const normalized =
        val(props.mode) || val(props.pattern) || val(props.acceptValue)
          ? original
          : normalizeNumberInput(original, numberInputPrecisionStep(val(props.step)))
      const text = Number(normalized) === element.valueAsNumber ? normalized : original
      if (text !== original) {
        element.value = text
        rememberDraft(text, text)
      }
      if (!alreadyPublished && (text !== original || text !== val(props.value))) val(props.onInput).call(props, text, true)
      val(props.onCommit)?.(text)
    }

    /**
     * 开始拖动时锁定输入框，记下起始值和步长。短按仍由输入框处理。
     * @param arg1 - 手势起点和输入框
     * @example
     * startDrag(sample) // 聚焦输入框并切到只读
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
     * @param arg1 - 输入框、指针事件和横纵位移
     * @example
     * moveDrag(sample) // 移动指针时更新预览
     */
    const moveDrag = ({ element, event, deltaX, deltaY }: DragGestureSample) => {
      if (!drag) return
      const previous = val(preview)
      const step = val(props.step)
      const increment = numberInputStep(step, event, Boolean(val(props.mode)))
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
      const text = formatAdjustedNumber(next, minimum, maximum, step)
      if (text === previous) return
      preview.set(text)
      val(props.onDragPreview)?.(text)
    }

    /**
     * 恢复原生编辑，正常释放才发布并提交预览。
     * @param element - 恢复编辑的输入框
     * @param released - 是否正常松开
     * @example
     * finishDrag(element, false) // 取消拖动，不提交预览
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
        validateInput(element, element.value)
        val(props.onDragPreview)?.(undefined)
      }
      if (document.activeElement === element) moveCaretToEnd(element)
    }

    /** 将原生输入上的拖动手势交给数字预览与提交。 */
    const { plugin: dragGesture_, controller: { cancel: cancelScrub } } = configPlugin(dragGesture, {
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
     * @param element - 当前输入框
     * @param direction - 增减方向
     * @param event - 提供修饰键状态
     * @example
     * adjustValue(element, direction, event) // 按当前步长增减数值
     */
    const adjustValue = (element: HTMLInputElement, direction: 1 | -1, event?: KeyboardEvent | WheelEvent) => {
      const step = val(props.step)
      skipBlurCommit = false
      const range = val(showSlider) ? val(sliderBounds) : val(bounds)
      const minimum = range.minimum ?? -Infinity
      const maximum = range.maximum ?? Infinity
      const value = element.valueAsNumber
      const base = isFinite(value) ? value : isFinite(minimum) ? minimum : 0
      const next = base + direction * numberInputStep(step, event, Boolean(val(props.mode)))
      element.value = formatAdjustedNumber(next, minimum, maximum, step)
      publish(element, element.value)
    }

    /**
     * 输入框可编辑时，按方向键的步长规则调整当前值。
     * @param direction - 1 表示增加，-1 表示减少
     */
    function step(direction: 1 | -1) {
      const element = val(input)
      if (element && !element.disabled && !element.readOnly) adjustValue(element, direction)
    }

    addController({
      stepUp: () => step(1),
      stepDown: () => step(-1),
      // 只提交已挂载且可编辑的输入框中的草稿。
      commit() {
        const element = val(input)
        if (element && !element.disabled && !element.readOnly) commit(element)
      },
    })

    /**
     * 上下方向键调值，Enter 提交，左右键继续由原生输入处理。
     * @param event - 按键和修饰键状态
     * @param element - 当前输入框
     * @example
     * handleKey(event, input) // 按 Enter 时提交输入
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
     * 输入框聚焦且鼠标停在控件上时，用纵向滚轮调值并阻止页面滚动。按住 Ctrl 时保留浏览器行为。
     * @param event - 滚轮方向和修饰键
     * @param surface - 接收滚轮操作的区域
     * @example
     * handleWheel(event, surface) // 仅在聚焦时接管纵向调整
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
        style={declareTokenStyles({
          'number-input-size': props.size,
          // 关闭时清空进度，阻止上游样式重新提供旧值。
          'number-input-progress': source(showSlider, enabled => enabled ? sliderProgress : undefined),
          numberSlider: val(showSlider) ? 1 : 0,
          negative: val(isNegative) ? 1 : 0,
          disabled: val(props.disabled) ? 1 : 0,
        })}
        htmlProps={{
          'data-uikit-number-input': '',
          'data-number-size': props.size,
          'data-number-slider': showSlider,
          'data-number-negative': isNegative,
          'data-number-disabled': props.disabled,
        }}
        on={{
          wheel: { passive: false, callback: ({ event, element }) => handleWheel(event, element) },
        }}
      >
        <Piv
          as="input"
          class="NumberInput-editor"
          label={label}
          id={id}
          use={[typeable_, dragGesture_]}
          htmlProps={{
            'type': 'number',
            'attr:min': bounds.minimum,
            'attr:max': bounds.maximum,
            'step': val(props.mode) ? 1 : decimalInputStep,
            'required': props.required,
            'disabled': props.disabled,
          }}
          // 空回调留在列表内，避免显式 undefined 截断输入插件的 domRef。
          domRef={[props.inputRef]}
        />
      </Piv>
    )
  },
)
