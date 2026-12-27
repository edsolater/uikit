# 职责

`popover` 让一个或多个入口共用同一份浮层正文，负责原生显隐、事件、定位与焦点交接。Button、Card 等宿主提供内容与外观。菜单项顺序、子层选择和命令执行由 [Menu](../menu/Architecture.md) 决定。

# 构建与使用

组合工具统一汇集两端的能力结果和 Controller；Popover 直接声明两端 core，并通过组合工具的 controller 配置补充快捷操作。在组件内调用一次 `configPlugin(popover, options)`，得到 `{ plugins, controller }`。`plugins` 的 `trigger`、`body` 是保留自身 `plugin` 和 `controller` 的原始能力结果，可直接交给 `use`；`controller` 集中提供两端控制入口。集合 `plugins` 本身不交给 `use`。无需外传共享 id、Scope 或组件 ref：

```tsx
function Example() {
  const [initialFocus, receiveInitialFocus] = createDomRef<HTMLButtonElement>()
  const { plugins: popover_, controller: popoverController } =
    configPlugin(popover, {
      body: {
        $anchorPosition: 'top',
        $anchorGap: 'md',
        autoFocus: initialFocus,
      },
    })

  return (
    <>
      <Button use={popover_.trigger}>打开说明</Button>
      <Card use={popover_.body}>
        <Text>正文由调用者提供。</Text>
        <Button
          domRef={receiveInitialFocus}
          on={{
            click() {
              popoverController.body.hidePopover()
            },
          }}
        >
          关闭说明
        </Button>
      </Card>
    </>
  )
}
```

`controller` 的 `trigger`、`body` 分别是完整的 `PopoverTriggerController`、`PopoverBodyController`，与整体入口共享同一个 `isOpen`。不同组合调用相互独立。组件结构查看展示实际 Button／Card，不新增 Popover 的组件 Marker。输入配置使用 `trigger`、`body` 字段。

示例中的 `createDomRef` 取得原生元素引用，传给 Button 的是 `domRef`，不是组件 Controller 的 `ref`。

# 配置

