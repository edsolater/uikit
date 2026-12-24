/** 样式编译的节点、查询与内容访问协议；运行会话由编译实现持有。 */
import type { AtomBranch } from './style-nodes-to-content-nodes/atom'
import type { ContentView } from '../content'
import type { ConditionPath, CSSConditionPath } from '../condition'
import type { JSSKey } from '../key'
import type { JSSCompileContext } from '../content'

/** 一处内容的通知进度与当前输出；编译与输出共同读取，不复制最终结果。 */
export interface ContentCompilationRecord {
  content: unknown
  notified: boolean
  /** 当前位置、当前访问阶段的依赖；分析与输出共用这份事实。 */
  dependencies?: unknown[]
  /** 仅当前同步通知期间允许操作此记录，阻止旧上下文写入后来的记录。 */
  notifyingContext?: JSSCompileContext
}

/** 查询字段取交集；未指定的字段不限制结果。 */
export interface ASTQuery {
  key?: JSSKey
  conditionPath?: ConditionPath
  productTag?: object
  resourceAddress?: string
}
/** 锚点与方向是互斥选择。 */
export type ASTPosition =
  | { before: JSSStyleNode; after?: never }
  | { after: JSSStyleNode; before?: never }

/** 查询和改写本次编译的样式节点。 */
export interface ASTController {
  /**
   * 改写本次对象通知的共享替代结果，不直接改写声明。
   * 显式 undefined 抑制该对象输出。
   * @param context - 本次编译上下文
   * @param content - 替代原内容的结果
   */
  setContent(context: JSSCompileContext, content: unknown): void
  /**
   * 读取当前声明中内容的已编译替代结果；未访问内容保持原输入。
   * @param node - 声明所在的节点
   * @param input - 待查询的原始输入
   * @returns 已编译的内容，未访问时保留原值
   */
  getCompiledContent(node: JSSStyleNode, input: unknown): unknown
  /**
   * 为同一位置的自动输出复用已编译内容，避免再次执行配方。
   * @param node - 声明所在的节点
   * @param input - 原始输入
   * @returns 自动输出时可复用的内容视图
   */
  getCompiledContentView(node: JSSStyleNode, input: unknown): ContentView
  /**
   * 读取位置记录中的替代与实际依赖，不再触发业务 getter。
   * @param node - 声明所在的节点
   * @param input - 原始输入
   * @returns 已记录的替代结果和依赖，未记录时为 undefined
   */
  getContentCompilation(
    node: JSSStyleNode,
    input: unknown,
  ): ContentCompilationRecord | undefined
  /**
   * 检查本次编译是否用过这项内容。只留下旧的替代记录不算。
   * @param node - 声明所在的节点
   * @param input - 要查找的内容
   * @returns 本次实际访问过时为真
   */
  usesContent(node: JSSStyleNode, input: unknown): boolean
  /**
   * 当前输出队列的有序查询，没有副作用；Key 按属性名、条件路径按输出地址匹配。
   * @param query - 筛选节点的条件
   * @returns 按输出顺序排列的匹配节点
   */
  search(query: ASTQuery): JSSStyleNode[]
  /**
   * 按同一查询语义判断是否存在节点。
   * @param query - 筛选节点的条件
   * @returns 存在匹配节点时为真
   */
  has(query: ASTQuery): boolean
  /**
   * 在指定地址选有效声明；根地址别名仍遵循原生 CSS 特异度。
   * @param query - 要查找的声明地址
   * @param accept - 筛选候选声明
   * @returns 该地址生效的声明，未命中时为 undefined
   */
  findDeclaration(
    query: ASTQuery & { key: JSSKey; conditionPath: ConditionPath },
    accept: (node: JSSStyleNode) => boolean,
  ): JSSStyleNode | undefined
  /**
   * 读取输出队列快照，常规查询用 search。
   * @returns 当前队列中的节点
   */
  nodes(): JSSStyleNode[]
  /**
   * 订阅本次输出节点的加入、输入改写和退出；登记时按当前顺序交付已有节点。
   * @param observe - 接收已有节点和后续变化
   */
  observeNodes(observe: (node: JSSStyleNode, present: boolean) => void): void
  /**
   * 比较现存输出节点的书写顺序，不重新搜索队列。
   * @param left - 待比较的节点
   * @param right - 参照节点
   * @returns 左侧节点靠前时为负数，靠后时为正数，同一节点为 0
   */
  compareOrder(left: JSSStyleNode, right: JSSStyleNode): number
  /**
   * 插入声明并记录来源。
   * @param position - 锚点、插入方向和条件路径
   * @param declaration - 属性名和内容
   * @param provenance - 所属节点和产物标识
   * @returns 插入的节点
   */
  insert(
    position: { conditionPath: ConditionPath } & ASTPosition,
    declaration: [key: JSSKey | undefined, content: unknown],
    provenance: {
      owner: JSSStyleNode
      identity?: string
      productTag?: object
      resourceAddress?: string
      /**
       * 发布前补齐领域归属；观察者只接收已经初始化的节点。
       * @param node - 即将发布的节点
       */
      initialize?: (node: JSSStyleNode) => void
    },
  ): JSSStyleNode
  /**
   * 移到紧邻锚点的位置，不改变地址或来源。
   * @param node - 要移动的节点
   * @param position - 目标锚点和方向
   */
  move(node: JSSStyleNode, position: ASTPosition): void
  /**
   * 默认撤销及级联清理；from: output 仅退出输出，保留来源且不触发撤销清理。
   * @param node - 要移除的节点
   * @param options - 指定仅退出输出还是一并撤销
   */
  remove(node: JSSStyleNode, options?: { from: 'output' }): void
  /**
   * 显式来源节点依赖此产物；全部依赖者撤销后，非源产物才随之撤销。
   * @param node - 被依赖的产物
   * @param options - 指定依赖来源
   */
  depend(node: JSSStyleNode, options: { owner: JSSStyleNode }): void
  /**
   * 解除指定来源的一条依赖；共享产物保留到最后一个来源退出。
   * @param node - 要解除依赖的产物
   * @param options - 指定退出的来源
   */
  release(node: JSSStyleNode, options: { owner: JSSStyleNode }): void
  /**
   * 注册节点撤销时执行的清理；只退出输出不触发。
   * @param node - 要监听的节点
   * @param cleanup - 撤销时执行的动作
   */
  onRemove(node: JSSStyleNode, cleanup: () => void): void
  /**
   * 暂缓当前节点的编译，下一轮继续处理，不重跑已执行的 onCompile；不撤回已经执行的内容和队列操作。
   * 无进展时报告此原因。
   * @param node - 要重试的节点
   * @param message - 说明等待原因
   */
  defer(node: JSSStyleNode, message: string): void
  /**
   * 登记队列稳定后要做的检查。回调改动队列时返回 true，让编译器再跑一轮。
   * @param check - 核对队列，发生修改时返回 true
   */
  addSettlementCheck(check: () => boolean): void
}

