# UIKit

SolidJS 基础组件与 hooks 组件库。

这个仓库当前重点不是做大而全的设计系统，而是沉淀一组写组件所需的基础抽象原子、组件写法、样式工具和本地验证方式。`Piv` 是当前最核心的 DOM 原子。

## 先看什么

如果你第一次阅读这个项目，建议按这个顺序看：

- [Architecture.md](Architecture.md)：项目架构入口，先用它理解层次、目录职责、模块边界和调用链。
- [AI Rules README](../ai-rules/README.md)：AI 写法约束入口，先读它来理解规则体系，再按领域进入具体规则文件。
- [src/components/Piv/Piv.tsx](src/components/Piv/Piv.tsx)：当前最核心的 DOM 原子，理解 class、style、htmlProps、on、domRef 和 plugins 的消费顺序。
- [src/components/kits/Button/Button.tsx](src/components/kits/Button/Button.tsx)：当前组件定义示例，展示 `kit(definition, core)` 如何集中共同机制，让本体直接表达分类、状态和 `Piv`。

更细的职责边界写在对应源码文件的文件头注释里。README 只保留项目入口信息，不展开实现细节。

创建组件或安排样式前，读 [组件职责与样式归属](docs/guide/组件职责与样式归属.md)：先确定领域与文件落点，再区分组织、信息展示和 UIKit 基础能力。

Props 与 Controller 的缓冲层约定见[组件 Props 与 Controller 状态](docs/guide/组件Props与Controller状态.md)：构建使用 Props，特殊运行期需求通过 Controller 操作同一字段 State；仅注入有效组件 ref 时启用通用 Component Props Director，普通组件直接执行原核心；公开界面组件统一经 kit 接入，各自的 .controllers 仅含已接入实例，底层渲染与 kit 自身基础设施保持原职责。

## 语义组件

当前列表与组合方式见 [语义组件](docs/guide/语义组件.md)。Article 声明独立正文，Divider 表达信息内容的分割。普通阅读卡片由外层 Card 承载 Article。其他组合先按 [组件嵌套](docs/guide/组件嵌套.md) 说明这次界面的实际关系。

## 组件结构查看

- [组件定位框](docs/guide/组件结构查看.md)：组件以`ComponentIdentityMarker`声明边界与用途，App手动放入`ComponentIdentityMarkerStructureViewTrigger`。开关初始关闭，开启后显示框内标注并弱化内容；Text与Heading的原文字显示为空但保留排版，自定义组件按Guide接入。Dev的`/examples/button`可直接体验。

## 项目结构

```txt
src/
  components/    Piv、kits、plugins 与组件共用能力
  hooks/         对外 hooks
  style-system/  Rule 登记、Token 与静态样式编译
  css/           当前仍在服役的静态 CSS
  app/           本地 Example 浏览应用
  types/         全局类型补丁
  index.ts       包根发布入口
../ai-rules/     AI 写法约束项目，入口是 ../ai-rules/README.md
```

详细结构说明见 [Architecture.md](Architecture.md)。

`src/app/example-dashboard` 不是正式业务项目，而是用索引和独立详情 URL 浏览组件库验收 Example 的本地应用。

## 技术栈

- SolidJS
- TypeScript
- Vite
- Bun

## 本地命令

源码中的 `@/` 指向 `src/`。跨目录代码模块引用使用 `@/`，同目录文件保留 `./`；CSS 等资源导入保留相对路径。开发与测试共用路径映射；发布构建会将类型声明中的别名改写为相对路径，使用方无需配置此别名。

包的开发与发布出口均读取 `dist`。本地关联 UIKit 的项目需要先执行 `bun run build`；修改 UIKit 后重新构建，不再通过包出口直接读取源码。UIKit 自身的开发服务器继续直接使用源码。

```bash
bun run dev
bun run build
```

`bun run build` 会同时执行 Vite 构建和类型声明检查，是提交前最基本的验证命令。

## 发布入口

包名是 `@edsolater/uikit`。

对外导出从 [src/index.ts](src/index.ts) 进入，组件和 hooks 分别由 `src/components`、`src/capabilities` 汇总导出。
Style System 使用独立入口 `@edsolater/uikit/style-system`，提供 `rules`、`key`、Token 模型、Mixin 和挂载能力；用法见 [样式文件写法](docs/style/样式文件写法.md#登记与挂载)。
