/**
 * Kit 公共与自有协议验证。
 *
 * 验证完整字段事实、覆盖模式和声明优先的业务能力约束。
 *
 * 不依赖组件实现反推公开输入或控制器。
 */
import { expect, expectTypeOf, test } from 'vitest'
import { createState, val, type State, type Val } from '@/foundation'
import {
  getControllers,
  kit,
  kitPropDefinition,
  type KitPropDefinition,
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
  type FlexPropDefinition,
  flexPropDefinition,
} from '../../kits/Flex/Flex.prop'
import { Flex } from '../../kits/Flex/Flex'
import { Database } from '../../kits/Database/Database'
import { Grid } from '../../kits/Grid/Grid'
import { Loop } from '../../kits/Loop/Loop'
import { Board } from '../../kits/Board/Board'
import { createInactivePlugin } from '../../plugins/tools/createInactivePlugin'
import { Button } from '../../kits/Button/Button'
import type { ButtonProps, ButtonController } from '../../kits/Button/Button.prop'
import { buttonPropDefinition } from '../../kits/Button/Button.prop'
import { flexStyleConfig, type FlexStyleConfig } from '../../kits/Flex/Flex.style'
import * as buttonStyle from '../../kits/Button/Button.style'
import {
  helpPropDefinition,
  type HelpProps,
  type HelpController,
} from '../../kits/Help/Help.prop'
import {
  numericPropDefinition,
  type NumericProps,
  type NumericController,
} from '../../kits/Numeric/Numeric.prop'
import {
  percentPropDefinition,
  type PercentProps,
  type PercentController,
} from '../../kits/Percent/Percent.prop'
import {
  selectPropDefinition,
  type SelectProps,
  type SelectController,
} from '../../kits/Select/Select.prop'
import {
  selectInputPropDefinition,
  type SelectInputProps,
  type SelectInputController,
} from '../../kits/SelectInput/SelectInput.prop'
import {
  propDefinition as databasePropDefinition,
  type DatabaseProps,
  type DatabaseController,
} from '../../kits/Database/Database.prop'
import {
  inputPropDefinition,
  type InputProps,
  type InputController,
} from '../../kits/Input/Input.prop'
import {
  inputRangePropDefinition,
  type InputRangeProps,
  type InputRangeController,
} from '../../kits/InputRange/InputRange.prop'
import {
  textAreaPropDefinition,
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
    propDefinition: FlexPropDefinition
    $styleTokens?: typeof buttonTokens
  }
  const options: KitOptions<NamedOptions> = {
    name: 'Flex',
    propDefinition: flexPropDefinition,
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
  // @ts-expect-error 创建契约必须声明字段协议。
  type MissingOptionsDefinition = KitOptions<{ props: FlexProps }>
  // @ts-expect-error 控制协议必须声明字段协议。
  type MissingControllerDefinition = KitController<{ props: FlexProps }>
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
 * 样式别名只扩充公开调用输入，不改变业务 Props、字段协议或 Controller。
 */
function verifyStyleConfigInputProps() {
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
  expectTypeOf<FlexProps>().not.toHaveProperty('$direction')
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
void verifyStyleConfigInputProps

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
  for (const definition of [
    helpPropDefinition,
    numericPropDefinition,
    percentPropDefinition,
    selectPropDefinition,
    selectInputPropDefinition,
    databasePropDefinition,
    inputPropDefinition,
    inputRangePropDefinition,
    textAreaPropDefinition,
  ]) {
    expect(Object.hasOwn(definition, 'children')).toBe(true)
  }
})

test('完整公共定义复用各拥有者事实，Flex空自有槽不改变读取模式', () => {
  expect(flexPropDefinition).toEqual(kitPropDefinition)
  expect(kitPropDefinition.children).toBe('tracked-value')
  expect(kitPropDefinition.as).toBe('untracked-value')
  expect(kitPropDefinition.ref).toBe('only-through-prop')
  expect(kitPropDefinition.label).toBe('source')
  expect(Object.hasOwn(kitPropDefinition, 'description')).toBe(false)
  expect(kitPropDefinition.$styleConfig).toBe('source')
})

