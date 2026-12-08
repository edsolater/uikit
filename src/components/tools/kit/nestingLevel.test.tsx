// @vitest-environment jsdom

import { render } from '@solidjs/web'
import { expect, test } from 'vitest'
import { Piv } from '../../Piv/Piv'
import { UIKitRoot } from '../../kits/UIKitRoot/UIKitRoot'
import { kit, kitPropDefinition, type KitProps } from './kit'
import { useNestingLevel, type NestingLevel } from './nestingLevel'

test('层级按组件定义查找祖先，保留显式起点、上限和独立应用根', () => {
  type LevelProps = KitProps & { level?: NestingLevel }
  const propDefinition = { ...kitPropDefinition, level: 'only-through-prop' } as const
  function createLevelledKit(maxNestingLevel?: number) {
    const Component = kit<LevelProps, { props: object }, typeof propDefinition>(
      { name: 'LevelledKit', propDefinition, maxNestingLevel },
      props => {
        const level = useNestingLevel(Component, props.level)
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
          <UIKitRoot><Branch>独立根</Branch></UIKitRoot>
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
    const levels = [...host.querySelectorAll('[data-level]')].map(node => node.getAttribute('data-level'))
    expect(levels).toEqual(['1', '1', '2', '4', '5', '2', '1', '2', '3', '3'])
  } finally {
    dispose()
  }
})
