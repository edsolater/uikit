/** 展示 Style System 公共颜色材料在当前主题下的实际值。 */
import { onMount, createState } from '@/foundation'
import { Piv, Database } from '@/components'
import { cssTokenName } from '@/style-system/token/css'
import { colorShowcaseMaterials } from './colorShowcaseMaterials'
import './ColorShowcaseTable.style'

const colorNumberFormatter = new Intl.NumberFormat('en-US', {
  maximumSignificantDigits: 3,
  useGrouping: false,
})

/**
 * 简化颜色文本中的小数，方便对照。
 * @param color - 原始颜色字符串
 * @returns 适合展示的颜色文本
 */
function formatColorText(color: string) {
  return color.replace(/-?\d*\.?\d+(?:e[+-]?\d+)?/gi,
  // 格式化颜色数值并修正负零
  value => {
    const formatted = colorNumberFormatter.format(Number(value))
    return formatted === '-0' ? '0' : formatted
  })
}

/**
 * 从根节点读取当前颜色值。
 * @returns 颜色表各行的展示数据
 * @example
 * readColorRows() // 读取当前主题下每种材料的显示色值
 */
function readColorRows() {
  const rootStyle = getComputedStyle(document.documentElement)
  return colorShowcaseMaterials.map(
  // 按材料名称读取浏览器算出的色值
  material => ({
    name: cssTokenName(material),
    value: formatColorText(
      rootStyle.getPropertyValue(cssTokenName(material)).trim() || '未定义',
    ),
    preview: material.name!,
  }))
}

/**
 * 展示各颜色的实际色块和对应数值。
 * @returns 颜色对照表
 * @example
 * <ColorShowcaseTable /> // 对照颜色文本和色块
 */
export function ColorShowcaseTable() {
  const rows = createState<ReturnType<typeof readColorRows>>([])
  // 挂载时读取色值，根元素的 data-theme 或 style 变化时再读一次
  onMount(() => {
    const refresh = () => rows.set(readColorRows())
    const observer = new MutationObserver(refresh)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'style'],
    })
    refresh()
    return () => observer.disconnect()
  })

  return (
    <Database
      data={rows}
      keys={['name', 'value', 'preview']}
      renderParts={{
        tableCell: {
          /**
           * 绘制单个颜色样本。
           * @param value - 用作背景的颜色材料名
           * @returns 当前颜色的色块
           */
          preview: value => (
            <Piv
              class="ColorShowcasePreview"
              htmlProps={{ 'data-color-material': value }}
            />
          ),
        },
      }}
    />
  )
}
