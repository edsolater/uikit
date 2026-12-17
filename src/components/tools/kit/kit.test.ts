/**
 * Kit 公共与自有协议验证。
 *
 * 验证核心的字段视图、实例交付与声明的业务能力。
 *
 * 不依赖组件实现反推公开输入或控制器。
 */
import { expect, expectTypeOf, test } from 'vitest'
import { createState, val, type Source, type State } from '@/foundation'
import {
  getControllers,
  kit,
  type KitProps,
  type KitController,
  type KitComponent,
  type KitControllerProps,
  type KitOptions,
  type KitOptionsConfig,
  type ControllerRegistry,
} from '@/index'
import {
  type FlexProps,
  type FlexController,
} from '../../kits/Flex/Flex.prop'
import { Flex } from '../../kits/Flex/Flex'
import { Database } from '../../kits/Database/Database'
import { Grid } from '../../kits/Grid/Grid'
import { Loop } from '../../kits/Loop/Loop'
import { Tabs } from '../../kits/Tabs/Tabs'
import { Board } from '../../kits/Board/Board'
import { createInactivePlugin } from '../../plugins/tools/createInactivePlugin'
import { Button } from '../../kits/Button/Button'
import type { ButtonProps, ButtonController } from '../../kits/Button/Button.prop'
import { flexStyleConfig, type FlexStyleConfig } from '../../kits/Flex/Flex.style'
import * as buttonStyle from '../../kits/Button/Button.style'
import {
  type HelpProps,
  type HelpController,
} from '../../kits/Help/Help.prop'
import {
  type NumericProps,
  type NumericController,
} from '../../kits/Numeric/Numeric.prop'
import {
  type PercentProps,
  type PercentController,
} from '../../kits/Percent/Percent.prop'
import {
  type SelectProps,
  type SelectController,
} from '../../kits/Select/Select.prop'
import {
  type SelectInputProps,
  type SelectInputController,
} from '../../kits/SelectInput/SelectInput.prop'
import {
  type DatabaseProps,
  type DatabaseController,
} from '../../kits/Database/Database.prop'
import {
  type InputProps,
  type InputController,
} from '../../kits/Input/Input.prop'
import {
  type InputRangeProps,
  type InputRangeController,
} from '../../kits/InputRange/InputRange.prop'
import {
  type TextAreaProps,
  type TextAreaController,
} from '../../kits/TextArea/TextArea.prop'

const { buttonStyleConfig, ...buttonTokens } = buttonStyle

/**
 * 具名角色独立选用，缺省保持公共契约；可选属性仍保留其声明的值域。
 */
