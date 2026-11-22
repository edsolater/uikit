/**
 * 将公开实例方法绑定到所属实例。取出方法作为回调时，this 仍指向原实例。
 */
export function bindThis<This extends object, Args extends unknown[], Result>(
  _method: (this: This, ...args: Args) => Result,
  context: ClassMethodDecoratorContext<This, (this: This, ...args: Args) => Result>,
) {
  context.addInitializer(function () {
    Object.assign(this, { [context.name]: context.access.get(this).bind(this) })
  })
}
