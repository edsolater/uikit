/** 颜色材料预览直接消费 Style System Token，保留透明度棋盘格。 */
import { createJSSContent, rules, size } from '@/style-system'
import { colorShowcaseMaterials } from './colorShowcaseMaterials'

rules('.ColorShowcasePreview', [
  size({ minInlineSize: '120px', blockSize: '32px' }),
  { 'background-size': '100% 100%, 16px 16px' },
])

for (const material of colorShowcaseMaterials) {
  rules(`.ColorShowcasePreview[data-color-material="${material.name}"]`, {
    'background-image': createJSSContent(
      // 把选中的颜色叠在棋盘格上展示透明度。
      resolve => {
        const color = resolve(material)
        return `linear-gradient(${color}, ${color}), conic-gradient(#d8dbe1 25%, #ffffff 0 50%, #d8dbe1 0 75%, #ffffff 0)`
      },
      [material],
    ),
  })
}
