/** 显式字段组合的原生标签关联和隔离。 */
import { expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createState, flush, render, val, type Source } from '@/foundation'
import { cssRoot } from '@/style-system'
import { Piv } from '../../Piv/Piv'
import { useController } from '../../tools/kit'
import { Field } from './Field'
import type { FieldController } from './Field.prop'
import { Label } from '../Label/Label'
import { Input } from '../Input/Input'
import { InputRange } from '../InputRange/InputRange'
import { Select } from '../Select/Select'

test('各字段自动关联，点击标题聚焦自己的控件', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const dispose = render(
    () => (
      <>
        <Field label="文字">
          <Input />
        </Field>
        <Field label="范围">
          <InputRange />
        </Field>
        <Field>
          <Label>选项</Label>
          <Select value="a" options={[{ value: 'a', label: '甲' }]} />
        </Field>
      </>
    ),
    host,
  )
  try {
    const labels = [...host.querySelectorAll('label')],
      controls = [...host.querySelectorAll('input,select')]
    expect(new Set(controls.map(control => control.id)).size).toBe(3)
    for (let i = 0; i < labels.length; i++) {
      expect(labels[i]!.htmlFor).toBe(controls[i]!.id)
      await userEvent.click(labels[i]!)
      expect(document.activeElement).toBe(controls[i])
    }
  } finally {
    dispose()
    host.remove()
  }
})

test('字段说明跟随来源更新和替换', async () => {
  // 缺少锚点样式时，立即打开的说明会盖住触发按钮，拦截真实指针。
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const host = document.body.appendChild(document.createElement('main'))
  const tooltip = createState<string | undefined>('初始说明')
  /** 替换说明来源时保持同一个字段实例。 */
  let field!: FieldController
  const dispose = render(
    () => (
      <Field label="名称" tooltip={tooltip} ref={controller => { field = controller }}>
        <Input />
      </Field>
    ),
    host,
  )
  try {
    const surface = () => host.querySelector<HTMLElement>('[role="tooltip"]')
    await userEvent.hover(host.querySelector('button')!)
    await expect.poll(() => surface()?.textContent).toBe('初始说明')
    tooltip.set('更新说明')
    flush()
    expect(surface()?.textContent).toBe('更新说明')

    /** 新来源接管已经打开的说明。 */
    const replacement = createState('替换说明')
    const ordinary = createState<string | undefined>('更新说明')
    ordinary.set(replacement)
    field.props('tooltip').set(replacement)
    flush()
    expect(surface()?.textContent).toBe('替换说明')
    expect(val(tooltip)).toBe('替换说明')
    ordinary.set('输入继续变化')
    tooltip.set('输入继续变化')
    flush()
    expect(surface()?.textContent).toBe(val(ordinary))
    replacement.set('新来源继续变化')
    flush()
    expect(surface()?.textContent).toBe(val(ordinary))
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})

test('嵌套字段以同一 Controller 共享身份，内容函数可将身份交给原生控件', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const editorId = createState('inner-field')
  let fromRef!: FieldController
  let fromChildren!: FieldController
  let fromContext: FieldController | undefined

  function NativeInput(props: { id: Source<string | undefined> }) {
    fromContext = useController(Field)
    return <Piv as="input" id={props.id} />
  }

  const dispose = render(
    () => (
      <Field label="外层" id="outer-field">
        <Input />
        <Field label="内层" id={editorId} ref={controller => { fromRef = controller }}>
          {controller => {
            fromChildren = controller
            const { id } = controller
            return <NativeInput id={id} />
          }}
        </Field>
      </Field>
    ),
    host,
  )
  try {
    const [outerLabel, innerLabel] = host.querySelectorAll('label')
    const [outerInput, innerInput] = host.querySelectorAll('input')
    expect(fromChildren).toBe(fromRef)
    expect(fromContext).toBe(fromRef)
    expect(outerLabel?.control).toBe(outerInput)
    expect(outerInput?.id).toBe('outer-field')
    expect(innerLabel?.control).toBe(innerInput)
    expect(innerInput?.id).toBe('inner-field')

    editorId.set('renamed-field')
    flush()
    expect(host.querySelectorAll('input')[1]).toBe(innerInput)
    expect(innerInput?.id).toBe('renamed-field')
    fromRef.props('label').set('新的内层标题')
    flush()
    expect(innerLabel?.textContent).toBe('新的内层标题')
    expect(innerLabel?.htmlFor).toBe('renamed-field')
    expect(innerInput?.id).toBe('renamed-field')
    expect(host.querySelectorAll('input')[1]).toBe(innerInput)
    await userEvent.click(innerLabel!)
    expect(document.activeElement).toBe(innerInput)

    fromRef.props('label').set(undefined)
    flush()
    expect(host.querySelectorAll('label')).toHaveLength(1)
    fromRef.props('label').set('恢复的内层标题')
    flush()
    const [restoredLabel] = [...host.querySelectorAll('label')].slice(1)
    expect(restoredLabel?.textContent).toBe('恢复的内层标题')
    expect(restoredLabel?.htmlFor).toBe(innerInput?.id)
    fromRef.props('label').set('')
    flush()
    expect(host.querySelectorAll('label')).toHaveLength(2)
    expect(host.querySelectorAll('label')[1]?.textContent).toBe('')
  } finally {
    dispose()
    host.remove()
  }
})
