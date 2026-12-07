/**
 * kit 组件公开泛型协议的类型验收。
 *
 * 保护实例 ref 的精确关联，以及异构集合不能写入专属泛型字段的边界。
 *
 * 只检查公开调用契约，不约束包装内部实现。
 */
import { expectTypeOf, test } from 'vitest'
import type { State } from '@/foundation'
import type { RefReceiver } from '@/capabilities/createRef'
import { createPopoverPlugins } from '../../plugins/kits/Popover/popover'
import { createInactivePlugin } from '../../plugins/tools/createInactivePlugin'
import {
  Article,
  Board,
  Button,
  Card,
  Field,
  Loop,
  Table,
  Database,
  Piv,
  useController,
  useKitContext,
  type ArticleController,
  type ArticleProps,
  type BoardController,
  type CardController,
  type FieldController,
} from '@/components'

/**
 * 编译期检查组件调用；不运行这些 JSX，避免给类型验收创建 DOM。
 */
function verifyGenericCalls() {
  expectTypeOf(useController(Field)).toEqualTypeOf<FieldController | undefined>()
  expectTypeOf(useKitContext(Field)?.controller).toEqualTypeOf<FieldController | undefined>()
  const capability = createInactivePlugin({
    name: 'capability',
    pluginCore({ addProps }) {
      addProps({ class: 'capability' })
      return {}
    },
  })()
  Piv({ use: capability })
  Piv({ use: [capability, capability] })
  Piv({ htmlProps: { is: 'native-element' } })
  // @ts-expect-error Plugin 只通过 use 接入，不保留原 is 入口。
  Piv({ is: capability })
  // @ts-expect-error Kit 同样不保留原 is 入口。
  Card({ is: capability })
  // @ts-expect-error id 使用专用入口，不能被 htmlProps 静默忽略。
  Piv({ htmlProps: { id: '错误入口' } })
  // @ts-expect-error style 使用专用入口，不能混入普通原生字段。
  Piv({ htmlProps: { style: { color: 'red' } } })
  // @ts-expect-error 事件通过 on 声明，htmlProps 不接受原生处理器。
  Piv({ htmlProps: { onclick: () => {} } })
  Piv({ htmlProps: { 'data-custom': '自定义字段', 'attr:id': '显式逃生入口' } })
  // @ts-expect-error 未调用的定义不能作为 Plugin。
  Piv({ use: createInactivePlugin })
  // @ts-expect-error 原 trait 入口已经退出。
  Piv({ trait: capability })
  // @ts-expect-error plugin 不再作为 Props。
  Piv({ plugin: capability })
  // @ts-expect-error plugins 不再作为 Props。
  Piv({ plugins: capability })
  // @ts-expect-error 没有 pluginIs Props。
  Piv({ pluginIs: capability })
  const board = (
    <Board<'button'>
      as="button"
      ref={controller => {
        expectTypeOf(controller).toEqualTypeOf<BoardController<'button'>>()
        expectTypeOf(controller.props('ref')).toEqualTypeOf<State<RefReceiver<BoardController<'button'>> | undefined>>()
      }}
      domRef={element => {
        expectTypeOf(element).toEqualTypeOf<HTMLButtonElement>()
      }}
    />
  )
  const card = (
    <Card
      as="section"
      ref={controller => {
        expectTypeOf(controller).toEqualTypeOf<CardController>()
      }}
    />
  )
  // @ts-expect-error 原生节点泛型与 as 必须一致。
  Board<'button'>({ as: 'a' })
  Card({ as: 'button', htmlProps: { type: 'button' } })
  Card({ as: 'a', htmlProps: { href: '/' } })

  const loop = (
    <Loop
      each={[{ name: '项' }]}
      ref={controller => {
        expectTypeOf(controller.props('each')).toEqualTypeOf<
          State<{ name: string }[]>
        >()
        // 只读字段也提供 State 视图；此处只检查类型，实际写入由运行期权限拒绝。
        controller.props('children').set(() => (_item: unknown) => null)
      }}
    >
      {(item, index) => {
        expectTypeOf(item).toEqualTypeOf<{ name: string }>()
        expectTypeOf(index()).toEqualTypeOf<number>()
        return item.name
      }}
    </Loop>
  )
  // @ts-expect-error 列表项必须符合明确指定的 number。
  Loop<number>({ each: ['错误'], children: item => item })
  const field = (
    <Field
      label="字段"
      ref={controller => {
        expectTypeOf(controller).toEqualTypeOf<FieldController>()
      }}
    >
      {({ id }) => <Piv as="input" id={id} />}
    </Field>
  )

  const table = (
    <Table
      data={[{ amount: 1, title: '项' }]}
      renderParts={{
        tableHead: { amount: () => Promise.resolve(12n) },
        tableCell: {
          amount: value => {
            expectTypeOf(value).toEqualTypeOf<number>()
            return value
          },
        },
      }}
      ref={controller => {
        expectTypeOf(controller.props('data')).toEqualTypeOf<
          State<{ amount: number; title: string }[]>
        >()
      }}
    />
  )
  // @ts-expect-error 列选择必须来自 Row 的 key。
  Table<{ amount: number }>({ data: [{ amount: 1 }], keys: ['missing'] })
  Table<{ amount: number }>({
    data: [{ amount: 1 }],
    // @ts-expect-error 单元格渲染器必须接收该列的 number。
    renderParts: { tableCell: { amount: (value: string) => value } },
  })

  const article = (
    <Article
      ref={controller => {
        expectTypeOf(controller).toEqualTypeOf<ArticleController>()
        // @ts-expect-error Article 不提供根节点选择或承载组件状态。
        controller.props('as').set('section')
      }}
    />
  )
  const ownProps: ArticleProps = { children: '独立正文' }
  Article({ children: Promise.resolve(12n) })
  Article({ children: controller => {
    expectTypeOf(controller).toEqualTypeOf<ArticleController>()
    return Symbol('正文')
  } })
  // @ts-expect-error 普通函数不能作为已渲染的节点绕过 Controller 参数契约。
  Article({ children: (value: number) => value })
  // @ts-expect-error 语义根固定，不接收 Card 承载协议。
  Article({ as: Card })
  // @ts-expect-error Article 不允许改为其他原生标签。
  Article({ as: 'section' })
  // @ts-expect-error Article 不接收 Card 的视觉分类。
  Article({ solid: true })
  // @ts-expect-error Card 不提供内容身份模式。
  Card({ use: 'article' })
  // @ts-expect-error Article ref 接收自有 Controller。
  Article({ ref: (_controller: number) => {} })

  // @ts-expect-error 混合列表集合不承诺统一的项类型，each 只在精确实例 ref 中操作。
  Loop.controllers.forEach(controller => controller.props('each').set([{}]))
  // @ts-expect-error 异构集合不公开条目工厂；精确实例仍可取得其只读 State。
  Loop.controllers.forEach(controller => controller.props('children').set(() => (_item: unknown) => null))
  // @ts-expect-error 异构 Row 集合不能用宽类型改写精确实例的数据。
  Table.controllers.forEach(controller => controller.props('data').set([{}]))
  // @ts-expect-error 异构 Row 集合不能改写专属列。
  Table.controllers.forEach(controller => controller.props('keys').set(['missing']))
  // @ts-expect-error 异构 Row 集合不能替换专属渲染器。
  Table.controllers.forEach(controller => controller.props('renderParts').set({}))
  // @ts-expect-error 混合原生节点集合不能改写节点专属引用。
  Board.controllers.forEach(controller => controller.props('domRef').set(() => (_element: HTMLButtonElement) => {}))
  Card.controllers.forEach(controller => {
    expectTypeOf(controller).toEqualTypeOf<CardController>()
    controller.props('as').set('button')
    controller.props('htmlProps').set({ type: 'submit' })
    controller.props('ref')
  })
  // @ts-expect-error 插件也绑定原生节点类型，只通过精确实例 ref 操作。
  Board.controllers.forEach(controller => controller.props('plugin').set(() => {}))
  // @ts-expect-error 异构根的 ref 回调不能当成通用 Controller 接收器读取。
  Board.controllers.forEach(controller => controller.props('ref'))
  // @ts-expect-error Loop 的 ref 仍绑定其具体条目类型。
  Loop.controllers.forEach(controller => controller.props('ref'))
  // @ts-expect-error Table 的 ref 仍绑定其具体记录和列。
  Table.controllers.forEach(controller => controller.props('ref'))
  // @ts-expect-error Database 的 ref 仍绑定其具体记录类型。
  Database.controllers.forEach(controller => controller.props('ref'))
  const {
    plugins: { trigger: popoverTrigger, body: popoverBody },
    controller: popoverController,
  } = createPopoverPlugins({ body: { defaultOpen: true } })
  const floating = (
    <>
      <Button use={popoverTrigger}>打开</Button>
      <Card use={popoverBody}>正文</Card>
    </>
  )
  popoverController.body.togglePopover({ force: true })

  void [board, card, field, loop, table, article, ownProps, floating]
}
void verifyGenericCalls

test('kit 接入保留泛型调用与安全集合边界', () => {
  expectTypeOf(Loop.controllers.props).not.toHaveProperty('each')
  expectTypeOf(Table.controllers.props).not.toHaveProperty('data')
})
