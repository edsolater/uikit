/**
 * Example 浏览入口：主页只负责发现，URL 选中具体条目后才渲染详情。
 * Example 内容继续留在各自领域旁边，本文件只拥有目录和浏览历史。
 */
import {
  onCleanup,
  onMount,
  createState,
  source,
  val,
  For,
  Show,
  type Component,
} from '@/foundation'
import { DirectionSwitchingExample } from '@/components/kits/Flex/examples/direction-switching'
import { ColumnLayoutExample } from '@/components/kits/Grid/examples/column-layout'
import { FieldAssociationExample } from '@/components/kits/Field/examples/field-association'
import { SectionNavigationExample } from '@/components/kits/NavigationRegion/examples/section-navigation'
import { NavigationTargetsExample } from '@/components/kits/Link/examples/navigation-targets'
import { PanelSwitchingExample } from '@/components/kits/Tabs/examples/panel-switching'
import { PageCompositionExample } from '@/components/kits/Page/examples/page-composition'
import { MultilineEditingExample } from '@/components/kits/TextArea/examples/multiline-editing'
import { OptionSelectionExample } from '@/components/kits/Select/examples/option-selection'
import { LabeledSelectionExample } from '@/components/kits/Checkbox/examples/labeled-selection'
import { DisclosureExample } from '@/components/kits/Details/examples/disclosure'
import { FeedbackStatesExample } from '@/components/kits/MessageBoard/examples/feedback-states'
import { TextSourcesExample } from '@/components/kits/Text/examples/text-sources'
import { ServiceStatusExample } from '@/components/kits/StatusLight/examples/service-status'
import { IconVariantsExample } from '@/components/kits/Icon/examples/icon-variants'
import { HeadingLevelsExample } from '@/components/kits/Heading/examples/heading-levels'
import { FieldLabelExample } from '@/components/kits/Label/examples/field-label'
import { ContextualHelpExample } from '@/components/kits/Help/examples/contextual-help'
import { RecordTableExample } from '@/components/kits/Table/examples/record-table'
import { StableCellExample } from '@/components/kits/StableCell/examples/stable-cell'
import { MarketEventsExample } from '@/components/kits/Database/examples/market-events'
import { ReactiveListExample } from '@/components/kits/Loop/examples/reactive-list'
import { BoundaryRegistrationExample } from '@/components/tools/kit/ComponentIdentityMarker/examples/boundary-registration'
import { StructureViewExample } from '@/components/tools/kit/ComponentIdentityMarker/examples/structure-view'
import { AsyncStateExample } from '@/foundation/createState/AsyncState.example'
import { AppearanceAndStateExample } from '@/components/kits/Button/examples/appearance-and-state'
import { Card, Flex, Piv, kit, type KitProps } from '@/components'
import { AppearanceAndSizeExample } from '@/components/kits/Card/examples/appearance-and-size'
import { ContentBoundaryExample } from '@/components/kits/Content/examples/content-boundary'
import { ArticleReadingExample } from '@/components/kits/Article/examples/article-reading'
import { ResearchResultExample } from '@/components/kits/Section/examples/research-result'
import { RootBoundaryExample } from '@/components/kits/UIKitRoot/examples/root-boundary'
import { FocusFeedbackExample } from '@/components/plugins/kits/focusable/examples/focus-feedback'
import { ShortcutCounterExample } from '@/components/plugins/kits/keyboard/examples/shortcut-counter'
import { TravelDestinationsExample } from '@/components/plugins/kits/navigation/examples/travel-destinations'
import { SharedActionsExample } from '@/components/plugins/kits/menu/examples/shared-actions'
import { SceneTransitionExample } from '@/components/kits/Divider/examples/scene-transition'
import { MarkdownExamples } from '@/components/kits/Markdown/examples/showcase'
import { BasicUsageExample } from '@/components/kits/Input/examples/basic-usage'
import { ListActionsExample } from '@/components/kits/Menu/examples/actions'
import { EditingAndScrubbingExample } from '@/components/kits/NumberInput/examples/editing-and-scrubbing'
import { PairedRolesExample } from '@/components/plugins/kits/Popover/examples/paired-roles'
import { StructurePluginsExample } from '@/components/Piv/examples/structure-plugins'
import { PointerDraggingExample } from '@/components/plugins/kits/dragAndDrop/draggable/examples/pointer-dragging'
import { InternalAndFileDropExample } from '@/components/plugins/kits/dragAndDrop/droppable/examples/internal-and-file-drop'
import { GroupedDragAndDropExample } from '@/components/plugins/kits/dragAndDrop/examples/grouped-drag-and-drop'
import { FlowBasicExample } from '@/components/plugins/kits/flow/examples/basic'
import { ColorShowcase } from '@/style-system/pieces/tokens/color/ColorShowcase/ColorShowcase.example'
import { FrostedAcrylicExample } from '@/style-system/pieces/mixins/surface-material/frostedAcrylic.example'
import { UseDocumentTitleExample } from '@/capabilities/browser/document/title/example'
import { cssTokenName } from '@/style-system'
import './ExampleDashboard.style'
import { categoryColor } from './ExampleHome.style'

