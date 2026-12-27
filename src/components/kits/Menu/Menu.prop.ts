/**
 * Menu 的动作树和局部渲染约定。
 *
 * 每一项声明执行动作或打开下一层，调用方还可以替换按钮、卡片和行内容。
 *
 * 按钮和卡片接收配好的宿主声明，定制外观时仍沿用菜单的交互。
 */
import type { ID } from '@edsolater/fnkit'
import type { JSX } from '@/foundation'
import type { ShortcutKey } from '../../plugins/kits/keyboard/keyboard'
import type { KitController, KitProps } from '../../tools/kit'
import type { JSXable } from '../../tools/toJSX'
import type { MenuController } from '../../plugins/kits/menu/menu'
import type { ButtonProps } from '../Button/Button.prop'
import type { CardProps } from '../Card/Card.prop'
import type { IconShape } from '../Icon/Icon.prop'

/** 同层标识唯一。叶项执行命令，分支只展开子菜单。 */
export type MenuItem = {
  /** 省略时用名称。会改名或同层重名的项须提供稳定标识。 */
  id?: ID
  /** 菜单项的可访问名称，也是默认显示的内容。 */
  label: string
  /** 相邻同组项连续排列，组名省略时属于无名组。 */
  group?: string
  /** 装饰图标。同层只要有一项提供图标，所有名称就为图标留出相同空间。 */
  icon?: IconShape
  /** 禁用项可定位，但不能执行或展开。 */
  disabled?: boolean
} & (
  | {
      /**
       * 激活可用叶项时执行一次，随后收起整条菜单。
       */
      onSelect: () => void
      /** 按 keyboard 的写法展示一个快捷键。绑定由业务在相应宿主上提供。 */
      shortcut?: ShortcutKey
      items?: never
    }
  | {
      /** 下一层的操作。空分支显示为禁用项。 */
      items: MenuItem[]
      shortcut?: never
      onSelect?: never
    }
)

/** 根按钮的显示名称和交互声明。 */
interface MenuTriggerContext {
  /** 交给一个 Button 的 shadowProps，保留名称、空列表禁用状态和展开行为。 */
  triggerProps: ButtonProps['shadowProps']
  /** 默认按钮上的文字。 */
  label: string
}

/** 一层菜单共用的面板声明和菜单项。 */
interface MenuCardContext {
  /** 交给当前卡片的 shadowProps，保留浮层定位和键盘导航。 */
  cardProps: CardProps['shadowProps']
  /** 按当前层的顺序生成的菜单项。在卡片内放置一次。 */
  children: JSX.Element
  /** 打开本层的分支项，根层为 undefined。 */
  parent: MenuItem | undefined
}

/** 一个入口和一棵动作树的典型组合。自选入口和正文宿主时可直接使用 menu 插件。 */
export type MenuProps = KitProps<{
  domTag: 'button'
  controller: MenuComponentController
  props: {
    /** 入口名称，自定义图标按钮也保留这个名称。 */
    label: string
    /** 根菜单的操作顺序。列表为空时按钮禁用。 */
    items: MenuItem[]
    /**
     * 自定义名称区域，图标、提示、箭头和整行交互由菜单保留。
     * @param item - 当前叶项或分支
     * @returns 行内的非交互内容
     */
    renderItem?: (item: MenuItem) => JSXable
    /**
     * 替换根按钮。
     * @param context - 入口名称和按钮声明
     * @returns 接入 triggerProps 的按钮
     */
    renderTrigger?: (context: MenuTriggerContext) => JSX.Element
    /**
     * 替换各层卡片，可以为子层补充标题。
     * @param context - 本层的卡片声明、菜单项和父项
     * @returns 接入 cardProps 并包含 children 的卡片
     */
    renderCard?: (context: MenuCardContext) => JSX.Element
  }
}>

/** 通过 Kit 控制当前菜单实例的输入。 */
interface MenuComponentController extends KitController<{ props: MenuProps }>,
  Pick<MenuController<ID>, 'open' | 'close' | 'select'> {}
