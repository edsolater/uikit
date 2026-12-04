/** 验证主题与辅助信息各自可定位，且各自在同一个原生节点上复用 Content。 */
import { expect, test, vi } from 'vitest'
import { page } from 'vitest/browser'
import { createState, flush, render, val } from '@/foundation'
import { componentBoundaries } from '@/components/tools/ComponentIdentityMarker/ComponentIdentityMarker'
import { Grid, Heading, Panel, Section, Text, type PanelController, type SectionController } from '@/components'

test('Section 与 Panel 在同一布局里保留语义、单节点和各自的 Controller', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const receiveSection = vi.fn<(controller: SectionController) => void>()
  const receivePanel = vi.fn<(controller: PanelController) => void>()
  const panelLabel = createState('统计口径')
  const dispose = render(
    () => (
      <Grid>
        <Section label="回测结果" ref={receiveSection}>
          <Heading level={2}>回测结果</Heading>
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
    expect(panel.matches('.Panel.Content')).toBe(true)
    const identitiesFor = (root: Element) => [...componentBoundaries]
      .filter(boundary => boundary.start.nextElementSibling === root)
      .map(boundary => boundary.componentName)
    expect(identitiesFor(section)).toEqual(['Section', 'Content'])
    expect(identitiesFor(panel)).toEqual(['Panel', 'Content'])
    expect(receiveSection).toHaveBeenCalledExactlyOnceWith(Section.controllers[0])
    expect(receivePanel).toHaveBeenCalledExactlyOnceWith(Panel.controllers[0])
    expect(val(receiveSection.mock.calls[0]![0].props('label'))).toBe('回测结果')
    panelLabel.set('口径与限制')
    flush()
    await expect.element(page.getByRole('complementary', { name: '口径与限制' })).toBeVisible()
    expect(grid.lastElementChild).toBe(panel)
  } finally {
    dispose()
    host.remove()
  }
})
