/** State 实例之间的来源通知与读取。内部方法的键仅在 Foundation 内部使用。 */
/** 内部方法的键，取得跟随本次执行范围直到完成的读取函数。 */
export const getCompletionReader = Symbol('getCompletionReader')

/** 内部方法的键，供依赖方订阅这个 State 的输入失效。 */
export const onInputInvalidated = Symbol('onInputInvalidated')