function verifyNamedAggregateContracts() {
  expectTypeOf<KitProps>().toEqualTypeOf<KitProps<{}>>()
  expectTypeOf<KitProps['ref']>().toEqualTypeOf<
    KitControllerProps<{ props: object }>['ref']
  >()
  expectTypeOf<
    KitProps<{
      domTag?: undefined
      controller?: undefined
      $styleConfig?: undefined
    }>
  >().toEqualTypeOf<KitProps>()
  interface NamedRoles {
    domTag?: 'button'
    controller?: FlexController
    $styleConfig?: FlexStyleConfig
  }
  const named: KitProps<NamedRoles> = {
    as: 'button',
    $styleConfig: { $direction: 'row' },
  }
  expectTypeOf<KitProps<NamedRoles>['ref']>().toEqualTypeOf<FlexProps['ref']>()
  type ButtonInput = KitProps<{ domTag?: 'button' }>
  const button: ButtonInput = { as: 'button' }
  // @ts-expect-error 命名的可选标签声明仍限制原生标签。
  const wrongTag: ButtonInput = { as: 'div' }
  type NamedStyle = KitProps<{ $styleConfig?: FlexStyleConfig }>
  const styled: NamedStyle = { $styleConfig: { $direction: 'row' } }
  // @ts-expect-error 样式角色独立选择后仍校验字段值域。
  const wrongStyle: NamedStyle = { $styleConfig: { $direction: 'diagonal' } }
  type NamedController = KitProps<{ controller?: FlexController }>
  expectTypeOf<NamedController['ref']>().toEqualTypeOf<FlexProps['ref']>()
  interface NamedOptions extends KitOptionsConfig<FlexProps> {
    $styleTokens?: typeof buttonTokens
  }
  const options: KitOptions<NamedOptions> = {
    name: 'Flex',
    $styleTokens: buttonTokens,
  }
  expectTypeOf<
    ControllerRegistry<{
      controller: FlexController
      $styleTokens?: typeof buttonTokens
    }>
  >().toEqualTypeOf<
    | ControllerRegistry<{ controller: FlexController }>
    | ControllerRegistry<{
        controller: FlexController
        $styleTokens: typeof buttonTokens
      }>
  >()
  expectTypeOf<
    ControllerRegistry<{ controller: FlexController }>
  >().not.toHaveProperty('style')
  expectTypeOf<
    ControllerRegistry<{ controller: FlexController; $styleTokens: undefined }>
  >().not.toHaveProperty('style')
  // 这里只声明集合角色，不额外收窄原有调用输入与集合成员的值域。
  type PrimitiveComponent = KitComponent<{ props: string; controller: number }>
  expectTypeOf<Parameters<PrimitiveComponent>[0]>().toEqualTypeOf<string>()
  type PrimitiveRegistry = ControllerRegistry<{ controller: number }>
  // @ts-expect-error 组件契约必须声明控制器角色。
  type MissingComponentController = KitComponent<{ props: FlexProps }>
  expectTypeOf<KitController<{ props: FlexProps }>['props']>().toEqualTypeOf<FlexController['props']>()
  // @ts-expect-error 集合契约必须声明实例成员。
  type MissingRegistryController = ControllerRegistry<{}>
  // @ts-expect-error 已改为具名配置，不保留旧位置参数。
  type PositionalProps = KitProps<{}, FlexController>
  void [named, button, wrongTag, styled, wrongStyle, options]
}
void verifyNamedAggregateContracts

/**
 * 空样式契约保留统一对象入口；undefined 表示清空，原始值不作为配置。
 */
function verifyEmptyStyleContract() {
  const objectConfig: InputProps = { $styleConfig: { $gap: '2rem' } }
  // @ts-expect-error 空配置也不能作为底层 CSS 字符串入口。
  const cssText: InputRangeProps = { $styleConfig: 'color: red' }
  const empty: InputProps = { $styleConfig: {} }
  const absent: InputProps = { $styleConfig: undefined }
  interface NamedConfig {
    $gap?: string
  }
  const named: NamedConfig = { $gap: '2rem' }
  const namedInput: InputProps = { $styleConfig: named }
  const sourceInput: InputProps = { $styleConfig: createState(named) }
  void [objectConfig, cssText, empty, absent, namedInput, sourceInput]
}
void verifyEmptyStyleContract

/**
 * 样式快捷字段属于公开 Props，归入配置后不再作为独立字段交付。
 */
