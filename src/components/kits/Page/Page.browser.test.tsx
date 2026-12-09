import { Field } from '../Field/Field'
/** 公开组件在结构查看中有真实身份，二级组合不接管子组件样式。 */
import { afterEach, beforeEach, expect, test } from 'vitest'
import { createState, flush, Loading, render, val } from '@/foundation'
import { cssRoot } from '@/style-system'
import { componentBoundaries } from '@/components/tools/kit'
import {
  Page,
  Section,
  Flex,
  TextArea,
  Select,
  Checkbox,
  Details,
  MessageBoard,
  Link,
  Button,
  Heading,
  Label,
  Input,
  Text,
  Piv,
  ComponentIdentityMarkerStructureViewTrigger,
} from '@/components'
import '@/css/uikit-root.css'

let dispose: (() => void) | undefined
let host: HTMLElement
let style: HTMLStyleElement
let originalBoundaries: number
beforeEach(() => {
  originalBoundaries = componentBoundaries.size
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('div'))
})
afterEach(() => {
  dispose?.()
  host.remove()
  style.remove()
  expect(componentBoundaries.size).toBe(originalBoundaries)
})

function toggleView() {
  host
    .querySelector<HTMLButtonElement>(
      '.ComponentIdentityMarkerStructureViewTrigger',
    )!
    .click()
  flush()
}

test('无附加标题的页面保留正文，字段颜色输入、勾选帮助和折叠通知可用', async () => {
  const value = createState('#123456'),
    fieldLabel = createState('颜色'),
    checked = createState(false),
    message = createState('第一条')
  let detail: HTMLDetailsElement | undefined,
    toggled = false
  dispose = render(
    () => (
      <Page>
        <Heading>原有标题</Heading>
        <Text>{message}</Text>
        <Field label={fieldLabel} tooltip="颜色说明">
          <Input
            type="color"
            htmlProps={{ value }}
            on={{
              input: ({ element }) => {
                value.set((element as HTMLInputElement).value)
              },
            }}
          />
        </Field>
        <Checkbox
          label="确认"
          checked={checked}
          tooltip="确认说明"
          onChange={value => checked.set(value)}
        />
        <Details
          summary={<Text strong>摘要模板</Text>}
          open={false}
          domRef={element => {
            detail = element as HTMLDetailsElement
          }}
          onToggle={open => {
            toggled = open
          }}
        >
          正文
        </Details>
      </Page>
    ),
    host,
  )
  expect(host.querySelectorAll('h1')).toHaveLength(1)
  const input = host.querySelector<HTMLInputElement>('input[type="color"]')!
  expect(input.type).toBe('color')
  expect(host.querySelector<HTMLLabelElement>('label')!.htmlFor).toBe(input.id)
  expect(host.querySelector('label')!.textContent).toBe('颜色')
  fieldLabel.set('更新颜色')
  await expect
    .poll(() => host.querySelector('label')!.textContent)
    .toBe('更新颜色')
  input.value = '#445566'
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await expect.poll(() => input.value).toBe('#445566')
  expect(val(value)).toBe('#445566')
  value.set('#778899')
  await expect.poll(() => input.value).toBe('#778899')
  const check = host.querySelector<HTMLInputElement>('input[type="checkbox"]')!
  host.querySelector<HTMLLabelElement>(`label[for="${check.id}"]`)!.click()
  await expect.poll(() => check.checked).toBe(true)
  expect(val(checked)).toBe(true)
  checked.set(false)
  await expect.poll(() => check.checked).toBe(false)
  expect(host.querySelectorAll('.Help')).toHaveLength(2)
  expect(detail!.open).toBe(false)
  detail!.open = true
  await expect.poll(() => toggled).toBe(true)
  message.set('更新后的文字')
  await expect
    .poll(() => host.querySelector('p.Text')!.textContent)
    .toBe('更新后的文字')
  host.style.visibility = 'hidden'
  expect(getComputedStyle(host.querySelector('p.Text')!).visibility).toBe(
    'hidden',
  )
})

