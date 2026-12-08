/** 在文字旁比较三种图形，并展示设置图标的两种画法。 */
import { Flex, Icon, Text, Heading, kit, kitPropDefinition, type KitProps, navigationLink, settings, soundWave } from '@/components'

export const IconVariantsExample = kit<KitProps, { props: object }, typeof kitPropDefinition>(
  {
    name: 'IconVariantsExample',
    componentDescription: '比较图标形状及填充',
    propDefinition: kitPropDefinition,
  },
  () => (
    <Flex $col>
      <Heading><Icon shape={settings} /> 项目设置</Heading>
      <Flex $gap="compact">
        <Icon shape={navigationLink} />
        <Text>打开项目</Text>
      </Flex>
      <Flex $gap="compact">
        <Icon shape={settings} />
        <Text>设置（轮廓）</Text>
      </Flex>
      <Flex $gap="compact">
        <Icon shape={settings} filled />
        <Text>设置（填充）</Text>
      </Flex>
      <Flex $gap="compact">
        <Icon shape={soundWave} />
        <Text>音频</Text>
      </Flex>
    </Flex>
  ),
)
