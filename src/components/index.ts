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
} from './Piv'
export { mergePivProps, pivPropAccumulation, type ShadowProps } from './Piv'
export {
  createPropsDeclaration,
  hasPropDeclaration,
  type PropsDeclaration,
  type PropsDeclarationInput,
  type PropsDeclarationOptions,
  type PropAccumulation,
} from './tools/propsDeclaration'
export { collectPluginDeclarations } from './tools/propsDeclaration'
export { createPivStructure } from './Piv'
export { Piv, type PivProps } from './Piv'
export { type Accessable, type AccessablePropValueWrapper } from './Piv'
export { UIKitRoot } from './kits/UIKitRoot'
export type {
  UIKitRootProps,
  UIKitRootController,
} from './kits/UIKitRoot'
export type { ComponentIdentityMarkerDisplayProps } from './tools/kit'
export { ComponentIdentityMarkerStructureViewTrigger } from './tools/kit/ComponentIdentityMarker/trigger'
export { componentIdentityMarkerStructureViewTriggerOffset } from './tools/kit'
export {
  componentIdentityMarkerStructureViewMaskColor,
  componentIdentityMarkerStructureViewMaskBlur,
  componentIdentityMarkerStructureViewLabelColor,
} from './tools/kit'
export { Loop } from './kits/Loop'
export type { LoopProps, LoopController } from './kits/Loop'
export { Container } from './kits/Container'
export type { ContainerProps, ContainerController } from './kits/Container'
export { Flex } from './kits/Flex'
export {
  type FlexProps,
  type FlexController,
} from './kits/Flex'
export type { FlexStyleConfig } from './kits/Flex'
export { Page } from './kits/Page'
export type { PageProps, PageController } from './kits/Page'
export { TextArea } from './kits/TextArea'
export type {
  TextAreaProps,
  TextAreaController,
} from './kits/TextArea'
export { Select } from './kits/Select'
export type { SelectProps, SelectController } from './kits/Select'
export { Checkbox } from './kits/Checkbox'
export type {
  CheckboxProps,
  CheckboxController,
} from './kits/Checkbox'
export { Details } from './kits/Details'
export type {
  DetailsProps,
  DetailsController,
} from './kits/Details'
export { MessageBoard } from './kits/MessageBoard'
export type {
  MessageBoardProps,
  MessageBoardController,
} from './kits/MessageBoard'
export { Link } from './kits/Link'
export type { LinkProps, LinkController } from './kits/Link'
export { Tab } from './kits/Tab'
export type { TabProps, TabController } from './kits/Tab'
export { Tabs } from './kits/Tabs'
export type { TabsProps, TabsController, TabsItem } from './kits/Tabs'
export * from './kits/Button'
export { Input } from './kits/Input'
export type { InputProps, InputController } from './kits/Input'
export { NumberInput } from './kits/NumberInput'
export type { NumberInputProps, NumberInputController, NumberInputMode } from './kits/NumberInput'
export type { NumberInputStep } from './kits/NumberInput'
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
} from './kits/NumberInput'
export { InputRange } from './kits/InputRange'
export type {
  InputRangeProps,
  InputRangeController,
} from './kits/InputRange'
export { Text } from './kits/Text'
export type { TextProps, TextController } from './kits/Text'
export type { TextStyleConfig } from './kits/Text'
export { Icon } from './kits/Icon'
export type { IconShape } from './kits/Icon'
export { navigationLink } from './kits/Icon'
export { person } from './kits/Icon'
export { settings } from './kits/Icon'
export { soundWave } from './kits/Icon'
export { StatusLight } from './kits/StatusLight'
export type {
  StatusLightAppearance,
  StatusLightProps,
  StatusLightController,
} from './kits/StatusLight'
export { Numeric } from './kits/Numeric'
export { Value } from './kits/Value'
export type { ValueProps, ValueController, ValueRenderRule } from './kits/Value'
export type {
  NumericProps,
  NumericController,
} from './kits/Numeric'
export { Percent } from './kits/Percent'
export type {
  PercentProps,
  PercentController,
} from './kits/Percent'
export { Label } from './kits/Label'
export type { LabelProps, LabelController } from './kits/Label'
export { Help } from './kits/Help'
export type { HelpProps, HelpController } from './kits/Help'
export { Heading, Title, useHeadingLevel } from './kits/Heading'
export { Divider } from './kits/Divider'
export type { DividerProps, DividerController } from './kits/Divider'
export { Description } from './kits/Description'
export type { DescriptionProps, DescriptionController } from './kits/Description'
export type {
  HeadingProps,
  HeadingController,
  TitleProps,
  TitleController,
} from './kits/Heading'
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
export { Card } from './kits/Card'
export type {
  CardVariantProps,
  CardSizeProps,
  CardProps,
  CardController,
} from './kits/Card'
export { Board } from './kits/Board'
export { Stat } from './kits/Stat'
export type { StatProps, StatController } from './kits/Stat'
export type {
  BoardProps,
  BoardVariantProps,
  BoardSizeProps,
  BoardController,
} from './kits/Board'
export { boardBorder } from './kits/Board'
export { GraphCanvas } from './kits/GraphCanvas'
export type {
  GraphCanvasController,
  GraphCanvasEdge,
  GraphCanvasLayout,
  GraphCanvasNode,
  GraphCanvasPoint,
  GraphCanvasProps,
  GraphCanvasPulse,
} from './kits/GraphCanvas'
export { Article } from './kits/Article'
export { Main } from './kits/Main'
export type { MainProps, MainController } from './kits/Main'
export { Content } from './kits/Content'
export type { ContentProps, ContentController } from './kits/Content'
export { Group } from './kits/Group'
export type { GroupProps, GroupController } from './kits/Group'
export { Section } from './kits/Section'
export type { SectionProps, SectionController } from './kits/Section'
export { Panel } from './kits/Panel'
export type { PanelProps, PanelController } from './kits/Panel'
export { Markdown } from './kits/Markdown'
export type {
  MarkdownProps,
  MarkdownController,
  MarkdownRenderers,
  MarkdownRendererInputs,
  MarkdownContent,
} from './kits/Markdown'
export { markdownBlockSpace } from './kits/Markdown'
export type {
  ArticleProps,
  ArticleController,
} from './kits/Article'
export { Json } from './kits/Json'
export type { JsonProps, JsonController } from './kits/Json'
export { Table } from './kits/Table'
export type { TableProps, TableSettings, TableController } from './kits/Table'
export type { TableStyleConfig, TableColumnWidthPreset } from './kits/Table'
export { StableCell } from './kits/StableCell'
export type { StableCellProps, StableCellController } from './kits/StableCell'
export { createStableCellMemory } from './kits/StableCell'
export type { StableCellMemory, StableCellIdentity, StableCellScope, StableCellSizes } from './kits/StableCell'
export { Database } from './kits/Database'
export type {
  DatabaseProps,
  DatabaseColumn,
  DatabaseView,
  DatabaseController,
} from './kits/Database'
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
export { dragAndDrop } from './plugins/kits/dragAndDrop'
export { flow, type FlowOptions } from './plugins/kits/flow'
export { flowArea } from './plugins/kits/flow'
export type { FlowAreaOptions, FlowAreaController, FlowGroup, FlowMember, FlowDivider } from './plugins/kits/flow'
export { absolute, fixed, type PositionOptions } from './plugins/kits/position'
export {
  pluginMarker,
  type PluginAddProps,
  type Plugin,
  getHostMembers,
  type PluginCoreContext,
  type PluginCore,
  type PluginInput,
  type PluginResult,
  type InactivePlugin,
  isPlugin,
  readPlugin,
  createInactivePlugin,
} from './plugins/tools'
export { configPlugin } from './plugins/tools'
export { type PluginsOptions, type InactivePlugins, createInactivePlugins } from './plugins/tools'
export { taskDOMReady } from './plugins/tools'
export * from './plugins/kits/clickable'
export { link, type LinkOptions } from './plugins/kits/link'
export * from './plugins/kits/focusable'
export * from './plugins/kits/keyboard'
export { menu, type MenuOptions, type MenuController } from './plugins/kits/menu'
export * from './plugins/kits/navigation'
export * from './plugins/kits/typeable'
export * from './plugins/kits/dragGesture'
export {
  type DraggableOptions,
  type DraggableController,
  draggablePluginCore,
  draggable,
} from './plugins/kits/dragAndDrop'
export {
  type DroppableOptions,
  type DroppableController,
  droppablePluginCore,
  droppable,
} from './plugins/kits/dragAndDrop'
export {
  type InternalDropContext,
  type ExternalDropContext,
  type DropContext,
  createInternalDropContext,
  createExternalDropContext,
} from './plugins/kits/dragAndDrop'
export * from './plugins/kits/hoverable'
export * from './plugins/kits/tabular-num'
export * from './plugins/kits/topLayer'
export {
  tooltip,
  type TooltipOptions,
  type TooltipController,
} from './plugins/kits/tooltip'
export * from './tools/defaultProps'
export { toJSX, type JSXable } from './tools/toJSX'
export * from './tools/type'

export { Grid } from './kits/Grid'
export type { GridProps, GridController } from './kits/Grid'
export type { GridStyleConfig } from './kits/Grid'
export { Field } from './kits/Field'
export type { FieldProps, FieldController } from './kits/Field'
export { Menu } from './kits/Menu'
export type { MenuItem, MenuProps } from './kits/Menu'
export { SelectInput } from './kits/SelectInput'
export type {
  SelectInputOption,
  SelectInputPagination,
  SelectInputTag,
  SelectInputProps,
  SelectInputController,
} from './kits/SelectInput'
export { NavigationRegion } from './kits/NavigationRegion'
export type {
  NavigationRegionProps,
  NavigationRegionController,
} from './kits/NavigationRegion'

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