interface ExampleEntry {
  id: string
  title: string
  category: ExampleCategory
  /** 当前示例的信息意义层级，非 UI 机制条目不标组件层级。 */
  level?: 0 | 0.5 | 1 | 2
  summary: string
  thumbnail: string
  content: Component
}

interface ExampleCategory {
  label: string
  color: string
}

/** 在分类条目里指定识别色，CSS 直接用这个颜色。 */
const exampleCategories = {
  semantic: { label: '语义组件', color: 'oklch(75% 0.07 225 / .9)' },
  component: { label: 'Component', color: 'oklch(75% 0.07 110 / .9)' },
  plugin: { label: 'Plugin', color: 'oklch(75% 0.07 100 / .9)' },
  piv: { label: 'Piv', color: 'oklch(75% 0.07 55 / .9)' },
  styleSystem: { label: 'Style System', color: 'oklch(75% 0.07 330 / .9)' },
  hook: { label: 'Hook', color: 'oklch(75% 0.07 85 / .9)' },
} satisfies Record<string, ExampleCategory>

/** 目录和截图共用的真实示例登记，图片只展示同一条目的内容。 */
export const exampleEntries: ExampleEntry[] = [
  {
    id: 'tabs',
    level: 1,
    title: 'Tabs',
    category: exampleCategories.component,
    summary: '用标签切换同一区域的内容，支持键盘导航。',
    thumbnail: new URL('../thumbnails/tabs.webp', import.meta.url).href,
    content: PanelSwitchingExample,
  },
  {
    id: 'focusable',
    title: 'Focusable',
    category: exampleCategories.plugin,
    summary: '导航焦点轮廓、$headless 与后代焦点范围。',
    thumbnail: new URL('../thumbnails/focusable.webp', import.meta.url).href,
    content: FocusFeedbackExample,
  },
  {
    id: 'keyboard',
    title: 'Keyboard',
    category: exampleCategories.plugin,
    summary: '用方向键计数，Shift 配合上下键每次调整 10，按 Enter 请求清零。',
    thumbnail: new URL('../thumbnails/keyboard.webp', import.meta.url).href,
    content: ShortcutCounterExample,
  },
  {
    id: 'navigation',
    title: 'Navigation',
    category: exampleCategories.plugin,
    summary: '用方向键或按钮切换地点，按 Enter 进入下一级，按 Esc 返回原来的位置。',
    thumbnail: new URL('../thumbnails/navigation.webp', import.meta.url).href,
    content: TravelDestinationsExample,
  },
  {
    id: 'menu',
    title: 'Menu',
    category: exampleCategories.plugin,
    summary: '从工具栏或页尾打开同一份菜单，展开「分享」，按 Esc 逐级返回。',
    thumbnail: new URL('../thumbnails/menu.webp', import.meta.url).href,
    content: SharedActionsExample,
  },
  {
    id: 'uikit-root',
    level: 0.5,
    title: 'UIKitRoot',
    category: exampleCategories.component,
    summary: '统一接入根上下文、基础 CSS 与默认主题。',
    thumbnail: new URL('../thumbnails/uikit-root.webp', import.meta.url).href,
    content: RootBoundaryExample,
  },
  {
    id: 'markdown',
    level: 1,
    title: 'Markdown',
    category: exampleCategories.component,
    summary: '渲染 Markdown 原文，按语法类型定制内容呈现。',
    thumbnail: new URL('../thumbnails/markdown.webp', import.meta.url).href,
    content: MarkdownExamples,
  },
  {
    id: 'async-state',
    title: '异步状态',
    category: exampleCategories.hook,
    summary: '由界面处理请求等待、完成与失败。',
    thumbnail: new URL('../thumbnails/async-state.webp', import.meta.url).href,
    content: AsyncStateExample,
  },
  {
    id: 'card',
    level: 1,
    title: 'Card',
    category: exampleCategories.component,
    summary: '独立信息单元的声量、尺寸与主题材质。',
    thumbnail: new URL('../thumbnails/card.webp', import.meta.url).href,
    content: AppearanceAndSizeExample,
  },
  {
    id: 'content',
    level: 0.5,
    title: 'Content',
    category: exampleCategories.component,
    summary: '按文档流排列标题和正文，保留相邻内容间距，只裁掉块方向首尾的外边距。',
    thumbnail: new URL('../thumbnails/content.webp', import.meta.url).href,
    content: ContentBoundaryExample,
  },
  {
    id: 'status-light',
    level: 0.5,
    title: 'StatusLight',
    category: exampleCategories.component,
    summary: '在服务状态文字旁显示颜色和柔和光晕。',
    thumbnail: new URL('../thumbnails/status-light.webp', import.meta.url).href,
    content: ServiceStatusExample,
  },
  {
    id: 'icon',
    level: 0.5,
    title: 'Icon',
    category: exampleCategories.component,
    summary: '在文字旁显示图形，比较轮廓和填充路径。',
    thumbnail: new URL('../thumbnails/icon.webp', import.meta.url).href,
    content: IconVariantsExample,
  },
  {
    id: 'article',
    level: 1,
    title: 'Article',
    category: exampleCategories.semantic,
    summary: '用原生文章语义呈现可独立阅读的内容。',
    thumbnail: new URL('../thumbnails/article.webp', import.meta.url).href,
    content: ArticleReadingExample,
  },
  {
    id: 'section-and-panel',
    level: 1,
    title: 'Section 与 Panel',
    category: exampleCategories.semantic,
    summary: '用章节表达复核结果，用辅助区域说明统计口径。',
    thumbnail: new URL('../thumbnails/section-and-panel.webp', import.meta.url).href,
    content: ResearchResultExample,
  },
  {
    id: 'divider',
    level: 1,
    title: 'Divider',
    category: exampleCategories.semantic,
    summary: '标记同一篇故事从渡轮靠岸切到档案室的断点。',
    thumbnail: new URL('../thumbnails/divider.webp', import.meta.url).href,
    content: SceneTransitionExample,
  },
  {
    id: 'button',
    level: 0.5,
    title: 'Button',
    category: exampleCategories.component,
    summary: '动作声量、性质、状态与尺寸。',
    thumbnail: new URL('../thumbnails/button.webp', import.meta.url).href,
    content: AppearanceAndStateExample,
  },
  {
    id: 'menu-component',
    level: 0.5,
    title: 'Menu 组件',
    category: exampleCategories.component,
    summary: '试用默认菜单，再对比省略号入口、权限提示和子菜单标题。',
    thumbnail: new URL('../thumbnails/menu-component.webp', import.meta.url).href,
    content: ListActionsExample,
  },
  {
    id: 'input',
    level: 0.5,
    title: 'Input',
    category: exampleCategories.component,
    summary: '单行输入值与校验状态。',
    thumbnail: new URL('../thumbnails/input.webp', import.meta.url).href,
    content: BasicUsageExample,
  },
  {
    id: 'number-input',
    level: 0.5,
    title: 'NumberInput',
    category: exampleCategories.component,
    summary: '编辑数字、拖动背景调值并验证提交。',
    thumbnail: new URL('../thumbnails/number-input.webp', import.meta.url).href,
    content: EditingAndScrubbingExample,
  },
  {
    id: 'popover',
    level: 0.5,
    title: 'Popover',
    category: exampleCategories.component,
    summary: '原生浮层、锚点定位与边框形状。',
    thumbnail: new URL('../thumbnails/popover.webp', import.meta.url).href,
    content: PairedRolesExample,
  },
  {
    id: 'draggable',
    title: 'Draggable',
    category: exampleCategories.plugin,
    summary: 'Top Layer 提升、Anchor 与指针拖动。',
    thumbnail: new URL('../thumbnails/draggable.webp', import.meta.url).href,
    content: PointerDraggingExample,
  },
  {
    id: 'droppable',
    title: 'Droppable',
    category: exampleCategories.plugin,
    summary: '内部 payload 与系统文件接收。',
    thumbnail: new URL('../thumbnails/droppable.webp', import.meta.url).href,
    content: InternalAndFileDropExample,
  },
  {
    id: 'drag-and-drop',
    title: 'Drag and Drop',
    category: exampleCategories.plugin,
    summary: '按共享标识分组的拖放协作。',
    thumbnail: new URL('../thumbnails/drag-and-drop.webp', import.meta.url)
      .href,
    content: GroupedDragAndDropExample,
  },
  {
    id: 'flow',
    title: 'Flow',
    category: exampleCategories.plugin,
    summary: '拖动标签拆分或合并区域，调整分隔线并保留编辑记录。',
    thumbnail: new URL('../thumbnails/flow.webp', import.meta.url).href,
    content: FlowBasicExample,
  },
  {
    id: 'piv-structure',
    level: 0,
    title: 'Piv Structure',
    category: exampleCategories.piv,
    summary: 'Plugin 对原始 DOM 结构的组合。',
    thumbnail: new URL('../thumbnails/piv-structure.webp', import.meta.url)
      .href,
    content: StructurePluginsExample,
  },
  {
    id: 'frosted-acrylic',
    title: '磨砂亚克力 · material()',
    category: exampleCategories.styleSystem,
    summary: '在同一幅风景上对比磨砂亚克力的模糊、颗粒和边缘光。',
    thumbnail: new URL('../thumbnails/frosted-acrylic.webp', import.meta.url).href,
    content: FrostedAcrylicExample,
  },
  {
    id: 'color',
    title: 'ColorShowcase',
    category: exampleCategories.styleSystem,
    summary: '主题模式与颜色 token。',
    thumbnail: new URL('../thumbnails/color.webp', import.meta.url).href,
    content: ColorShowcase,
  },
  {
    id: 'use-document-title',
    title: 'useDocumentTitle',
    category: exampleCategories.hook,
    summary: '浏览器标题的同步与读取。',
    thumbnail: new URL('../thumbnails/use-document-title.webp', import.meta.url)
      .href,
    content: UseDocumentTitleExample,
  },
  {
    id: 'flex',
    level: 0.5,
    title: 'Flex',
    category: exampleCategories.component,
    summary: '方向切换与顺序排列。',
    thumbnail: new URL('../thumbnails/flex.webp', import.meta.url).href,
    content: DirectionSwitchingExample,
  },
  {
    id: 'grid',
    level: 0.5,
    title: 'Grid',
    category: exampleCategories.component,
    summary: '等宽分栏与窄屏单列。',
    thumbnail: new URL('../thumbnails/grid.webp', import.meta.url).href,
    content: ColumnLayoutExample,
  },
  {
    id: 'field',
    level: 0.5,
    title: 'Field',
    category: exampleCategories.component,
    summary: '字段标题与控件身份关联。',
    thumbnail: new URL('../thumbnails/field.webp', import.meta.url).href,
    content: FieldAssociationExample,
  },
  {
    id: 'navigation-region',
    level: 0.5,
    title: 'NavigationRegion',
    category: exampleCategories.component,
    summary: '具名导航区域与章节链接。',
    thumbnail: new URL('../thumbnails/navigation-region.webp', import.meta.url)
      .href,
    content: SectionNavigationExample,
  },
  {
    id: 'link',
    level: 0.5,
    title: 'Link',
    category: exampleCategories.component,
    summary: '当前链接和另开页面。',
    thumbnail: new URL('../thumbnails/link.webp', import.meta.url).href,
    content: NavigationTargetsExample,
  },
  {
    id: 'page',
    level: 2,
    title: 'Page',
    category: exampleCategories.component,
    summary: '页面标题、正文与动作组合。',
    thumbnail: new URL('../thumbnails/page.webp', import.meta.url).href,
    content: PageCompositionExample,
  },

  {
    id: 'text-area',
    level: 0.5,
    title: 'TextArea',
    category: exampleCategories.component,
    summary: '多行编辑与即时字数。',
    thumbnail: new URL('../thumbnails/text-area.webp', import.meta.url).href,
    content: MultilineEditingExample,
  },
  {
    id: 'select',
    level: 0.5,
    title: 'Select',
    category: exampleCategories.component,
    summary: '有限选项与当前选择。',
    thumbnail: new URL('../thumbnails/select.webp', import.meta.url).href,
    content: OptionSelectionExample,
  },
  {
    id: 'checkbox',
    level: 0.5,
    title: 'Checkbox',
    category: exampleCategories.component,
    summary: '可点击的二态确认选项。',
    thumbnail: new URL('../thumbnails/checkbox.webp', import.meta.url).href,
    content: LabeledSelectionExample,
  },
  {
    id: 'details',
    level: 0.5,
    title: 'Details',
    category: exampleCategories.component,
    summary: '按需展开的阅读内容。',
    thumbnail: new URL('../thumbnails/details.webp', import.meta.url).href,
    content: DisclosureExample,
  },
  {
    id: 'message-board',
    level: 1,
    title: 'MessageBoard',
    category: exampleCategories.component,
    summary: '不同语气的状态反馈。',
    thumbnail: new URL('../thumbnails/message-board.webp', import.meta.url)
      .href,
    content: FeedbackStatesExample,
  },
  {
    id: 'text',
    level: 1,
    title: 'Text',
    category: exampleCategories.component,
    summary: '文字语义与动态阅读进度。',
    thumbnail: new URL('../thumbnails/text.webp', import.meta.url).href,
    content: TextSourcesExample,
  },
  {
    id: 'heading',
    level: 1,
    title: 'Heading',
    category: exampleCategories.component,
    summary: '板块标题、正文标题与各自的说明。',
    thumbnail: new URL('../thumbnails/heading.webp', import.meta.url).href,
    content: HeadingLevelsExample,
  },
  {
    id: 'help',
    level: 1,
    title: 'Help',
    category: exampleCategories.component,
    summary: '独立帮助入口与模板说明。',
    thumbnail: new URL('../thumbnails/help.webp', import.meta.url).href,
    content: ContextualHelpExample,
  },
  {
    id: 'label',
    level: 1,
    title: 'Label',
    category: exampleCategories.component,
    summary: '字段聚焦与帮助说明。',
    thumbnail: new URL('../thumbnails/label.webp', import.meta.url).href,
    content: FieldLabelExample,
  },
  {
    id: 'stable-cell',
    level: 1,
    title: 'StableCell',
    category: exampleCategories.component,
    summary: '自然尺寸、平滑变化与独立记忆恢复。',
    thumbnail: new URL('../thumbnails/stable-cell.webp', import.meta.url).href,
    content: StableCellExample,
  },
  {
    id: 'table',
    level: 2,
    title: 'Table',
    category: exampleCategories.component,
    summary: '按坐标生成二维表格，按需渲染千行指标矩阵。',
    thumbnail: new URL('../thumbnails/table.webp', import.meta.url).href,
    content: RecordTableExample,
  },
  {
    id: 'database',
    level: 2,
    title: 'Database',
    category: exampleCategories.component,
    summary: '按声明列对齐长描述与读数，可切换阅读宽度。',
    thumbnail: new URL('../thumbnails/database.webp', import.meta.url).href,
    content: MarketEventsExample,
  },
  {
    id: 'loop',
    level: 0.5,
    title: 'Loop',
    category: exampleCategories.component,
    summary: '动态重复内容与空列表。',
    thumbnail: new URL('../thumbnails/loop.webp', import.meta.url).href,
    content: ReactiveListExample,
  },
  {
    id: 'component-identity-marker',
    level: 0.5,
    title: 'Kit 组件身份边界',
    category: exampleCategories.component,
    summary: '通过 Kit 登记透明组件边界与用途说明。',
    thumbnail: new URL(
      '../thumbnails/component-identity-marker.webp',
      import.meta.url,
    ).href,
    content: BoundaryRegistrationExample,
  },
  {
    id: 'component-identity-marker-structure-view-trigger',
    level: 0.5,
    title: 'ComponentIdentityMarkerStructureViewTrigger',
    category: exampleCategories.component,
    summary: '手动查看组件结构与继续操作。',
    thumbnail: new URL(
      '../thumbnails/component-identity-marker-structure-view-trigger.webp',
      import.meta.url,
    ).href,
    content: StructureViewExample,
  },
]

