// @vitest-environment jsdom

import { val, untrack } from '@/foundation'
import { render } from '@solidjs/web'
import { expect, test } from 'vitest'
import { Piv } from '../../Piv/Piv'
import { UIKitRoot } from '../../kits/UIKitRoot/UIKitRoot'
import { kit, type KitProps } from './kit'
import { useNestingLevel, type NestingLevel } from './nestingLevel'

test('层级按组件定义查找祖先，保留显式起点、上限和根边界', () => {
  type LevelProps = KitProps & { level?: NestingLevel }
  function createLevelledKit(maxNestingLevel?: number) {
    const Component = kit<LevelProps>(
      { name: 'LevelledKit', maxNestingLevel },
      props => {
        const level = useNestingLevel(Component, untrack(() => val(props.level)))
        return <Piv htmlProps={{ 'data-level': level }}>{props.children}</Piv>
      },
    )
    return Component
  }

  const Branch = createLevelledKit()
  const SameName = createLevelledKit()
  const Capped = createLevelledKit(3)
  const host = document.createElement('div')
  const dispose = render(() => {
    expect(() => useNestingLevel(Branch)).toThrow('必须在传入的 Kit 组件自身的渲染中调用')
    return (
      <UIKitRoot>
        <Branch>
          <SameName>
            <Branch>左侧</Branch>
            <Branch level={4}>
              显式层级
              <Branch>显式层级的后代</Branch>
            </Branch>
            <Branch>右侧</Branch>
          </SameName>
          <Branch>普通后代</Branch>
        </Branch>
        <Capped level={2}>
          <Capped>
            <Capped>达到上限</Capped>
          </Capped>
        </Capped>
      </UIKitRoot>
    )
  }, host)
  try {
    expect(() => render(() => <UIKitRoot />, document.createElement('div'))).toThrow('只能挂载一个 UIKitRoot')
    const levels = [...host.querySelectorAll('[data-level]')].map(node => node.getAttribute('data-level'))
    expect(levels).toEqual(['1', '1', '2', '4', '5', '2', '2', '2', '3', '3'])
  } finally {
    dispose()
  }
})
