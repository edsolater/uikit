# Link 插件

`use={link({ href })}` 通过 Piv 的 `wrapOutside` 在目标外创建原生锚点，保留原宿主、属性和 DOM 引用。Link 组件直接创建同样的锚点。两种用法都由浏览器处理普通导航和修饰键。

链接的颜色和指针反馈服务于整个可导航区域。由锚点用 `a.Link > *` 让每一个直属元素采用链接颜色和指针。更深层的元素仍按自身规则和正常 CSS 继承显示。包含独立按钮或链接的内容应分别提供操作入口，避免嵌套交互控件。

地址已知时，`openInNewTab` 支持直接传入布尔值或响应式来源。当前值为 `true` 时，Link 设置原生 `target="_blank"` 和 `rel="noopener noreferrer"`；改为 `false` 或 `undefined` 时，插件不再提供这两项设置；若没有其他声明，则恢复原生默认导航。

```tsx
<Heading use={link({ href: projectUrl })}>项目名称</Heading>
```

还没有可访问地址时，使用 `use={link({ resolveHref })}`。返回的 Promise 有地址时导航，返回 undefined 时留在当前页面。组件卸载后，未完成的结果不会触发导航。

Link 通过 Clickable 默认启用防重入。同一链接的异步动作完成前忽略重复触发，动作结束后可再次激活。