| 配置位置  | 字段              | 行为与默认值                                                                                                                                         |
| --------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trigger` | `triggerAction`   | `'toggle'`／`'show'`／`'hide'`／false，默认 `'toggle'`。false 不关联原生按钮动作，单独使用时只保留具名锚点 |
| `trigger` | `hasPopup` | `'dialog'` 或 `'menu'`。按钮默认声明 dialog。关闭原生动作时可显式指定 menu，让父项保留子层的展开语义 |
| `body`    | `$anchorPosition` | `Source<'top' \| 'right' \| 'bottom' \| 'left' \| undefined>`，默认 `'top'`；按来源更新定位，空间不足时由浏览器原生翻向                              |
| `body`    | `$anchorGap`      | `Source<'sm' \| 'md' \| 'lg' \| undefined>`，默认 `'md'`；指定锚点与主体的间距档位，实际距离由 `popover.style.ts` 映射                               |
| `body`    | `popover`         | `'auto'`／`'hint'`／`'manual'`，默认 `'auto'`；外部点击、Escape 等关闭行为沿对应原生模式                                                             |
| `body`    | `defaultOpen`     | `Source<boolean \| undefined>`，默认 false；只用于首次挂载的初始化判断，不随来源后续变化持续开关                                                     |
| `body`    | `autoFocus`       | `Partial<HTMLElement> \| false`，接受实际 DOM 元素或既有 `createDomRef` 的元素引用；省略时选择 body 内第一个可聚焦元素，false 禁用这份自动聚焦声明   |

`defaultOpen` 读取的是 Source 的完成值，不能把 State／Promise 对象本身的真值当成 true。位置与间距是持续来源，默认打开是一次初始化，两者用途不同。

# 入口与定位

把同一个 `popover_.trigger` 交给多个按钮即可共用正文。两端挂载顺序不限。正文已有 ID 时沿用，缺省时由 Popover 补齐。各入口的 `aria-controls` 指向这份正文，只有实际打开者的 `aria-expanded` 为 true。

关闭时所有按钮都能原生激活。浏览器会将关联到已打开正文的所有按钮读作展开，因此打开后只保留实际按钮的原生目标。切换到另一按钮时，默认模式下指针释放会先触发外部关闭。键盘激活另一按钮时由 Popover 先收起前一次浮层。两种情况下都在关闭前重新关联，随后由按钮默认动作打开。对于只负责关闭的按钮，或直接调用原生方法打开且无来源的正文，Popover 在激活时重新关联该按钮，由原生动作完成切换。

入口或正文撤回时解除相应关联。重新挂载后，Controller 操作当前正文。组合退出会解除全部关联，首次交付前发出的等待命令也以 `false` 结束。`if` 暂时隐藏保留同一节点，关闭仍可核对原生状态。

仍打开的正文被直接撤回时，只有焦点还在这份正文内才尝试恢复到本次目标。例如，移除已展开的菜单分支后，键盘可以继续操作父菜单。若焦点已移到外部输入框，就保留当前焦点。恢复过程不额外发起关闭操作。

`$` 前缀表示调用者明确指定系统选择，不表示 CSS 变量。间距只使用 `sm`／`md`／`lg` 关键字，调用者无需指定像素，也不使用 `var()`。

# 初始焦点与关闭后的去向

打开时，指定的 `autoFocus` 目标须在本组 body 范围内且可聚焦；body 自身已可聚焦时也可作为指定目标。未指定目标时，查找 body 内第一个可聚焦元素，跳过 disabled、hidden、inert 等不可用项。没有候选时，不临时给 body 增加可聚焦属性，也不强行聚焦它。

`autofocus` 声明由能力作用域持有。打开前先恢复上次的原属性，再为当前目标建立标记并排除冲突。正常开关或取消不撤销声明，能力退出时恢复原属性。浏览器只在实际打开后聚焦，取消不会移动焦点或标记入口已展开。

本次来源决定定位和原生浮层归属。点击按钮时浏览器提供来源，使用 Controller 打开时可传 `source`。例如子菜单的 `source` 是父层的「分享」项，即使两层正文互为兄弟，浏览器仍能让父层保持打开。子层退出要回到持有真实焦点的父正文，此时另传 `restoreFocus`。

主动关闭时，Popover 先让浏览器完成恢复，再由[焦点恢复模块](./focusRestoration.ts)判断是否需要补回目标。焦点仍在退场的浮层、已落空，或程序切换入口后浏览器又把焦点送回旧按钮时才补回。浏览器已恢复到本次目标、输入框或对话框已接手、目标已卸载时都不再移动焦点。关闭根层会同时收起原生子层，仅根层处理恢复。外部点击沿用浏览器的焦点去向。Tab 离开时传 `restoreFocus: false`，让原生顺序导航先完成。

`autoFocus: false` 时，打开不选择或声明默认聚焦目标，主动关闭也不默认补回来源，适用于只提供额外信息的 Tooltip。当前指定目标只支持 DOM 引用；`Partial<HTMLElement>` 用于兼容既有元素引用，不是 Partial Controller。以组件 Controller 或 Component 类型指定目标仍为 TODO，尚无统一 DOM 入口，不在本轮新增。

# 原生事件与回调

回调配置在 `body`，各自接收一个 context 对象并返回 `void`。其中 `event` 是实际原生事件，提供 `oldState`、`newState` 和 `preventDefault()`，状态值为 `'open'`／`'closed'`。

| 原生阶段 | 回调顺序 |
| --- | --- |
| `beforetoggle`，即将打开 | `onBeforeToggle({ open: true, event })` → `onBeforeOpen({ event })` |
| `beforetoggle`，即将关闭 | `onBeforeToggle({ open: false, event })` → `onBeforeClose({ event })` |
| `toggle`，实际状态改变 | 先按 `:popover-open` 写入同组状态，再调用 `onToggle({ open, event })` |

同一阶段转交同一个原生事件。可在 Before 回调中同步调用 `event.preventDefault()`。是否可以拒绝由原生事件的 `cancelable` 决定，例如原生关闭通常无法在这里阻止。

## 开关过程

`onOpenStart`、`onOpenEnd`、`onCloseStart`、`onCloseEnd` 和 `onCancel` 收到 `{ transaction }`。每个 transaction 代表一次打开或关闭，`direction` 为 `'open'` 或 `'close'`。Start 到达时可以登记这一次的结束与取消通知。

```ts
onOpenStart({ transaction }) {
  transaction.onEnd(({ transaction }) => 确认打开完成(transaction))
  transaction.onCancel(({ transaction }) => 清理打开资源(transaction))
}
```

结束时调用对应的 End，或者在过程被打断时调用 Cancel；该次订阅随即释放。已结束的 transaction 登记新回调时不会回放。打开途中改为关闭时，打开 transaction 取消，关闭过程取得新的 transaction。Before 阶段拒绝请求时，正在运行的过程继续。

Popover 默认淡入和淡出，无需配置。默认时长为 160 毫秒，缓动为 `ease`。需要调整时，在 `body.$animation` 中选填 `$duration` 或 `$easing`，其余沿用默认。

```ts
configPlugin(popover, { body: { $animation: { $duration: 200 } } })
```

同一配置用于打开和关闭。`$duration: 0` 或启用系统减少动态效果时，确认显隐后依次发 Start 和 End。默认关闭会在淡出期间继续显示正文，由浏览器在过渡结束后释放顶层位置。宿主仍负责背景与布局。

同一个终态会送达配置回调和本次已登记的订阅。某个回调抛出的错误会报告给浏览器，其余订阅继续收到通知。`onProgress` 留作低优先级后续事项。

`onPopoverFlip` 指定位方向翻面，不是打开／关闭事件。本轮仅保留预留声明，不触发通知；当前参数类型是占位，真正的方向事件类型后续确定。CSS 的原生翻向照常工作，不用 `PopoverToggleEvent` 伪造定位通知。

# Controller 操作

两个角色提供相同的 Task，操作同组 body；Task 从构建返回时就存在，无需可选调用。整体入口另提供常用操作的直接引用，不包装转发：

```ts
const { trigger: triggerController, body: bodyController } = popoverController
const controller = popoverController

