/**
 * Navigation 的旅行目的地示例。
 *
 * 在省份、城市和景点之间切换，显示当前路径和同层位置。
 *
 * 逐层返回时，可以核对每层是否仍停在离开时选中的地点。
 */
import { For, val } from '@/foundation'
import { Button } from '@/components/kits/Button/Button'
import { Card } from '@/components/kits/Card/Card'
import { Flex } from '@/components/kits/Flex/Flex'
import { Heading } from '@/components/kits/Heading/Heading'
import { Text } from '@/components/kits/Text/Text'
import { kit, type KitProps } from '@/components/tools/kit'
import { configPlugin } from '../../../tools/configPlugin'
import { focusable } from '../../focusable/focusable'
import { navigation } from '../navigation'

/** 用完整路径标识目的地，景点没有下一层。 */
const destinations: Record<string, string[]> = {
  浙江: ['杭州', '宁波', '绍兴'],
  江苏: ['南京', '苏州', '扬州'],
  福建: ['福州', '厦门', '泉州'],
  '浙江 / 杭州': ['西湖', '灵隐寺', '西溪湿地'],
  '浙江 / 宁波': ['天一阁', '东钱湖', '老外滩'],
  '浙江 / 绍兴': ['鲁迅故里', '沈园', '兰亭'],
  '江苏 / 南京': ['中山陵', '明孝陵', '玄武湖'],
  '江苏 / 苏州': ['拙政园', '虎丘', '平江路'],
  '江苏 / 扬州': ['瘦西湖', '个园', '何园'],
  '福建 / 福州': ['三坊七巷', '鼓山', '西湖公园'],
  '福建 / 厦门': ['鼓浪屿', '南普陀寺', '环岛路'],
  '福建 / 泉州': ['开元寺', '清源山', '洛阳桥'],
}

/**
 * 在省、市和景点之间逐层进退，查看返回时恢复的地点。
 * @example
 * const view = <TravelDestinationsExample />
 * // 挂载后聚焦卡片，依次按 →、Enter、→、Enter，显示“江苏 / 苏州 / 拙政园”。
 * // 按 Esc 回到“江苏 / 苏州”，再按 Esc 回到“江苏”。
 */
export const TravelDestinationsExample = kit<KitProps>(
  {
    name: 'TravelDestinationsExample',
    componentDescription: '浏览分层目的地',
  },
  // 列表、路径和操作共用一个导航控制器。
  () => {
    const { plugin: navigation_, controller } = configPlugin(navigation<string>, {
      items: ['浙江', '江苏', '福建'],
      getChildren: path => destinations[path]?.map(name => `${path} / ${name}`),
    })
    const { current, currentIndex, items } = controller

    return (
      <Card
        class="example-card"
        use={[navigation_, focusable()]}
        htmlProps={{ role: 'group', 'aria-label': '旅行目的地', 'aria-describedby': 'navigation-keys' }}
        on={{
          // 鼠标选完地点后可直接按键，Tab 进入的按钮保留原生焦点。
          click: ({ element, event }) => {
            if (event.detail > 0) element.focus()
          },
        }}
      >
        <Flex $col>
          <Heading>Navigation</Heading>
          <Text id="navigation-keys">
            点击卡片或用 Tab 聚焦。方向键切换地点，Home 和 End 跳到首尾，Enter 进入下一级，Esc 返回。
          </Text>
          <Text htmlProps={{ 'aria-live': 'polite' }}>
            <Text strong>{current}</Text> · 第 {val(currentIndex)! + 1} 项，共 {val(items).length} 项
          </Text>
          <Flex>
            <For each={items}>
              {
                // 按钮只显示地名，点击时按完整路径定位。
                path => (
                  <Button
                    small
                    appearance={val(current) === path ? 'filled' : 'outlined'}
                    htmlProps={{ 'aria-current': val(current) === path ? 'location' : 'false' }}
                    onClick={() => controller.goTo(path)}
                  >
                    {path.split(' / ').at(-1)}
                  </Button>
                )
              }
            </For>
          </Flex>
          <Flex>
            <Flex>
              <Button disabled={val(currentIndex) === 0} onClick={controller.previous}>上一项</Button>
              <Button disabled={val(currentIndex) === val(items).length - 1} onClick={controller.next}>下一项</Button>
            </Flex>
            <Flex>
              <Button disabled={!val(current)!.includes(' / ')} onClick={controller.back}>返回上一级</Button>
              <Button filled disabled={!destinations[val(current)!]} onClick={() => controller.enter()}>
                进入下一级
              </Button>
            </Flex>
          </Flex>
        </Flex>
      </Card>
    )
  },
)
