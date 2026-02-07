# CAD 平台化实施记录 Step 5 —— /sketcher 路由打通到 sketcher-ui 包

日期：2025-11-19  
目标：让平台壳的 `/sketcher` 路由真正通过依赖的方式调用 `@ns-cad/sketcher-ui` 包中的组件，完成从「平台壳 → 子模块包」的最小打通，同时为后续更多 `@ns-cad/*` 包的接入预留工程配置。

## 本步范围

- 在 `apps/web` 中引入 `@ns-cad/sketcher-ui` 作为依赖。
- 在 Vite 配置中为 `@ns-cad/sketcher-*` 包增加路径别名，方便直接从包名导入源码。
- 调整路由表，将 `/sketcher` 路由指向 `@ns-cad/sketcher-ui` 导出的 `SketcherPage` 组件。
- 仅完成工程连通性，不改变旧版静态 Sketcher 的使用方式。

## 具体改动内容

### 1. 为 web 应用新增 sketcher-ui 依赖

修改文件：`apps/web/package.json`

- 在 `dependencies` 中新增：

```json
"@ns-cad/sketcher-ui": "0.1.0"
```

- 其余依赖（`react`、`react-router-dom`、`antd` 等）保持不变。

> 说明：版本号与 `packages/sketcher-ui/package.json` 保持一致，便于未来按版本管理模块。  
> 完成后，在仓库根目录执行一次 `pnpm install`，会把 `@ns-cad/sketcher-ui` 作为 workspace 包链接到 `apps/web`。

### 2. 在 Vite 中为 @ns-cad 包增加别名

修改文件：`apps/web/vite.config.ts`

- 在 `resolve.alias` 中新增映射：
    - `"@ns-cad/sketcher-ui": path.resolve(__dirname, "../../packages/sketcher-ui/src")`
    - `"@ns-cad/sketcher-core": path.resolve(__dirname, "../../packages/sketcher-core/src")`

目的与效果：

- 允许在 web 应用中直接通过包名引入源码：
    - `import SketcherPage from "@ns-cad/sketcher-ui";`
- 与根级 `tsconfig.base.json` 中的 `paths` 配置保持方向一致（后者主要服务 TypeScript 类型解析），Vite 则负责运行时模块解析。
- 未来如果为其他模块（如 `dwg-converter`, `cad-linter`）创建包，也可以采用同样的命名与 alias 方式。

### 3. 将 /sketcher 路由指向 SketcherPage 组件

修改文件：`apps/web/src/router/routes.tsx`

- 调整导入部分：
    - 移除原本对 `SketcherPlaceholderPage` 的导入。
    - 新增从 `@ns-cad/sketcher-ui` 导入：
        - `import SketcherPage from "@ns-cad/sketcher-ui";`
- 调整路由配置：
    - 原先：
        - `/sketcher` → `<SketcherPlaceholderPage />`
    - 现在：
        - `/sketcher` → `<SketcherPage />`

当前的 `SketcherPage` 实现位于 `packages/sketcher-ui/src/index.tsx` 中，是一个占位组件，后续会逐步替换为真正的 React 版 Sketcher 页面。  
通过这一步，平台壳已经通过正式依赖的方式调用了子模块包，形成了：

`apps/web (平台壳) → @ns-cad/sketcher-ui (UI 包) → @ns-cad/sketcher-core (未来的领域逻辑)`

的基础结构。

## 对现有项目的影响

- 平台壳：
    - `/sketcher` 路由现在渲染的是 `@ns-cad/sketcher-ui` 导出的 `SketcherPage` 组件，而不是 web 应用内部的占位页面组件。
    - 由于 `SketcherPage` 当前只是简单占位文本，整体行为与之前的占位页类似，只是来源变为独立包。
- 旧版 Sketcher：
    - 根目录 `index.html` 与 `js/` 目录下的静态 Sketcher 实现仍完全未改动，可以继续作为现有工作流使用。

## 下一步计划（Step 6 预告）

- 在 `packages/sketcher-core` 中根据现有 `js/state.js` 和 `js/renderer.js` 的结构，进一步细化：
    - 定义视图状态（缩放、平移）与文档/图元状态之间的边界。
    - 为常用操作（加载 JSON、缩放到适配、选中/悬停、拖拽等）设计纯逻辑函数接口。
- 在 `@ns-cad/sketcher-ui` 中引入 Ant Design 的布局元素，为未来的画布区、工具栏、属性面板和数据表搭建初步框架。
- 视需要，在 dev_records 中新增专门的 Sketcher 设计记录文件，梳理“旧版状态结构 → 新版 TypeScript 模型”的映射关系。 