function verifyStyleShortcuts() {
  type FlexInput = Parameters<typeof Flex>[0]
  const direct: FlexInput = {
    $direction: createState<'row' | 'column'>('column'),
    $gap: '2rem',
    $grow: false,
    $col: createState(true),
    $styleConfig: { $direction: 'row' },
  }
  // @ts-expect-error 方向别名沿用配置值域。
  const wrongDirection: FlexInput = { $direction: 'diagonal' }
  // @ts-expect-error 快捷字段只接收布尔值，不接收方向字符串。
  const wrongShortcut: FlexInput = { $col: 'column' }
  // @ts-expect-error 纵排快捷只使用 $col，不保留旧拼法。
  const oldShortcut: FlexInput = { $column: true }
  void oldShortcut
  // @ts-expect-error 未声明的配置字段不会成为任意样式输入。
  const wrongField: FlexInput = { $unknown: 'value' }
  // @ts-expect-error Button 未声明方向样式字段。
  const empty: Parameters<typeof Button>[0] = { $direction: 'column' }
  expectTypeOf<FlexProps>().toHaveProperty('$direction')
  expectTypeOf<FlexInput>().toEqualTypeOf<FlexProps>()
  expectTypeOf<Extract<Parameters<FlexController['props']>[0], '$direction'>>().toEqualTypeOf<never>()
  expectTypeOf<Extract<Parameters<FlexController['props']>[0], '$styleConfig'>>().toEqualTypeOf<'$styleConfig'>()
  expectTypeOf<Extract<Parameters<FlexController['props']>[0], 'styleConfig'>>().toEqualTypeOf<never>()
  // @ts-expect-error Flex 整组配置入口也使用美元前缀。
  const oldFlex: FlexInput = { styleConfig: { direction: 'column' } }
  // @ts-expect-error Flex 配置中的字段与直接属性同名。
  const oldFlexDirection: FlexInput = { $styleConfig: { direction: 'column' } }
  // @ts-expect-error Flex 已有美元字段不能再次添加美元符号。
  const doubledFlex: FlexInput = { $$direction: 'column' }
  type ButtonInput = Parameters<typeof Button>[0]
  const button: ButtonInput = { $gap: '1rem', $styleConfig: { $gap: '2rem' } }
  // @ts-expect-error Button 的整体配置入口也使用美元前缀。
  const oldButton: ButtonInput = { styleConfig: { gap: '1rem' } }
  // @ts-expect-error 整组配置的字段与直接属性同名。
  const oldGap: ButtonInput = { $styleConfig: { gap: '1rem' } }
  // @ts-expect-error 已有美元字段不能再添加第二个美元符号。
  const doubledGap: ButtonInput = { $$gap: '1rem' }
  // @ts-expect-error 样式字段仍保持字符串值域。
  const numericGap: ButtonInput = { $gap: 12 }
  type GridInput = Parameters<typeof Grid>[0]
  const grid: GridInput = { $columns: 3, $responsive: false }
  // @ts-expect-error Grid 不再接收普通配置容器。
  const oldGrid: GridInput = { styleConfig: { columns: 3 } }
  // @ts-expect-error Grid 配置对象的字段也使用美元前缀。
  const oldGridColumns: GridInput = { $styleConfig: { columns: 3 } }
  expectTypeOf<Extract<Parameters<ButtonController['props']>[0], '$styleConfig'>>().toEqualTypeOf<'$styleConfig'>()
  expectTypeOf<Extract<Parameters<ButtonController['props']>[0], 'styleConfig'>>().toEqualTypeOf<never>()
  Database<{ name: string }>({
    data: [{ name: '甲' }],
    tableSettings: { $columnMinWidths: { name: 120, other: 80 } },
  })
  Database<{ name: string }>({
    data: [{ name: '甲' }],
    // @ts-expect-error 即使本表没有该列，最小宽度也必须是像素数值。
    tableSettings: { $columnMinWidths: { other: '120px' } },
  })
  Database<{ name: string }>({
    data: [{ name: '甲' }],
    // @ts-expect-error 外层配置名由 Table 定义。
    tableSettings: { $columnWidth: { name: '120px' } },
  })
  Database<{ name: string }>({
    data: [{ name: '甲' }],
    // @ts-expect-error 记录数量由 Database 提供。
    tableSettings: { rowCount: 12 },
  })
  Database<{ name: string }>({
    data: [{ name: '甲' }],
    // @ts-expect-error 虚拟滚动只能在表格设置中声明。
    virtual: { key: 'example' },
  })
  Database<{ name: string }>({
    data: [{ name: '甲' }],
    // @ts-expect-error Database 不接收表格样式快捷属性。
    $compact: true,
  })
  Database<{ name: string }>({
    data: [{ name: '甲' }],
    // @ts-expect-error Database 不接收普通配置容器。
    styleConfig: { columnMinWidths: { name: 120 } },
  })
  void [
    direct,
    wrongDirection,
    wrongShortcut,
    wrongField,
    empty,
    button,
    oldButton,
    oldGap,
    doubledGap,
    numericGap,
    oldFlex,
    oldFlexDirection,
    doubledFlex,
    grid,
    oldGrid,
    oldGridColumns,
  ]
}
void verifyStyleShortcuts

