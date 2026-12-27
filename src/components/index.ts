/**
 * UIKit 组件、交互与构件工具的公开入口。
 *
 * 汇总所属领域的公开契约，各组件登记自己的样式。
 *
 * 让使用方从稳定入口取得能力，内部实现仍直接引用负责文件。
 */
export {
  createEventListenerDiscriptor,
  toEventListenersList,
  toListenerDiscriptorPairs,
  type EventListenerInput,
  type EventListenerPair,
  type EventListenerDiscriptorPair,
  type EventListenerDeclaration,
  type EventListeners,
} from './Piv/on/event-declarations'
export * from './Piv/plugin/mergePivProps'
export {
  createPropsDeclaration,
  hasPropDeclaration,
  type PropsDeclaration,
  type PropsDeclarationInput,
  type PropsDeclarationOptions,
  type PropAccumulation,
} from './tools/propsDeclaration/shadowProps'
export { collectPluginDeclarations } from './tools/propsDeclaration/plugins'
export * from './Piv/plugin/structure'
export { Piv, type PivProps } from './Piv/Piv'
export * from './Piv/type'
export { UIKitRoot } from './kits/UIKitRoot/UIKitRoot'
export type {
  UIKitRootProps,
  UIKitRootController,
} from './kits/UIKitRoot/UIKitRoot.prop'
export type { ComponentIdentityMarkerDisplayProps } from './tools/kit'
export { ComponentIdentityMarkerStructureViewTrigger } from './tools/kit/ComponentIdentityMarker/ComponentIdentityMarkerStructureViewTrigger'
export { componentIdentityMarkerStructureViewTriggerOffset } from './tools/kit'
export {
  componentIdentityMarkerStructureViewMaskColor,
  componentIdentityMarkerStructureViewMaskBlur,
  componentIdentityMarkerStructureViewLabelColor,
} from './tools/kit'
export { Loop } from './kits/Loop/Loop'
export type { LoopProps, LoopController } from './kits/Loop/Loop.prop'
export { Container } from './kits/Container/Container'
export type { ContainerProps, ContainerController } from './kits/Container/Container.prop'
export { Flex } from './kits/Flex/Flex'
export {
  type FlexProps,
  type FlexController,
} from './kits/Flex/Flex.prop'
export type { FlexStyleConfig } from './kits/Flex/Flex.style'
export { Page } from './kits/Page/Page'
export type { PageProps, PageController } from './kits/Page/Page.prop'
export { TextArea } from './kits/TextArea/TextArea'
export type {
  TextAreaProps,
  TextAreaController,
} from './kits/TextArea/TextArea.prop'
export { Select } from './kits/Select/Select'
export type { SelectProps, SelectController } from './kits/Select/Select.prop'
export { Checkbox } from './kits/Checkbox/Checkbox'
export type {
  CheckboxProps,
  CheckboxController,
} from './kits/Checkbox/Checkbox.prop'
export { Details } from './kits/Details/Details'
export type {
  DetailsProps,
  DetailsController,
} from './kits/Details/Details.prop'
export { MessageBoard } from './kits/MessageBoard/MessageBoard'
export type {
  MessageBoardProps,
  MessageBoardController,
} from './kits/MessageBoard/MessageBoard.prop'
export { Link } from './kits/Link/Link'
export type { LinkProps, LinkController } from './kits/Link/Link.prop'
export { Tab } from './kits/Tab/Tab'
export type { TabProps, TabController } from './kits/Tab/Tab.prop'
export { Tabs } from './kits/Tabs/Tabs'
export type { TabsProps, TabsController, TabsItem } from './kits/Tabs/Tabs.prop'
export * from './kits/Button/Button.mapping'
export * from './kits/Button/Button.style'
export { Button, ButtonStyleTokens } from './kits/Button/Button'
export {
  type ButtonAppearance,
  type ButtonEmphasis,
  type ButtonTone,
  type ButtonSize,
  type ButtonStatus,
  type ButtonProps,
  type ButtonController,
} from './kits/Button/Button.prop'
export { Input } from './kits/Input/Input'
export type { InputProps, InputController } from './kits/Input/Input.prop'
export { NumberInput } from './kits/NumberInput/NumberInput'
export type { NumberInputProps, NumberInputController, NumberInputMode } from './kits/NumberInput/NumberInput.prop'
export type { NumberInputStep } from './kits/NumberInput/numeric-control'
export {
  numberInputWidth,
  numberInputMinHeight,
  numberInputPaddingInline,
  numberInputRadius,
  numberInputBackground,
  numberInputBorderColor,
  numberInputFillColor,
  numberInputContentColor,
  numberInputCaretColor,
} from './kits/NumberInput/NumberInput.style'
export { InputRange } from './kits/InputRange/InputRange'
export type {
  InputRangeProps,
  InputRangeController,
} from './kits/InputRange/InputRange.prop'
export { Text } from './kits/Text/Text'
export type { TextProps, TextController } from './kits/Text/Text.prop'
export type { TextStyleConfig } from './kits/Text/Text.style'
export { Icon } from './kits/Icon/Icon'
export type { IconShape } from './kits/Icon/Icon.prop'
export { navigationLink } from './kits/Icon/iconPaths/navigation-link'
export { person } from './kits/Icon/iconPaths/person'
export { settings } from './kits/Icon/iconPaths/settings'
export { soundWave } from './kits/Icon/iconPaths/sound-wave'
export { StatusLight } from './kits/StatusLight/StatusLight'
export type {
  StatusLightAppearance,
  StatusLightProps,
  StatusLightController,
} from './kits/StatusLight/StatusLight.prop'
export { Numeric } from './kits/Numeric/Numeric'
export { Value } from './kits/Value/Value'
export type { ValueProps, ValueController, ValueRenderRule } from './kits/Value/Value.prop'
export type {
  NumericProps,
  NumericController,
} from './kits/Numeric/Numeric.prop'
export { Percent } from './kits/Percent/Percent'
export type {
  PercentProps,
  PercentController,
} from './kits/Percent/Percent.prop'
export { Label } from './kits/Label/Label'
export type { LabelProps, LabelController } from './kits/Label/Label.prop'
export { Help } from './kits/Help/Help'
export type { HelpProps, HelpController } from './kits/Help/Help.prop'
export { Heading, Title, useHeadingLevel } from './kits/Heading/Heading'
export { Divider } from './kits/Divider/Divider'
export type { DividerProps, DividerController } from './kits/Divider/Divider.prop'
export { Description } from './kits/Description/Description'
export type { DescriptionProps, DescriptionController } from './kits/Description/Description.prop'
export type {
  HeadingProps,
  HeadingController,
  TitleProps,
  TitleController,
} from './kits/Heading/Heading.prop'
export {
  popover,
  type AnchorPosition,
  type PopoverTriggerOptions,
  type PopoverBodyOptions,
  type AnchorGap,
  type PopoverOptions,
  type PopoverAnimation,
  type PopoverToggleEvent,
  type PopoverEventContext,
  type PopoverToggleContext,
  type PopoverTransition,
  type PopoverTransitionContext,
  type PopoverTransitionListener,
  type PopoverPlugins,
  type PopoverResult,
  type PopoverController,
  type PopoverTriggerController,
  type PopoverBodyController,
} from './plugins/kits/Popover'
export { Card } from './kits/Card/Card'
export type {
  CardVariantProps,
  CardSizeProps,
  CardProps,
  CardController,
} from './kits/Card/Card.prop'
export { Board } from './kits/Board/Board'
export { Stat } from './kits/Stat/Stat'
export type { StatProps, StatController } from './kits/Stat/Stat.prop'
export type {
  BoardProps,
  BoardVariantProps,
  BoardSizeProps,
  BoardController,
} from './kits/Board/Board.prop'
export { boardBorder } from './kits/Board/Board.style'
export { GraphCanvas } from './kits/GraphCanvas/GraphCanvas'
export type {
  GraphCanvasController,
  GraphCanvasEdge,
  GraphCanvasLayout,
  GraphCanvasNode,
  GraphCanvasPoint,
  GraphCanvasProps,
  GraphCanvasPulse,
} from './kits/GraphCanvas/GraphCanvas.prop'
export { Article } from './kits/Article/Article'
export { Main } from './kits/Main/Main'
export type { MainProps, MainController } from './kits/Main/Main.prop'
export { Content } from './kits/Content/Content'
export type { ContentProps, ContentController } from './kits/Content/Content.prop'
export { Group } from './kits/Group/Group'
export type { GroupProps, GroupController } from './kits/Group/Group.prop'
export { Section } from './kits/Section/Section'
export type { SectionProps, SectionController } from './kits/Section/Section.prop'
export { Panel } from './kits/Panel/Panel'
export type { PanelProps, PanelController } from './kits/Panel/Panel.prop'
export { Markdown } from './kits/Markdown/Markdown'
export type {
  MarkdownProps,
  MarkdownController,
  MarkdownRenderers,
  MarkdownRendererInputs,
  MarkdownContent,
} from './kits/Markdown/Markdown.prop'
export { markdownBlockSpace } from './kits/Markdown/Markdown.style'
export type {
  ArticleProps,
  ArticleController,
} from './kits/Article/Article.prop'
export { Json } from './kits/Json/Json'
export type { JsonProps, JsonController } from './kits/Json/Json.prop'
export { Table } from './kits/Table/Table'
export type { TableProps, TableSettings, TableController } from './kits/Table/Table.prop'
export type { TableStyleConfig, TableColumnWidthPreset } from './kits/Table/Table.style'
export { StableCell } from './kits/StableCell/StableCell'
export type { StableCellProps, StableCellController } from './kits/StableCell/StableCell.prop'
export { createStableCellMemory } from './kits/StableCell/stableCellMemory'
export type { StableCellMemory, StableCellIdentity, StableCellScope, StableCellSizes } from './kits/StableCell/stableCellMemory'
export { Database } from './kits/Database/Database'
export type {
  DatabaseProps,
  DatabaseColumn,
  DatabaseView,
  DatabaseController,
} from './kits/Database/Database.prop'
export {
  KitContext,
  KitContextRoot,
  useKitContext,
  type KitContextNode,
  type KitInstanceContext,
} from './tools/kit'
export { useController, runCommand, type CommandOptions } from './tools/kit'
export { useNestingLevel, type NestingLevel } from './tools/kit'
export {
  createVariantPropsParser,
  type VariantProps,
  type VariantPropsGroup,
  type SelectedVariants,
  type VariantPropsParseResult,
} from './kits/utils/parseVariantProps'
export * from './kits/utils/parseStatusProps'
export * from './plugins/kits/dragAndDrop/dragAndDrop'
export { flow, type FlowOptions } from './plugins/kits/flow/flow'
export { flowArea } from './plugins/kits/flow/flowArea'
export type { FlowAreaOptions, FlowAreaController, FlowGroup, FlowMember, FlowDivider } from './plugins/kits/flow/bindings'
export { absolute, fixed, type PositionOptions } from './plugins/kits/position/position'
export * from './plugins/tools/createInactivePlugin'
export { configPlugin } from './plugins/tools/configPlugin'
export * from './plugins/tools/createInactivePlugins'
export { taskDOMReady } from './plugins/tools/taskDOMReady'
export * from './plugins/kits/clickable/clickable'
export { link, type LinkOptions } from './plugins/kits/link/link'
export * from './plugins/kits/focusable/focusable'
export * from './plugins/kits/keyboard/keyboard'
export { menu, type MenuOptions, type MenuController } from './plugins/kits/menu/menu'
export * from './plugins/kits/navigation/navigation'
export * from './plugins/kits/typeable/typeable'
export * from './plugins/kits/dragGesture/dragGesture'
export * from './plugins/kits/dragAndDrop/draggable/draggable'
export * from './plugins/kits/dragAndDrop/droppable/droppable'
export * from './plugins/kits/dragAndDrop/droppable/dropContext'
export * from './plugins/kits/hoverable/hoverable'
export * from './plugins/kits/tabular-num/tabular-num'
export * from './plugins/kits/topLayer/topLayer'
export {
  tooltip,
  type TooltipOptions,
  type TooltipController,
} from './plugins/kits/tooltip/tooltip'
export * from './tools/defaultProps'
export { toJSX, type JSXable } from './tools/toJSX'
export * from './tools/type'

