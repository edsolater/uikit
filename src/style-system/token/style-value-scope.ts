/**
 * 实例样式材料的局部编译与释放。
 *
 * 通过既有编译器发布材料依赖，并缓存当前实例的输出。
 *
 * 材料清空或实例卸载时撤销其局部样式。
 */
import { createJSSContent, isJSSContent, type JSSContent } from '../content'
import { resolveConditionPath } from '../condition'
import { compileRules } from '../css-root'
import type { Rules } from '../rule'
import type { Token } from './core'
import { cssTokenName } from './css'
import type { TokenStyleValue } from './scope'

/**
 * 将当前实例材料交给样式编译器，并在材料退出时释放其样式。
 */
export function createStyleValueScope() {
  /** 已编译的目标与材料身份。 */
  let compiledMaterials = new Map<Token, JSSContent>()
  /** 已编译材料对应的实例覆盖。 */
  let compiledValues: Record<string, TokenStyleValue> = {}
  /** 局部样式宿主，仅有 CSS 时创建。 */
  let styleElement: HTMLStyleElement | undefined

  return {
    /**
     * 只在材料身份或目标改变时重新编译，标量直接交给实例样式。
     */
    resolve(values: Map<Token, TokenStyleValue | JSSContent>): Record<string, TokenStyleValue> {
      /** 当前需要编译的目标和材料。 */
      const materials = new Map([...values].filter((entry): entry is [Token, JSSContent] => isJSSContent(entry[1])))
      if (
        materials.size !== compiledMaterials.size ||
        [...materials].some(([target, material]) => compiledMaterials.get(target) !== material)
      ) {
        /** 本次编译取得的实例覆盖。 */
        const resolvedValues: Record<string, TokenStyleValue> = {}
        /** 在目标地址消费材料，让编译器发布其依赖。 */
        const materialRules: Rules = [...materials].map(([target, source]) => [
          resolveConditionPath(target.address),
          undefined,
          createJSSContent(
            resolve => {
              resolvedValues[cssTokenName(target)] = resolve(source)
              return undefined
            },
            [source],
          ),
        ])
        /** 当前材料生成的局部样式。 */
        const css = materials.size ? compileRules(materialRules) : ''
        if (css) {
          if (!styleElement) {
            styleElement = document.createElement('style')
            // 运行时只补材料默认值和状态；低优先级层让应用声明的当前主题继续生效。
            document.head.prepend(styleElement)
          }
          styleElement.textContent = `@layer uikit-runtime-materials {\n${css}\n}`
        } else {
          styleElement?.remove()
          styleElement = undefined
        }
        compiledMaterials = materials
        compiledValues = resolvedValues
      }
      return Object.fromEntries(
        [...values].map(([target, value]) => [
          cssTokenName(target),
          isJSSContent(value) ? compiledValues[cssTokenName(target)] : value,
        ]),
      )
    },
    /**
     * 撤销本实例的材料声明，后续仍可重新发布。
     */
    clear() {
      styleElement?.remove()
      styleElement = undefined
      compiledMaterials.clear()
      compiledValues = {}
    },
  }
}

/** 实例样式绑定持有的材料作用域。 */
export type StyleValueScope = ReturnType<typeof createStyleValueScope>