test('各组件保留统一children输入与控制字段，不按当前业务呈现裁剪协议', () => {
  expectTypeOf<HelpProps>().toHaveProperty('children')
  expectTypeOf<Extract<Parameters<HelpController['props']>[0], 'children'>>().toEqualTypeOf<'children'>()
  expectTypeOf<NumericProps>().toHaveProperty('children')
  expectTypeOf<Extract<Parameters<NumericController['props']>[0], 'children'>>().toEqualTypeOf<'children'>()
  expectTypeOf<PercentProps>().toHaveProperty('children')
  expectTypeOf<Extract<Parameters<PercentController['props']>[0], 'children'>>().toEqualTypeOf<'children'>()
  expectTypeOf<SelectProps>().toHaveProperty('children')
  expectTypeOf<Extract<Parameters<SelectController['props']>[0], 'children'>>().toEqualTypeOf<'children'>()
  expectTypeOf<SelectInputProps>().toHaveProperty('children')
  expectTypeOf<Extract<Parameters<SelectInputController['props']>[0], 'children'>>().toEqualTypeOf<'children'>()
  expectTypeOf<DatabaseProps>().toHaveProperty('children')
  expectTypeOf<Extract<Parameters<DatabaseController['props']>[0], 'children'>>().toEqualTypeOf<'children'>()
  expectTypeOf<InputProps>().toHaveProperty('children')
  expectTypeOf<Extract<Parameters<InputController['props']>[0], 'children'>>().toEqualTypeOf<'children'>()
  expectTypeOf<InputRangeProps>().toHaveProperty('children')
  expectTypeOf<Extract<Parameters<InputRangeController['props']>[0], 'children'>>().toEqualTypeOf<'children'>()
  expectTypeOf<TextAreaProps>().toHaveProperty('children')
  expectTypeOf<Extract<Parameters<TextAreaController['props']>[0], 'children'>>().toEqualTypeOf<'children'>()
})

test('Button 实例集合与样式 Token 共用组件定义', () => {
  expect(Object.hasOwn(Button, 'controllers')).toBe(false)
  expect(getControllers(Button)).toBe(getControllers(Button))
  expect(getControllers(Button).style).toEqual(buttonTokens)
  expect(Object.hasOwn(getControllers(Button).style, 'buttonStyleConfig')).toBe(
    false,
  )
  expect(getControllers(Button).style.buttonGap).toBe(buttonStyle.buttonGap)
})

/**
 * 实例字段、系统引用与业务方法沿用组件声明。
 */
function verifyDefinitionContract(flow: FlexController) {
  type Props = KitProps<{ $styleConfig: {}; controller: Controller }> & {}
  interface Controller extends KitController<{
    props: Props
  }> {}
  expectTypeOf<
    Extract<Parameters<Controller['props']>[0], 'children' | 'ref'>
  >().toEqualTypeOf<'children' | 'ref'>()
  expectTypeOf(flow.props('as')).toEqualTypeOf<State<'div' | undefined>>()
  expectTypeOf<
    keyof KitControllerProps<FlexController>
  >().toEqualTypeOf<'ref'>()
  const button: ButtonProps = {
    as: 'button',
    domRef: (_element: HTMLButtonElement) => {},
  }
  // @ts-expect-error 按钮标签契约不退化为默认 div。
  const wrongButton: ButtonProps = { as: 'div' }
  const RenderMissingActions: KitComponent<{
    props: ButtonProps
    controller: ButtonController
    $styleTokens: typeof buttonTokens
  }> = kit<ButtonProps, typeof buttonTokens>(
    {
      name: 'MissingActions',
      $styleConfig: buttonStyleConfig,
      $styleTokens: buttonTokens,
    },
    (_props, { exposeController }) => {
      // @ts-expect-error 交付的业务能力必须满足已声明的按钮 Controller。
      exposeController({})
      return null
    },
  )
  const invalid: FlexProps = {
    // @ts-expect-error 公开方向来自显式配置契约。
    $styleConfig: { $direction: 'diagonal' },
  }
  void button
  void wrongButton
  void RenderMissingActions
  void invalid
}
void verifyDefinitionContract

