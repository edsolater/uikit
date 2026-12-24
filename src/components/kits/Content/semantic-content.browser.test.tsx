/** 验证主题与辅助信息的原生语义、组件身份和自然排版。 */
import { expect, test, vi } from 'vitest'
import { page } from 'vitest/browser'
import { createState, flush, render, val } from '@/foundation'
import { componentBoundaries, getControllers } from '@/components/tools/kit'
import {
  Board, Card, Content, Grid, Heading, Panel, Section, Text, UIKitRoot, type PanelController, type SectionController,
} from '@/components'

test('Section 与 Panel 在同一布局里保留语义、单节点和各自的 Controller', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const receiveSection = vi.fn<(controller: SectionController) => void>()
  const receivePanel = vi.fn<(controller: PanelController) => void>()
  const panelLabel = createState('统计口径')
  const dispose = render(
    () => (
      <Grid>
        <Section label="回测结果" ref={receiveSection}>
          <Heading>回测结果</Heading>
          <Text>本次检验覆盖四十个交易日。</Text>
        </Section>
        <Panel label={panelLabel} ref={receivePanel}>
          <Text>仅统计双方都有数据的日期。</Text>
        </Panel>
      </Grid>
    ),
    host,
  )
  try {
    await expect.element(page.getByRole('region', { name: '回测结果' })).toBeVisible()
    await expect.element(page.getByRole('complementary', { name: '统计口径' })).toBeVisible()
    const grid = host.querySelector('.Grid')!
    expect([...grid.children].map(item => item.tagName)).toEqual(['SECTION', 'ASIDE'])
    const [section, panel] = [...grid.children]
    expect(section.matches('.Section.Content')).toBe(true)
    expect(panel.matches('aside.Panel')).toBe(true)
    expect(panel.classList.contains('Content')).toBe(false)
    const identitiesFor = (root: Element) => [...componentBoundaries]
      .filter(boundary => boundary.start.nextElementSibling === root)
      .map(boundary => boundary.componentName)
    expect(identitiesFor(section)).toEqual(['Section', 'Content'])
    expect(identitiesFor(panel)).toEqual(['Panel'])
    expect(receiveSection).toHaveBeenCalledExactlyOnceWith(getControllers(Section)[0])
    expect(receivePanel).toHaveBeenCalledExactlyOnceWith(getControllers(Panel)[0])
    expect(val(receiveSection.mock.calls[0]![0].props('label'))).toBe('回测结果')
    panelLabel.set('口径与限制')
    flush()
    await expect.element(page.getByRole('complementary', { name: '口径与限制' })).toBeVisible()
    expect(val(receivePanel.mock.calls[0]![0].props('label'))).toBe('口径与限制')
    expect(grid.lastElementChild).toBe(panel)
  } finally {
    dispose()
    host.remove()
  }
})

test('Panel 和 Card 保留子项四侧外边距，显式 Content 只裁块向首尾', () => {
  const fixtureStyle = document.head.appendChild(document.createElement('style'))
  fixtureStyle.textContent = '.carrier-test-child { margin: 11px 7px 13px 5px }'
  const host = document.body.appendChild(document.createElement('main'))
  const dispose = render(() => (
    <UIKitRoot>
      <Panel label="自然间距"><div class="carrier-test-child">辅助说明</div></Panel>
      <Panel label="显式收边">
        <Content><div class="carrier-test-child">辅助说明</div></Content>
      </Panel>
      <Card><div class="carrier-test-child">独立说明</div></Card>
      <Board>网格承载</Board>
    </UIKitRoot>
  ), host)

  try {
    const [panel, arrangedPanel] = host.querySelectorAll('aside.Panel')
    const card = host.querySelector('.Card')!
    const board = host.querySelector('.Board:not(.Card)')!
    const arranged = arrangedPanel.firstElementChild!
    expect(arranged.matches('div.Content')).toBe(true)
    expect(host.querySelectorAll('.Content')).toHaveLength(1)

    for (const carrier of [panel, card]) {
      const css = getComputedStyle(carrier)
      const outer = carrier.getBoundingClientRect()
      const inner = carrier.firstElementChild!.getBoundingClientRect()
      expect(parseFloat(css.marginBlockStart)).toBeGreaterThan(0)
      expect(parseFloat(css.marginBlockEnd)).toBeGreaterThan(0)
      expect(css.marginInline).toBe('0px')
      if (carrier === card) {
        expect(parseFloat(css.paddingBlockStart)).toBeGreaterThan(0)
        expect(parseFloat(css.paddingInlineStart)).toBeGreaterThan(0)
      }
      expect(inner.top - outer.top - parseFloat(css.borderTopWidth) - parseFloat(css.paddingTop)).toBeCloseTo(11)
      expect(outer.bottom - inner.bottom - parseFloat(css.borderBottomWidth) - parseFloat(css.paddingBottom)).toBeCloseTo(13)
      expect(inner.left - outer.left - parseFloat(css.borderLeftWidth) - parseFloat(css.paddingLeft)).toBeCloseTo(5)
      expect(outer.right - inner.right - parseFloat(css.borderRightWidth) - parseFloat(css.paddingRight)).toBeCloseTo(7)
    }

    const outer = arranged.getBoundingClientRect()
    const inner = arranged.firstElementChild!.getBoundingClientRect()
    expect(inner.top).toBeCloseTo(outer.top)
    expect(inner.bottom).toBeCloseTo(outer.bottom)
    expect(inner.left - outer.left).toBeCloseTo(5)
    expect(outer.right - inner.right).toBeCloseTo(7)
    expect(getComputedStyle(board).display).toBe('grid')
    expect(getComputedStyle(board).marginInlineStart).toBe('0px')
  } finally {
    dispose()
    host.remove()
    fixtureStyle.remove()
  }
})