/** 队列中一项可改写的样式内容；地址保留目标与状态，位置决定输出顺序。 */
export interface JSSStyleNode {
  /** 本分支已经选定的值与排除的状态。 */
  atomBranch?: AtomBranch
  /** 同一声明拆出的方向和状态分支沿用原声明身份。 */
  declarationGroup?: object
  /** 同址聚合结果不是新的业务声明来源。 */
  aggregate?: boolean
  /** 编译会话中的稳定位置身份。 */
  identity?: string
  /** 内容身份未变但编译前提改变时递增，使旧结果失效。 */
  compileRevision: number
  /** 当前尝试无法继续的原因；下次尝试前清除。 */
  deferredReason?: Error
  conditionPath: ConditionPath
  key: JSSKey | undefined
  content: unknown
  /** 按需产生的资源用此身份替换同址旧资源；源规则不带此字段。 */
  resourceAddress?: string
  /** 生成产物的可选查询标识；不参与节点来源与资源替换。 */
  productTag?: object
}

/** 一项已完成编译的声明；保留内容对象和子内容的编译结果供输出阶段读取。 */
export interface JSSContentNode {
  conditionPath: CSSConditionPath
  key: JSSKey | undefined
  content: unknown
  compiledContents: WeakMap<object, ContentCompilationRecord>
}