test('零级不重复登记，一二级均有边界，查看关闭后保持节点与布局并清理边界', async () => {
  dispose = render(
    () => (
      <>
        <Piv>零级节点</Piv>
        <Heading>外部标题</Heading>
        <Page
          title="页面标题"
          subtitle="可见副标题"
          actions={<Button>页面动作</Button>}
        >
          <Flex>
            <Field label="多行">
              <TextArea value="内容" />
            </Field>
            <Field label="单选">
              <Select
                value="a"
                options={[{ value: 'a', label: '选项' }]}
              />
            </Field>
            <Checkbox label="确认" checked={false} />
            <Details summary="详情">正文</Details>
            <MessageBoard>反馈</MessageBoard>
            <Link href="/target">目标 链接正文说明</Link>
            <Label for="help-target" tooltip="字段帮助">
              字段
            </Label>
          </Flex>
        </Page>
        <ComponentIdentityMarkerStructureViewTrigger />
      </>
    ),
    host,
  )
  const page = host.querySelector<HTMLElement>('main.Page')!
  const headings = host.querySelectorAll<HTMLElement>('h1')
  const insideStyle = getComputedStyle(headings[1]!),
    outsideStyle = getComputedStyle(headings[0]!)
  for (const property of [
    'font-size',
    'font-weight',
    'color',
    'margin-top',
    'margin-bottom',
  ])
    expect(insideStyle.getPropertyValue(property)).toBe(
      outsideStyle.getPropertyValue(property),
    )
  expect(page.textContent).toContain('可见副标题')
  expect(page.textContent).toContain('链接正文说明')
  expect(page.querySelector('button')?.textContent).toBe('页面动作')
  expect(page.children).toHaveLength(2)
  await expect.poll(() => page.querySelector('[role="tooltip"]')).not.toBeNull()
  const originalNodes = [...page.querySelectorAll('*')]
  const bounds = page.getBoundingClientRect().toJSON()
  const names = [...componentBoundaries].map(boundary => boundary.componentName)
  for (const name of [
    'Page',
    'Flex',
    'Field',
    'TextArea',
    'Select',
    'Checkbox',
    'Details',
    'MessageBoard',
    'Link',
    'Label',
    'Help',
  ])
    expect(names).toContain(name)
  expect(names).not.toContain('Piv')
  toggleView()
  await expect
    .poll(() => document.querySelector('.StructureViewOverlay')?.textContent)
    .toContain('组织页面标题、说明、动作与内容')
  expect(
    document.querySelector('.StructureViewOverlay')?.textContent,
  ).toContain('组织内容方向')
  toggleView()
  await expect
    .poll(() => document.querySelector('.StructureViewOverlay:popover-open'))
    .toBeNull()
  expect([...page.querySelectorAll('*')]).toEqual(originalNodes)
  expect(page.getBoundingClientRect().toJSON()).toEqual(bounds)
})

test('页面异步标题说明及动作内容保留原有来源契约', async () => {
  let resolve!: (value: string) => void
  const title = createState(
    new Promise<string>(done => {
      resolve = done
    }),
  )
  const description = createState('初始副标题')
  let clicks = 0
  dispose = render(
    () => (
      <Loading fallback={<Piv>等待页面</Piv>}>
        <Page
          title={title}
          subtitle={description}
          actions={
            <Button
              onClick={() => {
                clicks++
              }}
            >
              执行动作
            </Button>
          }
        >
          <MessageBoard>页面正文</MessageBoard>
        </Page>
      </Loading>
    ),
    host,
  )
  expect(host.textContent).toContain('等待页面')
  resolve('异步标题')
  await expect
    .poll(() => host.querySelector('h1')?.textContent)
    .toBe('异步标题')
  expect(host.textContent).toContain('初始副标题')
  expect(host.textContent).toContain('页面正文')
  host.querySelector<HTMLButtonElement>('button')!.click()
  expect(clicks).toBe(1)
  description.set('更新副标题')
  title.set(Promise.resolve('更新标题'))
  await expect
    .poll(() => host.querySelector('h1')?.textContent)
    .toBe('更新标题')
  expect(host.textContent).toContain('更新副标题')
})

test('Page 使用 Main 提供一级内容，隐藏页标题时正文仍为二级', () => {
  const title = createState<string | undefined>('页面标题')
  let pageRoot: HTMLElement | undefined
  dispose = render(() => (
    <Page title={title} domRef={element => { pageRoot = element }}>
      <Section><Heading>正文主题</Heading></Section>
    </Page>
  ), host)

  const page = host.querySelector('main.Page.Main.Content')!
  expect(pageRoot).toBe(page)
  const sectionHeading = page.querySelector('section h2')!
  expect(host.querySelectorAll('main')).toHaveLength(1)
  expect(getComputedStyle(page).display).toBe('grid')
  expect(page.querySelector('h1')?.textContent).toBe('页面标题')
  expect(sectionHeading.textContent).toBe('正文主题')
  title.set(undefined)
  flush()
  expect(page.querySelector('h1')).toBeNull()
  expect(page.querySelector('section h2')).toBe(sectionHeading)
})