/**
 * 已声明的公开组件契约为两个未注解的渲染参数提供类型。
 */
function verifyContextualRender() {
  const RenderDeclared: KitComponent<{
    props: FlexProps
    controller: FlexController
  }> = kit<FlexProps>(
    {
      name: 'Declared',
      $styleConfig: flexStyleConfig,
    },
    (props, { name }) => {
      expectTypeOf(props.class).toEqualTypeOf<FlexProps['class']>()
      expectTypeOf(props.$styleConfig).toEqualTypeOf<FlexProps['$styleConfig']>()
      expectTypeOf(name).toEqualTypeOf<string>()
      // @ts-expect-error 核心不能取得交付系统独占的 ref。
      props.ref
      // @ts-expect-error 核心应通过 $styleConfig 读取方向。
      props.$direction
      // @ts-expect-error 未声明的字段不能从上下文输入出现。
      props.missing
      return null
    },
  )
  // @ts-expect-error Kit 调用 ref 交付实例，数值无法接收。
  kit<Omit<FlexProps, 'ref'> & { ref?: number }>({ name: 'NumericRef' }, () => null)
  type Extra = KitProps<{ controller: { props: (key: 'missing') => State<number> } }>
  // @ts-expect-error Controller 不能承诺 Props 中没有的字段。
  kit<Extra>({ name: 'Extra' }, () => null)
  // @ts-expect-error 直接从渲染函数推断时也不能声明虚构字段。
  kit({ name: 'InferredExtra' }, (_props: Extra) => null)
  type Narrow = KitProps<{ controller: { props: (key: 'label') => State<'fixed'> } }>
  // @ts-expect-error Controller 不能承诺比输入更窄的值域。
  kit<Narrow>({ name: 'Narrow' }, () => null)
  // @ts-expect-error 由渲染函数推断 Props 时也要拒绝收窄字段值的 Controller。
  kit({ name: 'InferredNarrow' }, (_props: Narrow) => null)
  void RenderDeclared
}
void verifyContextualRender

/** 核心沿用数组和渲染回调的声明，取值后仍能推断记录字段。 */
function verifySourceFieldRender() {
  const RenderRows: KitComponent<{
    props: DatabaseProps<{ amount: number }>
    controller: DatabaseController<{ amount: number }>
  }> = kit<DatabaseProps<{ amount: number }>>(
    {
      name: 'Rows',
      $styleConfig: {},
    },
    props => {
      expectTypeOf(props.data).toEqualTypeOf<DatabaseProps<{ amount: number }>['data']>()
      const rows = val(props.data)
      if (rows) expectTypeOf(rows[0].amount).toEqualTypeOf<number>()
      expectTypeOf(props.renderParts).toEqualTypeOf<DatabaseProps<{ amount: number }>['renderParts']>()
      return null
    },
  )
  void RenderRows
}
void verifySourceFieldRender