test('Button只补业务模式，候选声明和值域共享同一份事实', () => {
  expect(buttonPropDefinition.as).toBe(kitPropDefinition.as)
  expect(buttonPropDefinition.onClick).toBe('tracked-value')
  expect(buttonPropDefinition.appearance).toBe('source')
  expect(Object.hasOwn(Button, 'controllers')).toBe(false)
  expect(getControllers(Button)).toBe(getControllers(Button))
  expect(getControllers(Button).style).toEqual(buttonTokens)
  expect(Object.hasOwn(getControllers(Button).style, 'buttonStyleConfig')).toBe(
    false,
  )
  expect(getControllers(Button).style.buttonGap).toBe(buttonStyle.buttonGap)
})

/**
 * 自有模式真正替换公共模式，系统引用仍不能进入可写状态。
 */
function verifyDefinitionContract(flow: FlexController) {
  type Override = KitPropDefinition<{ children: 'only-through-prop' }>
  type Props = KitProps<{ $styleConfig: {}; controller: Controller }> & {}
  interface Controller extends KitController<{
    props: Props
    propDefinition: Override
  }> {}
  expectTypeOf<Override['children']>().toEqualTypeOf<'only-through-prop'>()
  expectTypeOf<
    Extract<Parameters<Controller['props']>[0], 'children' | 'ref'>
  >().toEqualTypeOf<'children' | 'ref'>()
  expectTypeOf<FlexPropDefinition['as']>().toEqualTypeOf<'untracked-value'>()
  expectTypeOf(flow.props('as')).toEqualTypeOf<State<'div' | undefined>>()
  expectTypeOf<
    keyof KitControllerProps<FlexController>
  >().toEqualTypeOf<'ref'>()
  // @ts-expect-error 系统 ref 不能覆盖为可写模式。
  type WritableRef = KitPropDefinition<{ ref: 'tracked-value' }>
  // @ts-expect-error 必须提供完整公共字段事实。
  const incomplete: FlexPropDefinition = { ref: 'only-through-prop' }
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
  }> = kit(
    {
      name: 'MissingActions',
      propDefinition: buttonPropDefinition,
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
  void incomplete
  void button
  void wrongButton
  void RenderMissingActions
  void invalid
}
void verifyDefinitionContract

/**
 * 已声明的公开组件契约为两个未注解的渲染参数提供类型，完整模式必须兑现控制字段。
 */
function verifyContextualRender() {
  const RenderDeclared: KitComponent<{
    props: FlexProps
    controller: FlexController
  }> = kit(
    {
      name: 'Declared',
      propDefinition: flexPropDefinition,
      $styleConfig: flexStyleConfig,
    },
    (props, { name }) => {
      expectTypeOf(props.class).toEqualTypeOf<State<Val<FlexProps['class']>> | undefined>()
      expectTypeOf(props.$styleConfig).toEqualTypeOf<State<Val<FlexProps['$styleConfig']>> | undefined>()
      expectTypeOf(name).toEqualTypeOf<string>()
      // @ts-expect-error 核心不能取得交付系统独占的 ref。
      props.ref
      // @ts-expect-error 未声明的字段不能从上下文输入出现。
      props.missing
      return null
    },
  )
  const forwardedChildren = {
    ...flexPropDefinition,
    children: 'only-through-prop',
  } as const
  const RenderForwardedChildren: KitComponent<{
    props: FlexProps
    controller: FlexController
  }> = kit(
    {
      name: 'ForwardedChildren',
      propDefinition: forwardedChildren,
      $styleConfig: flexStyleConfig,
    },
    () => null,
  )
  interface ExtraController {
    props: (key: 'missing') => State<number>
  }
  const RenderExtra: KitComponent<{
    props: FlexProps
    controller: ExtraController
  }> = kit(
    // @ts-expect-error 字段协议不能生成声明中虚构的状态。
    {
      name: 'Extra',
      propDefinition: flexPropDefinition,
      $styleConfig: flexStyleConfig,
    },
    () => null,
  )
  interface NarrowController {
    props: (key: 'label') => State<'fixed'>
  }
  const RenderNarrow: KitComponent<{
    props: FlexProps
    controller: NarrowController
  }> = kit(
    // @ts-expect-error 实际来源值域不能冒充公开声明的更窄 State。
    {
      name: 'Narrow',
      propDefinition: flexPropDefinition,
      $styleConfig: flexStyleConfig,
    },
    () => null,
  )
  interface WrongRefController extends FlexController {
    missing(): void
  }
  type WrongRefProps = KitProps<{
    $styleConfig: FlexStyleConfig
    controller: WrongRefController
  }> & {}
  const RenderWrongRef: KitComponent<{
    props: WrongRefProps
    controller: FlexController
  }> = kit(
    // @ts-expect-error 交付的实际 Controller 必须满足公开 ref 接收方声明的全部能力。
    {
      name: 'WrongRef',
      propDefinition: flexPropDefinition,
      $styleConfig: flexStyleConfig,
    },
    () => null,
  )
  type NumericRefProps = Omit<FlexProps, 'ref'> & { ref?: number }
  const RenderNumericRef: KitComponent<{
    props: NumericRefProps
    controller: FlexController
  }> = kit(
    // @ts-expect-error ref 必须是 Controller 接收器，不能声明为数值。
    {
      name: 'NumericRef',
      propDefinition: flexPropDefinition,
      $styleConfig: flexStyleConfig,
    },
    () => null,
  )
  void RenderNumericRef
  void RenderWrongRef
  void RenderDeclared
  void RenderForwardedChildren
  void RenderExtra
  void RenderNarrow
}
void verifyContextualRender

/** source 数组在核心已是 State，字段节点可直接参与 JSX 的终端读取。 */
function verifySourceFieldRender() {
  const RenderRows: KitComponent<{
    props: DatabaseProps<{ amount: number }>
    controller: DatabaseController<{ amount: number }>
  }> = kit(
    {
      name: 'Rows',
      propDefinition: databasePropDefinition,
      $styleConfig: {},
    },
    props => {
      expectTypeOf(props.data).toEqualTypeOf<State<{ amount: number }[]>>()
      expectTypeOf(props.data.length).toEqualTypeOf<State<number>>()
      expectTypeOf(val(props.data.length) + 1).toEqualTypeOf<number>()
      expectTypeOf(props.renderParts).toEqualTypeOf<DatabaseProps<{ amount: number }>['renderParts']>()
      return null
    },
  )
  void RenderRows
}
void verifySourceFieldRender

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
  // @ts-expect-error 没有任何补充来源时，data仍是必填输入。
  Database({})
  // @ts-expect-error undefined容器不能承诺提供必填字段。
  Database({ shadowProps: undefined })
  // @ts-expect-error 来源不能改变data的记录值域。
  Database<{ amount: number }>({ shadowProps: { data: [{ amount: '错误' }] } })
  // @ts-expect-error children构建工厂仍须直接提供，不能因补充入口而省略。
  Loop<number>({ shadowProps: { each: [1] } })
  // @ts-expect-error 已选择button的根不能由补充输入改成a。
  Board<'button'>({ shadowProps: { as: 'a' } })
}
void verifyProvidedInputs

/** 公开调用应保留判别字段与业务值、分支专属字段的关联。 */
function verifyUnionInputs(
  Content: KitComponent<{
    props: KitProps & (
      | { kind: 'text'; entry: string; textOnly?: boolean }
      | { kind: 'count'; entry: number; countOnly?: boolean }
    )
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
