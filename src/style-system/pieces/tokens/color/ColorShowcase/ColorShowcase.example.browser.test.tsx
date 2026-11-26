import { render } from '@solidjs/web'
import { flush } from 'solid-js'
import { expect, test } from 'vitest'
import { cssRoot } from '@/style-system'
import { ColorShowcase } from './ColorShowcase.example'

test('颜色展示读取 Style System 材料并随主题切换更新', async () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const host = document.body.appendChild(document.createElement('main'))
  const previous = document.documentElement.getAttribute('data-theme')
  const dispose = render(() => <ColorShowcase />, host)
  try {
    await expect
      .poll(() => host.querySelectorAll('.ColorShowcasePreview').length)
      .toBeGreaterThan(0)
    const expectPreviews = () => {
      for (const element of host.querySelectorAll<HTMLElement>(
        '.ColorShowcasePreview',
      )) {
        const image = getComputedStyle(element).backgroundImage
        expect(image).toContain('linear-gradient')
        expect(image).toContain('conic-gradient')
      }
    }
    expectPreviews()
    const themePreview = () => host.querySelector<HTMLElement>('[data-color-material="surface-color-theme"]')!
    const materialRow = () => themePreview().closest('[role="row"]')!
    const readColor = () => materialRow().querySelector('[role="cell"][aria-colindex="2"]')!.textContent
    await expect.poll(() => materialRow().textContent).toContain('--surface-color-theme')
    const light = readColor()
    const lightPreview = getComputedStyle(themePreview()).backgroundImage
    expect(lightPreview).toContain('linear-gradient')
    expect(lightPreview).toContain('conic-gradient')
    const dark = [
      ...host.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
    ].find(input => input.parentElement?.textContent?.includes('深色'))!
    dark.click()
    flush()
    await expect.poll(() => document.documentElement.dataset.theme).toBe('dark')
    expectPreviews()
    await expect.poll(readColor).not.toBe(light)
    const darkPreview = getComputedStyle(themePreview()).backgroundImage
    expect(darkPreview).toContain('linear-gradient')
    expect(darkPreview).toContain('conic-gradient')
    expect(darkPreview).not.toBe(lightPreview)
    expect(readColor()).not.toContain('未定义')
  } finally {
    dispose()
    host.remove()
    style.remove()
    if (previous === null)
      document.documentElement.removeAttribute('data-theme')
    else document.documentElement.setAttribute('data-theme', previous)
  }
})
