# createKitProps 的浅加工边界

**目标设计和分步示例。** [createKitProps](../prepareComponentProps.ts) 已使用新入口名和分步注释。当前仍通过原有声明工具接入合并和字段控制，完整的惰性代理与职责分离尚未实现。函数级注释说明加工到哪里为止。每个步骤前单独写一行 `//` 说明目的，步骤之间留一个空行。

## 怎样判断加工到哪一层

以 `class={className}` 和 `shadowProps={{ class: 'rounded' }}` 为例。Kit 为本实例的 `class` 提供字段访问能力，也把 `shadowProps` 作为一个顶层输入保留下来。它无须进入 `shadowProps` 找另一个 `class`，更无须计算最终的类名。这里的“浅”限定了[处理输入的职责](Controller的输入边界.md)，与复制对象的深浅无关。

## 函数注释与分步示例

实现时，`createKitProps` 的 JSDoc 必须用 `@see` 链接到本文，便于维护者从函数定义查阅职责边界。示例中的相对路径以 `src/components/tools/kit/` 下的源码文件为起点。若函数移到其他目录，随之更新链接。

下面用 TypeScript 风格的伪代码展示目标职责。辅助函数名只用来说明步骤，不规定拆成几个函数或文件。

```ts
/**
 * 对当前组件实例的定义者 Props 做 Kit 层的浅加工。
 *
 * 按组件声明为顶层字段提供读取和控制能力，保留调用方传入的来源。
 * 不递归处理字段内容，不展开 shadowProps、执行 Plugin 或计算下游合并结果。
 *
 * 每个可控字段在本实例中有独立、稳定的轻量代理。已有 State 也经过包装。
 * 按实际操作的需要探索来源。只有首次合法写入且来源自身不可写时，
 * 才在代理内部建立本地可写状态。下游始终按普通 State 使用字段对象。
 *
 * @param rawProps 调用方传给本实例的外部输入。
 * @param options 组件定义提供的字段读取模式和输入规则。
 * @returns props 供组件核心按声明读取，getPropStateProxy 供 Controller 按键访问，
 *          markerProps 供结构查看借读说明字段。
 * @see [createKitProps 的浅加工边界](./docs/createKitProps的职责.md)
 */
function createKitProps(rawProps, options) {
  // 以组件声明确定可访问的字段，让本次省略的可控字段也能在之后写入。
  const fields = bindDeclaredFields(rawProps, options.propDefinition)

  // 把缓存限定在本实例内，避免两个实例因传入同一个 State 而共用字段对象。
  let proxies

  // 让 Controller 按键取得普通 State，查询本身无需对来源求值。
  function getPropStateProxy(key) {
    // 首次需要字段代理时才分配缓存，让未使用的实例省去这笔开销。
    proxies ??= new Map()

    // 复用已交付的字段对象，让之前的消费者在首次写入后仍能观察到变化。
    return getOrInsert(proxies, key, () => createFieldProxy(fields, key))
  }

  // 按字段模式交付来源、当前值或原始输入，让组件核心沿用声明的读法。
  const props = createCoreProps(fields, getPropStateProxy)

  // 结构查看只借读说明字段，避免把查看操作记成组件核心已经消费了该字段。
  const markerProps = {
    get label() {
      return fields.readProp('label')
    },
    get descriptionDisplay() {
      return fields.readProp('descriptionDisplay')
    },
  }

  // 让渲染、实例控制和结构查看使用同一份字段来源，各自从对应入口访问。
  return { props, getPropStateProxy, markerProps }
}
```

## 对照现有实现

当前 [createKitProps](../prepareComponentProps.ts#L41) 还负责连接补充声明、归一化样式输入、接入 Variant 缺省规则、记录字段消费和认领样式配置。示例聚焦浅加工边界。这些现有工作仍需逐项核对归属，不能因示例省略就删除。

审阅时可用两个问题检查注释是否足够。只读函数级注释，能否判断下游的类名合并应该放在哪里？只扫步骤注释，能否解释为什么两个实例共用同一个输入 State 时，[字段对象仍然各自独立](已有State的写入语义.md)？
