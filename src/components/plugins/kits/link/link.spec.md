# Link 插件

`link({ href })` 为宿主提供原生 `a`、目标地址和导航样式。普通链接由浏览器处理修饰键。Link 组件直接用这个插件构建。

地址已知时，`openInNewTab` 支持直接传入布尔值或响应式来源。当前值为 `true` 时，Link 设置原生 `target="_blank"` 和 `rel="noopener noreferrer"`；改为 `false` 或 `undefined` 时，插件不再提供这两项设置；若没有其他声明，则恢复原生默认导航。

```tsx
<Heading use={link({ href: projectUrl })}>项目名称</Heading>
```

还没有可访问地址时，使用 `link({ resolveHref })`。返回的 Promise 有地址时导航，返回 undefined 时留在当前页面。组件卸载后，未完成的结果不会触发导航。

Link 通过 Clickable 默认启用防重入。同一链接的异步动作完成前忽略重复触发，动作结束后可再次激活。