export { Grid } from './kits/Grid/Grid'
export type { GridProps, GridController } from './kits/Grid/Grid.prop'
export type { GridStyleConfig } from './kits/Grid/Grid.style'
export { Field } from './kits/Field/Field'
export type { FieldProps, FieldController } from './kits/Field/Field.prop'
export { Menu } from './kits/Menu/Menu'
export type { MenuItem, MenuProps } from './kits/Menu/Menu.prop'
export { SelectInput } from './kits/SelectInput/SelectInput'
export type {
  SelectInputOption,
  SelectInputPagination,
  SelectInputTag,
  SelectInputProps,
  SelectInputController,
} from './kits/SelectInput/SelectInput.prop'
export { NavigationRegion } from './kits/NavigationRegion/NavigationRegion'
export type {
  NavigationRegionProps,
  NavigationRegionController,
} from './kits/NavigationRegion/NavigationRegion.prop'

export {
  kit,
  getControllers,
  type KitComponentContext,
  type KitProps,
  type KitPropsConfig,
  type KitControllerProps,
  type KitStyleConfigProps,
  type KitController,
  type KitOptions,
} from './tools/kit'
export type { ControllerProps } from './tools/createPropsController'
export { whenAttachedInDocument } from './tools/whenAttachedInDocument'
import './plugins/is.style'

export type { StyleConfig, StyleConfigHandler } from './tools/styleConfig'
