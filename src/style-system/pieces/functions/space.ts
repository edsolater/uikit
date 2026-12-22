/**
 * 间距吸附函数。
 *
 * 将期望尺寸吸附到最近的间距档位。
 *
 * 通用间距和外边距可以各自调整吸附曲线。
 */
import { createNearest } from './factories/nearest'

/** 通用间距的吸附曲线，单位为 px。 */
export const snapSpaceCurve  = [2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64] as const

/** 外边距的吸附曲线，单位为 px。 */
export const snapMarginCurve = [2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64] as const

/** 将长度或百分比吸附到最近的通用间距档位。 */
export const toNearestSpace = createNearest({
  name: 'to-nearest-space',
  curve: snapSpaceCurve,
  unit: 'px',
})

/** 将长度或百分比吸附到最近的外边距档位。 */
export const toNearestMargin = createNearest({
  name: 'to-nearest-margin',
  curve: snapMarginCurve,
  unit: 'px',
})
