/**
 * 颜色材料展柜。
 * 把主题切换控件和颜色表放在一起，方便对照不同主题下的颜色。
 */
import { ThemeModeControl } from './ColorSchemeControl'
import { ColorShowcaseTable } from './ColorShowcaseTable'

/**
 * 展示颜色材料及其预览。
 * @returns 带标题的颜色展示区
 */
export function ColorShowcase() {
  return (
    <section>
      <h2>颜色材料展柜</h2>
      <ThemeModeControl />
      <ColorShowcaseTable />
    </section>
  )
}
