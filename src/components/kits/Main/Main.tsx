import { kit } from '../../tools/kit'
import { Content } from '../Content/Content'
import { componentName, mainPropDefinition, type MainController, type MainProps } from './Main.prop'

/** 页面的主要内容，以原生 main 建立一级 Content。 */
export const Main = kit<MainProps, MainController, typeof mainPropDefinition>(
  {
    name: componentName,
    componentDescription: '页面主要内容',
    propDefinition: mainPropDefinition,
  },
  (props, { name }) => (
    <Content as="main" shadowProps={props} class={name}>
      {props.children}
    </Content>
  ),
)
