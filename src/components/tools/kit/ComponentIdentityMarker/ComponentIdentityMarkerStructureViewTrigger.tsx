/**
 * ComponentIdentityMarkerStructureViewTrigger 是 ComponentIdentityMarker 结构查看模式的激活器。
 *
 * 初始关闭，点击后才显示覆盖层；卸载时释放本次查看。
 *
 * 当前以内容之外的浮动按钮呈现，并保持清晰，随时能够关闭查看。
 */
import { createState, val, Show } from '@/foundation'
import { fixed } from '../../../plugins/kits/position/position'
import { Button } from '../../../kits/Button/Button'
import { StructureViewControl } from './ComponentIdentityMarker'
import { StructureViewOverlay } from './StructureViewOverlay'
import './ComponentIdentityMarkerStructureViewTrigger.style'

/**
 * 手动加载组件定位框开关，切换不重建原组件。
 * @returns 结构查看开关
 * @example
 * <ComponentIdentityMarkerStructureViewTrigger /> // 点击后切换定位框
 */
export function ComponentIdentityMarkerStructureViewTrigger() {
  let control!: HTMLButtonElement
  const enabled = createState(false)
  return (
    <StructureViewControl value={true}>
      <Button
        class="ComponentIdentityMarkerStructureViewTrigger"
        use={fixed({ zIndex: 2147483647 })}
        filled
        label="切换组件定位框"
        domRef={element => {
          control = element
        }}
        htmlProps={{ 'aria-pressed': val(enabled) ? 'true' : 'false' }}
        onClick={() => {
          enabled.set(current => !current)
        }}
      >
        {val(enabled) ? '关闭组件定位框' : '打开组件定位框'}
      </Button>
      <Show when={enabled}>
        <StructureViewOverlay control={control} />
      </Show>
    </StructureViewControl>
  )
}
