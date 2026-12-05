/**
 * NavigationRegion 组织具名导航区域。
 *
 * 提供原生 nav 身份与区域说明。
 *
 * 具体链接与导航内容由调用方组合。
 */
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import {
  componentName,
  navigationRegionPropDefinition,
  type NavigationRegionProps,
  type NavigationRegionController,
} from './NavigationRegion.prop'

import './NavigationRegion.style'

/**
 * 组织具名导航区域。
 */
export const NavigationRegion = kit<
  NavigationRegionProps,
  NavigationRegionController,
  typeof navigationRegionPropDefinition,
>(
  {
    name: componentName,
    componentDescription: '组织具名导航区域',
    propDefinition: navigationRegionPropDefinition,
  },
  (props, { name }) => {
    return (
      <Piv as="nav" shadowProps={props} class={name}>
        {props.children}
      </Piv>
    )
  },
)
