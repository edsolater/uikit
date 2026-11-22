/** 连接 State 之间的结果读取和失效通知，仅供 Foundation 内部使用。 */
/** 供其他 State 接续本次工作并等待完成。 */
export const getCompletionReader = Symbol('getCompletionReader')

/** 供依赖方订阅失效并登记自己的待办。 */
export const onInputInvalidated = Symbol('onInputInvalidated')
