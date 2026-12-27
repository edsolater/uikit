/**
 * 实例样式材料的局部编译与释放。
 *
 * 通过既有编译器发布材料依赖，并缓存当前实例的输出。
 *
 * 材料清空或实例卸载时撤销其局部样式。
 */
import { createJSSContent, isJSSContent, type JSSValue } from '../content'
import { resolveTokenAddress } from './declare'
import { prepareStyleApplication } from '../css-root'
import type { Rules } from '../rule'
import type { Token } from './core'
import { cssTokenName } from './css'
import { collectTokenStyles, type TokenStyleValue } from './scope'

/**
 * 将当前实例材料交给样式编译器，并在材料退出时释放其样式。
 * @returns 可解析材料并释放样式的作用域
 * @example
 * const scope = createStyleValueScope() // 同一实例共用它解析材料
 */
export function createStyleValueScope() {
  /** 已编译的目标与材料身份。 */
  let compiledMaterials = new Map<Token, JSSValue>()
  /** 已编译材料对应的实例覆盖。 */
  let compiledValues: Record<string, TokenStyleValue> = {}
  /** 撤销本实例当前材料的编译副作用，例如停止其尺寸观察。 */
  let release: (() => void) | undefined
  /** 局部样式宿主，仅有 CSS 时创建。 */
  let styleElement: HTMLStyleElement | undefined

  return {
    /**
     * 只在材料身份或目标改变时重新编译，标量直接交给实例样式。
     * @param values - 各目标 Token 对应的新值
     * @returns 当前实例的样式字段
     * @example
     * scope.resolve(values) // 直接返回标量，按需编译材料
     */
    resolve(values: Map<Token, TokenStyleValue | JSSValue>): Record<string, TokenStyleValue> {
      /** 当前需要编译的目标和材料。 */
      const materials = new Map([...values].filter((entry): entry is [Token, JSSValue] => isJSSContent(entry[1])))
      if (
        materials.size !== compiledMaterials.size ||
        [...materials].some(([target, material]) => compiledMaterials.get(target) !== material)
      ) {
        /** 本次编译取得的实例覆盖。 */
        const resolvedValues: Record<string, TokenStyleValue> = {}
        const fields = new Map<unknown, string>()
        /** 在目标地址消费材料，让编译器发布其依赖。 */
        const materialRules: Rules = [...materials].map(
        // 按目标地址创建用于解析输入的声明
        ([target, source]) => {
          const field = cssTokenName(target)
          const material = createJSSContent(
            // 记录编译后的变量值，不额外输出声明
            resolve => {
              resolvedValues[field] = resolve(source)
              return undefined
            },
            [source],
          )
          fields.set(material, field)
          return [resolveTokenAddress(target.address), undefined, material]
        })
        /** 当前材料生成的局部样式。 */
        const { css, commit } = prepareStyleApplication(materialRules, { names: fields, values: resolvedValues })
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
        release = commit(release)
      }
      return Object.fromEntries(
        [...values].map(
        // 按变量名配对原值或已编译的结果
        ([target, value]) => [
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
      release?.()
      release = undefined
    },
  }
}

/** 实例样式绑定持有的材料作用域。 */
export type StyleValueScope = ReturnType<typeof createStyleValueScope>

/**
 * 为一个实例创建样式读取函数，首次使用样式材料时才创建局部作用域。
 * @param interpret - 同步解释本次实例配置
 * @param onDispose - 由宿主登记实例退出时的清理动作
 * @returns 每次调用只收集当前配置产生的覆盖
 * @example
 * const read = createTokenStyleReader(() => gap.set('4px'), onCleanup)
 * read() // 返回当前实例的间距覆盖
 */
export function createTokenStyleReader(interpret: () => void, onDispose: (clear: () => void) => void) {
  let scope: StyleValueScope | undefined
  /**
   * 首次出现材料时登记清理，之后沿用该实例的编译结果。
   * @returns 当前实例独享的材料作用域
   */
  function materialScope() {
    if (!scope) {
      scope = createStyleValueScope()
      onDispose(scope.clear)
    }
    return scope
  }
  return () => collectTokenStyles(interpret, materialScope, scope)
}
