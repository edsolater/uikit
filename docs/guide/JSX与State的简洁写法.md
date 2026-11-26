# JSX 与 State 的简洁写法

编写和审查组件时，优先传递 State 或其他 Source，让真正消费值的地方负责读取。Piv 已支持响应式属性和 Source 自动取值，充分使用这些能力，可以减少 JSX 中的 `val()`、派生 State 和转接函数。

## 先看消费方需要什么

| 当前用途 | 写法 |
| --- | --- |
| 属性接受 Source，直接显示它的当前值 | 直接传来源，例如 Piv 的 `htmlProps={{ title }}` |
| 数值运算、条件判断、格式化需要当前值 | 在表达式中使用 `val()` |
| JSX 属性表达式随依赖更新 | 直接写表达式，由属性消费者追踪 |
| 多处共享一项需要缓存的派生计算 | 建立有明确用途的派生 State |
| 业务明确需要固定当时的值 | 在需要快照的位置读取，并说明快照用途 |

## 优先使用属性的自动取值

Piv 的 id、class、style、HTML 属性和 children 在各自支持 Source 的位置自动读取 State。State 对象的字段和数组的 length 也可直接传递。

```tsx
<Piv
  id={elementId}
  class={{ selected: $selected }}
  style={{ opacity: $opacity }}
  htmlProps={{ title, 'data-count': items.length }}
>
  {title}
</Piv>
```

消费方读取时建立依赖，来源变化后更新对应 DOM。仅为向这些位置传值而添加 `val()`，会把读取责任提前到调用处。

Kit 的 `source` 字段在组件核心以 State 交付，因此可以使用 `props.data.length` 等属性节点。样式字段的动态来源由 Kit 统一承接，配置值类型表达字段本身的值域，避免再为同一字段重复声明 Source 包装。

## 在 JSX 中直接表达计算

运算需要实际值时，把表达式写在 JSX 属性中。

```tsx
<Piv
  class={val($selected) ? 'selected' : ''}
  htmlProps={{ 'aria-rowcount': val(rows.length) + 1 }}
/>
```

编译器为组件的动态属性保留 getter，Piv 的消费者在响应式作用域中读取它。这里已有持续追踪，无需再写 `state(() => val(rows.length) + 1)`。

同样，内联 `For each` 的表达式可以由 For 自身消费。只有多个消费者共享结果、独立缓存或其他实际状态职责成立时，才增加派生 State。

### 把读取留到实际消费处

下面的 title 在组件核心执行时已经成为普通值。

```tsx
const title = val(name)
return <Piv htmlProps={{ title }} />
```

若需求是持续跟随 name，直接交付来源即可。

```tsx
return <Piv htmlProps={{ title: name }} />
```

格式化也可以直接放在 JSX 里，让读取发生在属性 getter 被消费时。

```tsx
return <Piv htmlProps={{ title: '名称 ' + val(name) }} />
```

## 删除重复解包，保留跨字段读取

`val()` 按读取协议解包 State 和 Promise，尚未就绪时沿用 State 的等待规则。取得完成值后，再在外面包一层 `val()` 没有必要。

```ts
// 同一份来源只需要读取一次。
val(source)

// 外层 val 重复读取已经取得的完成值。
val(val(source))
```

访问对象字段是另一层操作。`val(config)` 取得配置对象，对象内部的字段仍可能是独立 Source，所以 `val(val(config).title)` 中的两次读取可以各有用途。

当 config 本身是对象 State 时，可通过属性节点连续读取已声明的字段。即使 config 或中间字段当前为 `undefined` 或 `null`，最终字段依然是 State，可以直接传给组件；配置随后补齐或被清空，原节点会继续跟随。

```tsx
<Piv htmlProps={{ title: config.header.title }} />
```

若取得的子字段需要交给支持 Source 的组件，直接传递子字段，让接收方读取。不要为了先展开子配置，再把它交给下层而增加转接 State。

## 避免先取快照，再包装 State

```ts
const copiedTitle = state(val(title))
```

这句先读取 title 的当前值，再用普通值创建 State。新 State 保存的是这次结果，没有保留读取 title 的计算关系。若用途只是显示 title，直接传 title。

需要独立派生关系时，计算必须留在 State 的计算函数内。

```ts
const displayTitle = state(() => '名称 ' + val(title))
```

这一写法适合有实际共享或缓存职责的结果。只有一个 JSX 消费者时，可以像前面的示例一样直接表达格式化。

## 运算和判断按 JavaScript 语义执行

自动读取发生在消费者收到 Source 时。属性中的运算会更早执行，所以运算位置仍需取得实际值。

```tsx
<Piv if={enabled} />
<Piv htmlProps={{ 'data-count': count }} />

<Piv class={val(enabled) ? 'enabled' : ''} />
<Piv htmlProps={{ 'data-count': val(count) + 1 }} />
```

State 对象直接参与条件判断时，对象本身为真。当前 State 的默认隐式转换返回字符串，直接写 `count + 1` 还可能发生拼接。自动追踪与运算结果正确需要分别核对。

事件回调中的读取发生在事件触发时。业务 Effect、加载调度、尺寸记忆等动作，由各自的消费位置追踪输入。Piv 的 `as` 在首次创建时确定元素类型，仍遵循原有契约。

## 审查时检查每层包装的用途

- 接收方能够消费 Source 时，是否直接传递了来源或属性节点。
- `val()` 是否用于当前这一步必需的运算，或是否重复读取了同一输入。
- 派生 State 是否承担共享、缓存、业务状态或副作用职责，还是仅把来源取出后重新包装。
- JSX getter 是否一路保留到消费者，是否有提前保存的普通值中断了更新关系。

这些写法的依据分别位于 [State SPEC](../../src/foundation/createState/SPEC.md)、[Props 与 Controller 状态](组件Props与Controller状态.md) 和 [Piv SPEC](../../src/components/Piv/SPEC.md)。真实浏览器验证见 [动态属性追踪测试](../../src/components/Piv/test/动态属性追踪.browser.test.tsx)。
