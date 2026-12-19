/**
 * CSS 自定义属性的按需注册。
 *
 * 发布类型、继承和独立初值，并按实际消费者维护共享归属。
 *
 * 让注册与普通 AST 资源共用撤销机制。
 */
import { isBoolean, isString, assert, getOrInsert } from '@edsolater/fnkit'
import { propertyName } from '../key'
import type { JSSCompileContext } from '../content'
import type { ASTController, JSSStyleNode } from '../compiler/contracts'
import type { TokenInput, TokenOptions } from './core'
import type { CSSCustomProperty } from './css'

/**
 * 同一对象的激活期消费者；资源被同名对象替换后，
 * 旧对象的重复引用不重新覆盖注册。
 */
const registrationSessions = new WeakMap<object, Registrations>()
type Registrations = Map<CSSCustomProperty, Map<JSSStyleNode, Set<unknown>>>

/**
 * 按 registration 登记 CSS @property；对象首次消费时替换同址资源。
 * 全部消费者撤销后可再次激活。
 * @param variable - 需要注册的自定义属性
 * @param context - 当前使用位置
 * @param controller - 管理注册节点
 * @example
 * activateCSSRegistration(variable, context, controller) // 为声明附加属性注册
 */
export function activateCSSRegistration(
  variable: CSSCustomProperty,
  context: JSSCompileContext,
  controller: ASTController,
): void {
  const registration = variable.registration
  if (!registration) return
  const address = `variable-registration:${propertyName(variable.key)}`
  const active = trackRegistration(variable, context, controller)
  if (active) {
    for (const node of controller.search({
      resourceAddress: address,
      productTag: variable,
    }))
      controller.depend(node, { owner: context.node })
    return
  }
  for (const node of controller.search({ resourceAddress: address }))
    controller.remove(node)
  const registrationPath = {
    targetConditionPath: [
      {
        get header() {
          return `@property ${propertyName(variable.key)}`
        },
      },
    ],
    stateConditionPath: [],
  }
  const provenance = {
    owner: context.node,
    resourceAddress: address,
    productTag: variable,
    /**
     * 给注册节点设置资源地址。
     * @param node - 当前注册声明节点
     */
    initialize(node: JSSStyleNode) {
      Object.defineProperty(node, 'resourceAddress', {
        configurable: true,
        enumerable: true,
        get: () => `variable-registration:${propertyName(variable.key)}`,
      })
    },
  }
  for (const declaration of cssRegistrationDeclarations(registration))
    controller.insert(
      { before: context.node, conditionPath: registrationPath },
      declaration,
      provenance,
    )
}

/**
 * 生成 @property 的字段内容；省略 initialValue 时不提供 initial-value。
 * 生命周期由消费方处理。
 * @param registration - 属性语法、继承方式和可选初始值
 * @returns 用于注册属性的键值对
 * @example
 * cssRegistrationDeclarations({ syntax: '*', inherits: false }) // 只生成 syntax 和 inherits
 */
export function cssRegistrationDeclarations(
  registration: NonNullable<TokenOptions['registration']>,
): [key: string, content: TokenInput][] {
  assert(
    isString(registration.syntax),
    'Token registration.syntax 必须是字符串。',
  )
  assert(
    isBoolean(registration.inherits),
    'Token registration.inherits 必须是 boolean。',
  )
  const declarations: [key: string, content: TokenInput][] = [
    ['syntax', JSON.stringify(registration.syntax)],
    ['inherits', String(registration.inherits)],
  ]
  if (registration.initialValue !== undefined)
    declarations.push(['initial-value', registration.initialValue])
  return declarations
}

/**
 * 记住消费注册的输入，在声明退出或不再引用注册时释放资源。
 * @param variable - 要注册的自定义属性
 * @param context - 当前输入与消费位置
 * @param controller - 管理注册产物的控制器
 * @returns 首次消费时为假，后续消费复用现有注册
 * @example
 * trackRegistration(variable, context, controller) // 首次登记返回 false
 */
function trackRegistration(variable: CSSCustomProperty, context: JSSCompileContext, controller: ASTController) {
  const registrations = getOrInsert(registrationSessions, context.session, (): Registrations => new Map())
  const active = registrations.has(variable)
  const consumers = getOrInsert(
    registrations,
    variable,
    () => new Map<JSSStyleNode, Set<unknown>>(),
  )
  const existing = consumers.get(context.node)
  if (existing) {
    existing.add(context.input)
    return active
  }
  const inputs = new Set<unknown>([context.input])
  consumers.set(context.node, inputs)
  let consuming = true
  /** 解除当前消费者与注册声明的关联。 */
  const release = () => {
    if (!consuming) return
    consuming = false
    consumers.delete(context.node)
    if (!consumers.size) registrations.delete(variable)
    for (const node of controller.search({ productTag: variable }))
      controller.release(node, { owner: context.node })
  }
  controller.onRemove(context.node, release)
  // 队列稳定后检查仍在消费的输入
  controller.addSettlementCheck(() => {
    if (!consuming) return false
    for (const input of inputs)
      if (!controller.usesContent(context.node, input)) inputs.delete(input)
    if (inputs.size) return false
    release()
    return true
  })
  return active
}
