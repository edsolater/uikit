/** 颜色材料预览直接消费 Style System Token，保留透明度棋盘格。 */
import { atom, createJSSContent, rules, size, stateCondition } from '@/style-system'
import { colorShowcaseMaterials } from './colorShowcaseMaterials'

const previewColor = atom('omit', colorShowcaseMaterials.map(
  material => [stateCondition(`&[data-color-material="${material.name}"]`), material] as const,
))

rules('.ColorShowcasePreview', [
  size({ minInlineSize: '120px', blockSize: '32px' }),
  {
    'background-size': '100% 100%, 16px 16px',
    'background-image': createJSSContent(
      // 把选中的颜色叠在棋盘格上展示透明度。
      resolve => {
        const color = resolve(previewColor)
        return `linear-gradient(${color}, ${color}), conic-gradient(#d8dbe1 25%, #ffffff 0 50%, #d8dbe1 0 75%, #ffffff 0)`
      },
      [previewColor],
    ),
  },
])
