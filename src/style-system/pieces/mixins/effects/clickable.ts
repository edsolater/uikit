/** 点击交互 Mixin。 */
import { atom } from '../../../atom'
import { token, type TokenAddress, type TokenStateInput } from '../../../token'
import type { Declarations } from '../../../rule'
import type { JSSValuable } from '../../../content'
import {
  $cursor,
  $userSelect,
  $opacity,
  $transform,
  $transition,
  $backgroundColor,
  $color,
  $borderColor,
  $boxShadow,
} from '@/style-system/key-registry'
import { boundary } from '../base/boundary'
import { translateY } from '../../functions/transform'
import { multiply } from '../../functions/calc'
import { motionDuration, motionEasing } from '../../tokens/motion'
import { transitionValue } from '../../token-factory/transition'
import { focusOutline, focusOffset } from '../../tokens/focus'
import { isActive, isDisabled } from '../../conditions/interaction'

/** 默认只设置光标，其他反馈由宿主按需选用。 */
export interface ClickableOptions {
  /**
   * 指定宿主时，由该宿主通过 Token 发布默认光标和已启用的按压位移、焦点轮廓。
   * 省略时，默认光标和按压位移用 Atom 在使用处展开，焦点轮廓的 Token 在使用处发布。
   */
  address?: TokenAddress
  /** 自定义光标时，禁用等状态也由传入值决定。 */
  cursor?: JSSValuable
  /** 用整体淡化表达操作状态。省略时保留宿主的不透明度。 */
  opacity?: JSSValuable
  /** 文字选择方式。传入 'none' 禁止选中文字，省略时沿用宿主设置。 */
  userSelect?: JSSValuable
  /** 提供颜色时显示焦点轮廓，已有焦点样式时省略。 */
  focusColor?: JSSValuable
  /** 按下时下移一像素，需要使用 transform。 */
  press?: boolean
  /** 为颜色、阴影、透明度和变换启用快速过渡。 */
  transition?: boolean
}

const quickDuration = multiply(motionDuration, 2 / 3)

/**
 * 本地反馈直接随元素变化。指定地址时改由该处发布状态，使用处只引用结果。
 * @param initial - 常态值
 * @param options - 状态值及显式发布时的名称与地址
 * @returns 局部条件值或指定宿主上的变量
 * @example
 * interactionValue('pointer', { name: 'clickable-cursor', address: '.Action', state: { disabled: 'not-allowed' } }) // 由操作宿主决定光标
 */
function interactionValue(initial: string, options: { name: string; address?: TokenAddress; state: TokenStateInput }) {
  return options.address === undefined ? atom(initial, options.state) : token(initial, options)
}

/**
 * 按焦点颜色建立独立轮廓，偏移默认使用共享材料。
 * @param color - 焦点轮廓颜色
 * @param address - 接收焦点的宿主
 * @returns 轮廓及其偏移声明
 * @example
 * focusFeedback('currentColor') // 当前元素自己响应键盘焦点
 */
function focusFeedback(color: JSSValuable, address?: TokenAddress): Declarations {
  const outline = focusOutline(color, address)
  const offset = address === undefined ? focusOffset : token(focusOffset.default, {
    name: focusOffset.name,
    state: focusOffset.state,
    address,
  })
  return boundary({ outline: { value: outline, offset } })
}

/**
 * 用光标、淡化、文字选择、按压位移、焦点轮廓和过渡表现可点击感。点击和键盘激活由交互插件负责。
 * 自定义的 cursor、opacity 和 userSelect 直接用在当前元素上，address 只指定内建反馈的状态来源。
 *
 * 默认排第 9 位。在静态外观之后写，说明指向、按下或聚焦时的反馈。
 * @param options - 默认只设置普通和禁用光标，其余反馈按需开启
 * @returns 可点击观感的样式声明
 * @example
 * rules('.Link', clickable()) // 默认显示手形光标，禁用时显示禁止光标
 * rules('.Command', clickable({ opacity: atom(1, { disabled: 0.4 }), userSelect: 'none' })) // 禁止选中文字，禁用时整体淡化
 * rules('.Action', clickable({ press: true, focusColor: 'currentColor' })) // 按下时下移 1px，焦点提示使用前景色
 */
export function clickable(options: ClickableOptions = {}): Declarations {
  const { address, focusColor } = options
  const cursor = options.cursor ?? interactionValue('pointer', {
    name: 'clickable-cursor',
    address,
    state: { disabled: 'not-allowed' },
  })
  const transform = options.press ? interactionValue('none', {
    name: 'clickable-transform',
    address,
    state: [
      [isActive, translateY('1px')],
      [isDisabled, 'none'],
    ],
  }) : undefined

  return [
    [$cursor, cursor],
    [$opacity, options.opacity],
    [$userSelect, options.userSelect],
    focusColor === undefined ? undefined : focusFeedback(focusColor, address),
    [$transform, transform],
    options.transition ? [
      $transition,
      transitionValue(
        [$backgroundColor, quickDuration, motionEasing],
        [$borderColor, quickDuration, motionEasing],
        [$boxShadow, quickDuration, motionEasing],
        [$color, quickDuration, motionEasing],
        [$opacity, quickDuration, motionEasing],
        [$transform, quickDuration, motionEasing],
      ),
    ] : undefined,
  ]
}