/** 关闭通用子内容只改变工厂的交付方式，其他函数遵守各自的输入声明。 */
function verifyBusinessChildren() {
  type FactoryProps = Omit<KitProps, 'children'> & {
    children: Source<(value: number) => string>
    format: (value: number) => string
  }
  const Factory = kit(
    { name: 'Factory', controllerChildren: false },
    (props: FactoryProps) => val(props.children)(1),
  )
  const format = (value: number) => String(value)
  Factory({ children: Promise.resolve(format), format })
  // @ts-expect-error format 只接受函数，不能随 children 一起放宽为异步来源。
  Factory({ children: format, format: Promise.resolve(format) })

  const items = [{ value: 'table', label: '表格' }, { value: 'json', label: '记录' }] as const
  const onChange = createState(() => (view: 'table' | 'json') => {})
  Tabs({ label: '视图', items, value: 'table', onChange, children: view => {
    expectTypeOf(view).toEqualTypeOf<'table' | 'json'>()
    return view
  } })
  // @ts-expect-error 回调来源必须接受全部选项。
  Tabs({ label: '视图', items, value: 'table', onChange: Promise.resolve((view: 'table') => {}), children: view => view })
}
void verifyBusinessChildren

/** 验证公开补充入口能提供必填业务字段，原直接调用与泛型关联仍受约束。 */
function verifyProvidedInputs() {
  Database({
    shadowProps: {
      data: [{ amount: 3 }],
      renderParts: {
        tableCell: {
          amount: value => {
            expectTypeOf(value).toEqualTypeOf<number>()
            return value
          },
        },
      },
    },
  })
  const capability = createInactivePlugin<
    {},
    {},
    DatabaseProps<{ amount: number }>
  >({
    name: '记录来源',
    pluginCore({ addProps }) {
      addProps({ data: [{ amount: 5 }] })
      return {}
    },
  })()
  Database<{ amount: number }>({ use: capability })
  Loop({
    shadowProps: { each: [1, 2] },
    children(item) {
      expectTypeOf(item).toEqualTypeOf<number>()
      return item
    },
  })
  // 数据是否到达由实际消费处检查，调用签名不模拟来源合并。
  Database({})
  Database({ shadowProps: undefined })
  // @ts-expect-error 来源不能改变data的记录值域。
  Database<{ amount: number }>({ shadowProps: { data: [{ amount: '错误' }] } })
  // @ts-expect-error children构建工厂仍须直接提供，不能因补充入口而省略。
  Loop<number>({ shadowProps: { each: [1] } })
  // @ts-expect-error 已选择button的根不能由补充输入改成a。
  Board<'button'>({ shadowProps: { as: 'a' } })
}
void verifyProvidedInputs

type ContentProps = KitProps<{ props: ContentProps }> & (
  | { kind?: 'text'; entry?: string; textOnly?: boolean }
  | { kind?: 'count'; entry?: number; countOnly?: boolean }
)

/** 公开调用应保留判别字段与业务值、分支专属字段的关联。 */
function verifyUnionInputs(
  Content: KitComponent<{
    props: ContentProps
    controller: { props: object }
  }>,
  capability: NonNullable<KitProps['use']>,
) {
  Content({ kind: 'text', entry: '说明', textOnly: true })
  Content({ kind: 'count', entry: 3, countOnly: true })
  Content({ shadowProps: { kind: 'text', entry: '说明', textOnly: true } })
  Content({ use: capability, kind: 'text', entry: '说明' })
  // @ts-expect-error 文本分支不能接收数值。
  Content({ kind: 'text', entry: 3 })
  // @ts-expect-error 文本分支不能接收计数分支的专属字段。
  Content({ kind: 'text', entry: '说明', countOnly: true })
  // @ts-expect-error 补充来源不能解除直接字段之间的关联。
  Content({ shadowProps: {}, kind: 'text', entry: 3 })
  // @ts-expect-error 补充来源内部也保留判别字段与值的关联。
  Content({ shadowProps: { kind: 'text', entry: 3 } })
  // @ts-expect-error 插件补充入口不能解除直接字段之间的关联。
  Content({ use: capability, kind: 'text', entry: 3 })
}
void verifyUnionInputs