controller.showPopover === triggerController.showPopover // true
controller.hidePopover === bodyController.hidePopover // true
controller.togglePopover === triggerController.togglePopover // true

controller.showPopover()
controller.showPopover({ source: button })
childController.showPopover({ source: shareItem, restoreFocus: parentBody })
controller.hidePopover()
controller.hidePopover({ restoreFocus: false })
controller.togglePopover()
controller.togglePopover({ force: true })
controller.togglePopover({ force: false })
```

| 方法                      | 行为                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------- |
| `showPopover(options?)`   | 显式指定的 `source` 未登记到本组或已断开时，操作结果为 `false`。新打开时可用 `restoreFocus` 指定另一恢复目标。不传选项时保留原入口，尚未打开则默认取首个登记入口 |
| `hidePopover(options?)`   | 关闭当前浮层。传 `restoreFocus: false` 时让浏览器先完成焦点导航，旧请求不会关闭重新打开的浮层 |
| `togglePopover(options?)` | `force` 省略时切换，true 请求打开，false 请求关闭。使用上述默认来源与焦点行为 |

`showPopover()`、`hidePopover()` 和 `togglePopover()` 每次调用都同步返回独立的 `TaskResult<boolean>`。`result` 表示原生操作是否达到目标状态，`isSuccess` 跟随这个布尔值。打开会等正文挂载。未取得正文、作用域已退出或动作被 Before 拒绝时，结果为 `false`。原生操作抛错或任务取消时，`isSuccess` 为 `false`，`result` 按原原因拒绝。三种结算都可以用 `isDone` 等待，无需等原生 `toggle` 事件或 CSS 过渡结束。

```ts
const opening = popoverController.showPopover()
const opened = await opening.isSuccess
await opening.result

const execution = popoverController.showPopover.lazyExec()
execution.cancel() // 取消尚未执行的原生操作。
await execution.result.catch(() => undefined) // 取消以 AbortError 拒绝。

await popoverController.hidePopover().result
```

取消检查发现本次已取消时，不再执行后续原生操作；取消不撤销已经完成的显隐。每次调用彼此独立，不自动取消前一次命令。

# 功能定位与当前边界

正文在实际宿主提供 `popover-gap`、`popover-placement`、`uikit-popover-duration` 和 `uikit-popover-easing`。间距为空时恢复 md，方向为空时恢复 top。关闭和起始样式由原生规则控制，减弱动效时过渡时长归零。正文内容的内距、尺寸、材料和裁剪仍由宿主决定。

正文引用可能先于挂载就绪。`showPopover()` 通过正文代理的 `isReady()` 等到同一节点接入文档，再调用原生打开。等待期间取消任务会以原取消原因拒绝；所属作用域先退出时，动作正常结束并报告 `false`。实际打开前正文已移出文档时也报告 `false`。`hidePopover()` 和 `togglePopover()` 取得正文后直接尝试原生操作。

- FNKit 的 `Task` 与 `TaskResult` 提供本次执行的结果、取消和动作报告。
- [Plugin 节点就绪](../../../../../docs/reference/Plugin.md#controller节点与清理)说明取得元素、等待连接和退出的边界。
- [Piv 的存在条件](../../../../../docs/reference/Piv.md#结构内容与外观)说明条件显隐时的节点复用。

# Tooltip 的复用

`tooltip` 仍是一元自身能力：

```tsx
<Text
  use={tooltip({
    content: '补充说明',
    $anchorPosition: 'top',
    $anchorGap: 'md',
  })}
>
  正文
</Text>
```

它的配置为 `Pick<PopoverBodyOptions, '$anchorPosition' | '$anchorGap'> & { content: PivProps['children'] }`。位置默认 top、间距默认 md，Source 完成值为 null／undefined 时也回落这些默认值；Popover 与 Tooltip 的默认位置／间距均为 top／md。

Tooltip 内部一次构建 `popover`，使用 `triggerAction:false`、`popover:'hint'` 和 `autoFocus:false`；通过同一 Piv body 复用原生定位、显隐及打开状态，自身拥有阅读事件、aria 描述与提示材料，不再使用 Surface 或旧 VisibilityController。内容清空会关闭、清计时并移除正文，再次有内容时复用同一节点；数字 0 有效。Tooltip Controller 仍只提供 `isOpen`、`showPopover()`、`hidePopover()`，不扩大调用方接口。

Tooltip 的 `showPopover`、`hidePopover` 同样声明为 `Task<void>`，沿用同一次内部 Popover 操作的显隐结果。显式取消会传给这次内部执行。没有提示内容时，显示请求正常结束，`isSuccess` 为 `false`。清空内容、主动关闭或离开阅读区域达到 150ms 关闭延时，都会撤销尚在等待的显示请求，并让它正常结束、报告 `false`。