const ExampleDashboard = kit<KitProps>(
  {
    name: 'ExampleDashboard',
    componentDescription: '浏览组件示例和运行结果',
  },
  // 按当前网址选择示例，导航时同步浏览器历史
  (_, { addController }) => {
    const pathname = createState(window.location.pathname)
    /** 页面语义与展示内容共用当前 URL 选中的示例。 */
    const exampleId = source(pathname, readExampleId)

    /**
     * 切换示例页，写入浏览器历史并回到页首。
     * @param path - 示例目录或详情页的站内路径
     */
    function navigateTo(path: string) {
      window.history.pushState(null, '', path)
      pathname.set(path)
      window.scrollTo({ top: 0 })
    }
    addController({ navigate: navigateTo })

    const syncLocation = () => pathname.set(window.location.pathname)

    onMount(() => window.addEventListener('popstate', syncLocation))
    onCleanup(() => window.removeEventListener('popstate', syncLocation))

    /**
     * 接管示例站内的普通左键跳转，组合键点击仍交给浏览器。
     * @param event - 链接点击事件
     * @example
     * navigate(event) // 在当前页打开所选示例
     */
    const navigate = (event: MouseEvent) => {
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return

      event.preventDefault()
      navigateTo((event.currentTarget as HTMLAnchorElement).pathname)
    }

    return (
      <Piv
        class="example-shell"
        htmlProps={{ role: val(exampleId) === 'page' ? undefined : 'main' }}
      >
        <Show keyed when={exampleId} fallback={<ExampleHome onNavigate={navigate} />}>
          {id => {
            const example = exampleEntries.find(entry => entry.id === id)
            return example ? (
              <ExampleDetail entry={example} onNavigate={navigate} />
            ) : (
              <ExampleMissing id={id} onNavigate={navigate} />
            )
          }}
        </Show>
      </Piv>
    )
  },
)

