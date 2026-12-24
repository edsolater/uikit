import 'dockview/dist/styles/dockview.css'
import {
  boundaryColorTheme,
  brandColorTheme,
  canvasColorTheme,
  contentColorTheme,
  rules,
  surfaceColorTheme,
} from '@/style-system'

rules('[data-plugin~="flow-area"]', {
  position: 'relative',
  'min-block-size': '16rem',
})
rules('[data-plugin~="flow-area"] > .flow-layout', {
  position: 'absolute',
  inset: 0,
})
rules('.flow-layout .dv-dockview', {
  'color-scheme': 'inherit',
  '--dv-group-view-background-color': canvasColorTheme,
  '--dv-tabs-and-actions-container-background-color': surfaceColorTheme,
  '--dv-activegroup-visiblepanel-tab-background-color': canvasColorTheme,
  '--dv-inactivegroup-visiblepanel-tab-background-color': canvasColorTheme,
  '--dv-activegroup-hiddenpanel-tab-background-color': surfaceColorTheme,
  '--dv-inactivegroup-hiddenpanel-tab-background-color': surfaceColorTheme,
  '--dv-activegroup-visiblepanel-tab-color': contentColorTheme,
  '--dv-inactivegroup-visiblepanel-tab-color': contentColorTheme,
  '--dv-activegroup-hiddenpanel-tab-color': contentColorTheme,
  '--dv-inactivegroup-hiddenpanel-tab-color': contentColorTheme,
  '--dv-tab-divider-color': boundaryColorTheme,
  '--dv-sash-color': boundaryColorTheme,
  '--dv-active-sash-color': brandColorTheme,
})
rules('.flow-layout .flow-content', { 'block-size': '100%' })
rules('.flow-layout .flow-content > [data-plugin~="flow"]', {
  'block-size': '100%',
  overflow: 'auto',
})
