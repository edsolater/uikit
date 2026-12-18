/**
 * Link 的原生导航示例。
 *
 * 展示页内锚点和另开页面。
 *
 * 让使用者验证链接行为，不把卡片外观误当导航能力。
 */
import { Flex, Heading, Link, Text } from '../../..'
/**
 * 展示访问页内目标与另开页面的链接行为。
 * @returns 不同跳转方式的链接
 * @example
 * <NavigationTargetsExample /> // 对照页内跳转和另开页面
 */
export function NavigationTargetsExample() {
  const target = '链接目标'
  return (
    <Flex $col>
      <Link href={'#' + encodeURIComponent(target)}>
        跳到示例章节
      </Link>
      <Link href="https://example.com" openInNewTab>
        在新页面打开示例网站
      </Link>
      <Heading>{target}</Heading>
      <Text>链接内容由调用方组合，不自带卡片皮肤。</Text>
    </Flex>
  )
}