export default ExampleDashboard

/**
 * 展示可浏览的示例列表。
 * @param props - 点击条目时的跳转方式
 * @returns 示例首页
 * @example
 * <ExampleHome onNavigate={navigate} /> // 显示示例入口
 */
function ExampleHome(props: {
  /**
   * 点击后切换页面。
   * @param event - 本次导航的点击事件
   */
  onNavigate: (event: MouseEvent) => void
}) {
  return (
    <section class="example-home">
      <header class="example-home-head">
        <span class="example-home-kicker">UIKit</span>
        <h1>Examples</h1>
      </header>

      <nav class="example-list" aria-label="Examples">
        <For each={exampleEntries}>
          {entry => (
            <a
              class="example-link"
              data-thumbnail
              href={`/examples/${entry.id}`}
              onClick={props.onNavigate}
            >
              <img
                class="example-link-thumbnail"
                src={entry.thumbnail}
                alt=""
                width="800"
                height="450"
                loading="lazy"
                decoding="async"
              />
              <span
                class="example-link-ribbon"
                style={{ [cssTokenName(categoryColor)]: entry.category.color }}
              >
                {entry.level === undefined
                  ? entry.category.label
                  : `${entry.category.label} · ${entry.level} 级`}
              </span>
              <div class="example-link-copy">
                <h2>{entry.title}</h2>
                <p>{entry.summary}</p>
              </div>
            </a>
          )}
        </For>
      </nav>
    </section>
  )
}

