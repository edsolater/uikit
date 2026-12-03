/** 在固定样式宿主中渲染各个 Example 并生成缩略图。 */
import { page, userEvent } from 'vitest/browser'
import { type Component, render } from '@/foundation'
import { afterEach, expect, test } from 'vitest'
import '../pages/ExampleDashboard.style'
import { exampleEntries } from '../pages/ExampleDashboard'
import './ExampleThumbnailCapture.style'
import { UIKitRoot } from '@/components/kits/UIKitRoot/UIKitRoot'

let dispose: (() => void) | undefined
const waitForLayout = () =>
  new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  )

async function captureThumbnail(
  name: string,
  Content: Component,
  prepare?: () => Promise<void>,
) {
  await page.viewport(960, 540)
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(() => (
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

afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
})

for (const entry of exampleEntries) {
  test(`生成 ${entry.title} 缩略图`, () =>
    captureThumbnail(entry.id, entry.content, async () => {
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
