/**
 * StableCell 是自然内容的稳定尺寸容器。
 *
 * 连接内容、普通对象尺寸记忆与空间变化，独立于具体行列布局。
 *
 * 独立实例在内容就绪前使用本地占位；Table 等共享布局汇集各格实测后统一分配空间。
 */
import { createEffect, createState, onCleanup, state, untrack, val } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { Block } from '../Block/Block'
import { kit, type KitComponent } from '../../tools/kit'
import {
  componentName,
  stableCellPropDefinition,
  type StableCellProps,
  type StableCellController,
} from './StableCell.prop'
import { createStableCellMemory } from './stableCellMemory'
import { bindStyleConfig } from '../../tools/styleConfig'
import { stableCellSizeStyleConfig, stableCellStyleConfig } from './StableCell.style'

/**
 * 按有效布局作用域观察自然内容，卸载只释放本次观察。
 */
export const StableCell: KitComponent<{ props: StableCellProps; controller: StableCellController }> = kit(
  {
    name: componentName,
    componentDescription: '稳定内容尺寸',
    propDefinition: stableCellPropDefinition,
    $styleConfig: stableCellStyleConfig,
  },
  (props, { name }) => {
    /** 调用方提供的记录器。共享布局从这里读取多个格子的测量结果，统一分配空间。 */
    const sharedMemory = untrack(() => props.memory)
    /** 独立实例对尺寸结果的订阅版本。 */
    const revision = sharedMemory ? undefined : createState(0, { ownedWrite: true })
    /**
     * 独立模式自行持有尺寸能力。
     */
    const memory = sharedMemory ?? createStableCellMemory(() => revision!.set(value => value + 1))
    /**
     * 独立实例同时记录自身高度；表头等共享实例保留调用方分组。
     */
    const identity = state(() =>
      sharedMemory
        ? props.identity
        : { ...props.identity, heightKey: props.identity.heightKey ?? props.identity.source },
    )
    /** 独立使用时，内容就绪前以记忆或估计占位。共享模式由外部布局分配空间，每格只交付实测。 */
    const $placeholderSizeStyle = sharedMemory ? undefined : bindStyleConfig(stableCellSizeStyleConfig, {
      /**
       * 等待内容期间，只为调用方没有指定的维度提供占位值。
       */
      get $styleConfig() {
        if (val(props.ready) ?? true) return undefined
        val(revision)
        /** 同一次尺寸读取使用当前身份的一对键。 */
        const { widthKey, heightKey } = val(identity)
        /** 独立实例在内容就绪前使用的占位尺寸。 */
        const $placeholderSize = memory.read([widthKey], [heightKey!])
        /** 显式尺寸由公共配置绑定，占位只补充未指定的维度。 */
        const $styleConfig = props.$styleConfig
        return {
          $width: val($styleConfig?.$stableCellWidth) === undefined ? $placeholderSize.widths[0] : undefined,
          $height: val($styleConfig?.$stableCellHeight) === undefined ? $placeholderSize.heights[0] : undefined,
        }
      },
    })
    /** 实际空间容器。 */
    const root = createState<HTMLElement | undefined>(undefined, { ownedWrite: true })
    /** 自然内容，不承担外部布局分配。 */
    const content = createState<HTMLElement | undefined>(undefined, { ownedWrite: true })
    createEffect(
      () => [val(root), val(content), val(props.scope), val(identity), val(props.ready) ?? true] as const,
      ([element, natural, scope, identity, ready]) => {
        if (!element || !natural) return
        memory.use(scope)
        return ready ? memory.observe(element, natural, identity) : undefined
      },
    )
    onCleanup(() => {
      if (!sharedMemory) memory.dispose()
    })
    return (
      <Block
        shadowProps={$placeholderSizeStyle ? [props, $placeholderSizeStyle] : props}
        class={name}
        domRef={element => {
          root.set(element)
          return () => memory.release(element)
        }}
      >
        <Piv
          class="StableCell-content"
          domRef={element => {
            content.set(element)
          }}
        >
          {props.children}
        </Piv>
      </Block>
    )
  },
)
