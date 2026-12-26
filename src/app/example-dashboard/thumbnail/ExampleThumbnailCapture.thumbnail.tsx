/** 在固定样式宿主中渲染各个 Example 并生成缩略图。 */
import { page, userEvent } from 'vitest/browser'
import { type Component, render } from '@/foundation'
import { afterEach, expect, test } from 'vitest'
import '../pages/ExampleDashboard.style'
import { exampleEntries } from '../pages/ExampleDashboard'
import './ExampleThumbnailCapture.style'
import { UIKitRoot } from '@/components/kits/UIKitRoot/UIKitRoot'

/**
 * 释放缩略图预览占用的资源。
 */
let dispose: (() => void) | undefined
/**
 * 等两帧，让浏览器更新布局。
 * @returns 第二次动画帧回调后完成
 */
const waitForLayout = () =>
  new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  )

/**
 * 渲染示例并截取缩略图。
 * @param name - 缩略图文件名（不含扩展名）
 * @param Content - 要截图的示例组件
 * @param prepare - 截图前要等的准备工作
 * @returns 截图完成后结束
 * @example
 * await captureThumbnail('button', ButtonExample) // 保存 button.webp
 */
async function captureThumbnail(
  name: string,
  Content: Component,
  prepare?: () => Promise<void>,
) {
  await page.viewport(960, 540)
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(
  // 在独立容器里渲染待截图的示例
  () => (
    <UIKitRoot class="example-thumbnail-capture-stage">
      <Content />
    </UIKitRoot>
  ), host)
  await document.fonts.ready
  await waitForLayout()
  await prepare?.()
  await waitForLayout()
  await Promise.all(
    document
      .getAnimations()
      .map(animation => animation.finished.catch(() => {})),
  )
  await page.screenshot({
    ...(name === 'component-identity-marker' ||
    name === 'component-identity-marker-structure-view-trigger'
      ? {}
      : {
          element: document.querySelector('.example-thumbnail-capture-stage')!,
        }),
    path: `../thumbnails/${name}.webp`,
  })
}

// 卸载示例并清空截图容器
afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
})

for (const entry of exampleEntries) {
  // 逐个生成示例缩略图
  test(`生成 ${entry.title} 缩略图`, () =>
    captureThumbnail(entry.id, entry.content,
    // 截图前让示例进入要展示的交互状态
    async () => {
      if (entry.id === 'focusable') {
        await userEvent.tab()
        const target = document.querySelector('.focusable-example-target')!
        expect(document.activeElement).toBe(target)
        expect(target.matches(':focus-visible')).toBe(true)
      }
      if (entry.id === 'popover') {
        await userEvent.click(
          document.querySelector<HTMLButtonElement>('.popover-row button')!,
        )
      }
      if (entry.id === 'menu') {
        await page.getByRole('button', { name: '工具栏操作' }).click()
      }
      if (entry.id === 'menu-component') {
        await page.getByRole('button', { name: '更多操作' }).click()
        await page.getByRole('menuitem', { name: '分享' }).click()
      }
      if (entry.id === 'label') {
        await userEvent.hover(
          document.querySelector<HTMLButtonElement>('.Label button')!,
        )
      }
      if (entry.id === 'help') {
        await userEvent.hover(
          document.querySelector<HTMLButtonElement>('.Help')!,
        )
      }
      if (
        entry.id === 'component-identity-marker' ||
        entry.id === 'component-identity-marker-structure-view-trigger'
      ) {
        await userEvent.click(
          document.querySelector<HTMLButtonElement>(
            '.ComponentIdentityMarkerStructureViewTrigger',
          )!,
        )
      }
    }))
}
