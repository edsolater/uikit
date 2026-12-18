/**
 * 展示同一篇故事中的场景转场。
 *
 * 用 Divider 标记叙事从渡轮靠岸切到档案室的断点。
 *
 * 两幕同属一篇正文。
 */
import { Article, Card, Divider } from '../../..'

/**
 * 用同一张船票连起前后两幕。
 * @returns 两幕之间的分隔效果
 * @example
 * <SceneTransitionExample /> // 两段故事之间显示分隔线
 */
export function SceneTransitionExample() {
  return (
    <Card>
      <Article>
        渡轮靠岸，她把船票夹进日记，提着箱子走下舷梯。
        <Divider />
        档案员摊开一本受潮的日记，褪色的船票滑了出来。捐赠人说，那是外婆离岛那天的票。
      </Article>
    </Card>
  )
}