/**
 * 展示选中的示例，提供返回入口。
 * @param props - 示例条目和页面跳转方式
 * @returns 示例详情页
 * @example
 * <ExampleDetail entry={entry} onNavigate={navigate} /> // 渲染条目内容
 */
function ExampleDetail(props: {
  entry: ExampleEntry
  /**
   * 点击后切换页面。
   * @param event - 本次导航的点击事件
   */
  onNavigate: (event: MouseEvent) => void
}) {
  const Content = props.entry.content

  return (
    <section class="example-detail">
      <a class="example-back" href="/examples" onClick={props.onNavigate}>
        ← 全部 Examples
      </a>
      <Content />
    </section>
  )
}

/**
 * 提示找不到示例。
 * @param props - 缺失的标识和跳转方式
 * @returns 带返回入口的提示页
 * @example
 * <ExampleMissing id="missing" onNavigate={navigate} /> // 提示条目不存在
 */
function ExampleMissing(props: {
  id: string
  /**
   * 点击后切换页面。
   * @param event - 本次导航的点击事件
   */
  onNavigate: (event: MouseEvent) => void
}) {
  return (
    <section class="example-missing">
      <Card class="example-card">
        <Flex $col>
          <div class="example-card-head">
            <span>Not Found</span>
            <h1>没有这个 Example</h1>
          </div>
          <p>URL 中的 Example 标识“{props.id}”不存在。</p>
          <a class="example-back" href="/examples" onClick={props.onNavigate}>
            返回主页
          </a>
        </Flex>
      </Card>
    </section>
  )
}

function readExampleId(pathname: string): string | undefined {
  const match = /^\/examples\/([^/]+)\/?$/.exec(pathname)
  return match ? decodeURIComponent(match[1]) : undefined
}
