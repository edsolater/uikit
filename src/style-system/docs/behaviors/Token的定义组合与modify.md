# Token 的定义组合与 modify

新变量使用 `token()` 定义。`modify` 在指定条件内更新已有变量的取值。

## 函数组合新定义

复用输入时，先保存一份状态配置。要继续读取来源的最终结果，直接引用原 Token。

```ts
const feedback = { hover: '6px' }
const compact = token(source, { address: '.Compact', state: feedback })
```

这里悬停时直接取 6px，其余情况读取 source 对应的变量。要在另一份基础值上重用变化，传入相同的 feedback。构造完成后 Token 不保留可供遍历的状态表。

只改变基础值和加工每个状态结果，是不同的函数行为。基础 10、hover 为基础加 3、active 固定 12 时：

| 函数表达的变化           | 普通 | hover | active |
| ------------------------ | ---- | ----- | ------ |
| 基础换为 5，保留状态规则 | 5    | 8     | 12     |
| 各项最终结果乘 0.5       | 5    | 6.5   | 6      |

这两项都可以由普通函数读取定义并组合新 Token，不需要为每种加工增加对象种类。新 Token 保存已经组合好的定义；后续替换 default 不重放此前加工。需要继续读取来源当前 CSS 值时，直接把来源 Token 放进 default 的表达式中。

## Modify 修改明确范围内的目标

下面的声明从基础值 `4px` 开始，按顺序应用两个修改。

```ts
const size = token('4px', { address: '.Meter' })
rules('.Meter', [
  modify(size, {
    type: 'expression',
    detail: current => add(current, '3px'),
  }),
  modify(size, {
    type: 'expression',
    detail: current => multiply(current, 2),
  }),
  [key('width'), size],
])
```

先加再乘得到 `14px`，反序得到 `11px`。配方收到的 `current` 是表达当前 CSS 值的 `JSSValue`，返回的计算结果参与浏览器求值。两个步骤使用目标 Token 的同一个变量名。

修改只在明确的条件和位置生效，条件外保留原结果。显式 `address` 固定状态归属，省略时 `default` 与 `state` 随各实际消费位置发布。

## 声明顺序与后续扫描

`onFirstScan` 可以返回包含 `modify` 的规则。编译继续处理这些节点，最终结果包含适用于该位置的修改。先登记消费后附加修改时，消费者仍读取同一个目标变量。

## 状态与 CSS 求值位置

若 size 显式指定 address: ':root'，根定义普通 4px，根的 data-phase state 为 8px；Parent 明确 modify 加 3px，Child 位于 Parent 内且只读取 size，则 state 先在根选择，Parent 加工这个结果，Child 继承 Parent。

| 条件                             | Parent | Child |
| -------------------------------- | ------ | ----- |
| 根无标记                         | 7px    | 7px   |
| 仅 Parent 或 Child 有 data-phase | 7px    | 7px   |
| 根有 data-phase                  | 11px   | 11px  |

这不把根 state 搬到后代，也不要求复制状态定义。配方输入只在实际公式位置响应；边界见 [CSS作用域与层叠.md](CSS作用域与层叠.md)。

## 顺序、撤销与资源

撤销乘法步骤后只剩加法，结果为 7px，不能清空整条链或重复执行剩余步骤。共享步骤与不同条件的候选仍须保持明确归属，条件选择交给 CSS；同一修改不能因嵌套主体而无意累计两遍。

主动采用 dangerous 手动重声明时，同址新值和 modify 的先后顺序仍需保留：先新值后 modify 加工新值，后写新值覆盖此前修改。这是保留的低层能力，不要求正常使用 modify 前先手动声明；组件基础和状态写在自身定义。不同地址遵循浏览器层叠，registration 的类型、继承和初始值约束继续成立。Token 不保存 priority。

内容替换后采用新修改，撤回旧独占资源，保留其他步骤和共享需求。普通函数产生的新 Token 同样只依据实际内容引用激活资源，不追踪创建历史，见 [按需资源与同名替换.md](按需资源与同名替换.md)。
