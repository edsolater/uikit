/** 用同一份天气预报比较桌面面板的材质与可读性。 */
import { Button, Grid, InputRange, Piv, kit, type KitProps } from '@/components'
import { createState, For, source, val } from '@/foundation'
import { frostedAcrylicDefaults } from './frostedAcrylic.defaults'
import { previewConfig, type FrostedAcrylicSettings, type PreviewConfig } from './frostedAcrylic.example.style'

const dense = { radius: 20, tintRGB: '245 248 255', edgeWidth: 0.5, edgeOpacity: 100, blur: 36, saturation: 140, contrast: 85, tint: 48, grain: 40 }
const fine = { ...dense, grain: 8 }
const vivid = { ...fine, saturation: 180 }
const acrylic = { ...vivid, tintRGB: '248 249 255', blur: 48, contrast: 75, tint: 60 }
const materials = [
  { id: 'default', label: '默认参数', settings: frostedAcrylicDefaults },
  { id: 'dense', label: 'A 加厚磨砂', settings: dense },
  { id: 'fine', label: 'B 细砂', settings: fine },
  { id: 'vivid', label: 'C 鲜彩细砂', settings: vivid },
  { id: 'acrylic', label: 'D 亚克力', settings: acrylic },
  { id: 'rim', label: 'E 亮边亚克力', settings: acrylic },
  { id: 'thick', label: 'F 厚亚克力', settings: { ...acrylic, blur: 64, saturation: 220, contrast: 70, tint: 72, grain: 6 } },
]

const controls = [
  { key: 'edgeWidth', label: '边缘厚度', max: 2, step: 0.1, unit: 'px' },
  { key: 'edgeOpacity', label: '高光强度', max: 100, step: 1, unit: '%' },
  { key: 'blur', label: '模糊半径', max: 96, step: 1, unit: 'px' },
  { key: 'tint', label: '底色不透明度', max: 100, step: 1, unit: '%' },
  { key: 'saturation', label: '饱和度', max: 300, step: 1, unit: '%' },
  { key: 'contrast', label: '对比度', max: 150, step: 1, unit: '%' },
  { key: 'grain', label: '颗粒强度', max: 100, step: 1, unit: '%' },
  { key: 'radius', label: '圆角半径', max: 64, step: 1, unit: 'px' },
] as const

const WeatherPanel = kit<KitProps<{ $styleConfig: PreviewConfig }>>(
  { name: 'FrostedAcrylicWeatherPanel', componentDescription: '预览当前磨砂亚克力配方', $styleConfig: previewConfig },
  props => <Piv class="frosted-acrylic-weather" shadowProps={props}>{props.children}</Piv>,
)

const forecast = [
  ['今天', '晴', '10%', '15° – 26°'],
  ['明天', '多云', '20%', '16° – 25°'],
  ['周五', '小雨', '70%', '14° – 22°'],
  ['周六', '阵雨', '45%', '15° – 23°'],
  ['周日', '晴', '5%', '16° – 27°'],
]

export const FrostedAcrylicExample = kit<KitProps>(
  { name: 'FrostedAcrylicExample', componentDescription: '在同一份预报上比较磨砂亚克力' },
  () => {
    const material = createState('default')
    const settings = createState<FrostedAcrylicSettings>(frostedAcrylicDefaults)
    return (
      <Piv class="frosted-acrylic-example">
        <Piv class="frosted-acrylic-landscape">
          <WeatherPanel $material={settings} htmlProps={{ 'data-frosted-acrylic': material }}>
            <Piv class="frosted-acrylic-current">
              <Piv>
                <strong class="frosted-acrylic-location">大理 · 洱海</strong>
                <Piv>晴　西南风 2 级</Piv>
              </Piv>
              <span class="frosted-acrylic-temperature">24°</span>
            </Piv>
            <Piv class="frosted-acrylic-forecast">
              <For each={forecast}>
                {([day, sky, rain, range]) => (
                  <>
                    <strong>{day}</strong>
                    <span>{sky}</span>
                    <span class="frosted-acrylic-rain">{rain}</span>
                    <span>{range}</span>
                  </>
                )}
              </For>
            </Piv>
          </WeatherPanel>
        </Piv>
        <Grid $columns="repeat(auto-fit, minmax(8rem, 1fr))" $responsive={false} label="磨砂亚克力配方">
          <For each={materials}>
            {item => {
              const selected = source(material, value => value === item.id)
              return (
                <Button
                  small
                  filled={selected}
                  htmlProps={{ 'aria-pressed': source(selected, on => on ? 'true' : 'false') }}
                  onClick={() => {
                    material.set(item.id)
                    settings.set(item.settings)
                  }}
                >
                  {item.label}
                </Button>
              )
            }}
          </For>
        </Grid>
        <Piv class="frosted-acrylic-adjustments">
          <For each={controls}>
            {({ key, label, max, step, unit }) => {
              const value = settings[key]
              return (
                <Piv>
                  <Piv class="frosted-acrylic-setting">
                    <span>{label}</span>
                    <strong>{val(value)}{unit}</strong>
                  </Piv>
                  <InputRange
                    htmlProps={{ 'aria-label': label, min: 0, max, step, value }}
                    on={{
                      input: ({ element }) => {
                        const next = (element as HTMLInputElement).valueAsNumber
                        settings.set(current => ({ ...current, [key]: next }))
                      },
                    }}
                  />
                </Piv>
              )
            }}
          </For>
        </Piv>
      </Piv>
    )
  },
)
