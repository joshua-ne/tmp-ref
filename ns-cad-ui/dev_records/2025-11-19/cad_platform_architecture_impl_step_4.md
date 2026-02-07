# CAD 平台化实施记录 Step 4 —— 优化占位页面与创建 Sketcher 包骨架

日期：2025-11-19  
目标：在前端平台壳中使用 Ant Design 提升占位页面的一致性与可读性，同时在 `packages/` 下为 Sketcher 模块建立 `sketcher-core` 与 `sketcher-ui` 的初步包骨架，为后续代码迁移做准备。

## 本步范围

- 使用 Ant Design 组件美化和统一各模块占位页面。
- 在 monorepo 中增加：
    - `@ns-cad/sketcher-core`：Sketcher 领域核心包。
    - `@ns-cad/sketcher-ui`：Sketcher React UI 包。
- 初步定义 Sketcher 核心状态与数据结构类型，但不迁移具体逻辑。

## 具体改动内容

### 1. 使用 Ant Design 优化占位页面

修改文件：

- `apps/web/src/pages/HomePage.tsx`
- `apps/web/src/pages/SketcherPlaceholderPage.tsx`
- `apps/web/src/pages/DwgConverterPlaceholderPage.tsx`
- `apps/web/src/pages/DrawingReviewPlaceholderPage.tsx`
- `apps/web/src/pages/CadLinterPlaceholderPage.tsx`

统一调整：

- 引入 Ant Design 的 `Card` 与 `Typography`：
    - `import { Card, Typography } from "antd";`
    - 使用 `Title` 和 `Paragraph` 组织文案结构。
- 将原先的原生 `<h2> / <p>` 等内容包裹在 `<Card>` 中，提升视觉层次与平台一致性。
- 在 Sketcher 占位页中，明确说明：
    - 未来会将核心逻辑迁移到 `@ns-cad/sketcher-core`。
    - React 端 UI 将由 `@ns-cad/sketcher-ui` 提供页面组件。
    - 目前仍可通过仓库根目录中的旧版入口访问传统 Sketcher。

这样，平台壳内各模块占位页面的样式和信息架构更统一，有利于团队成员和未来用户理解整体规划。

### 2. 创建 `@ns-cad/sketcher-core` 包骨架

新增目录：`packages/sketcher-core`

新增文件：`packages/sketcher-core/package.json`

- 定义包信息：
    - `name: "@ns-cad/sketcher-core"`
    - `version: "0.1.0"`
    - `main` / `module` / `types` 指向 `dist`。
    - `scripts.build`: 使用 `tsc -p tsconfig.json` 构建。
- 当前不引入实际依赖，只作为纯 TypeScript 库骨架。

新增文件：`packages/sketcher-core/tsconfig.json`

- 继承根级 `tsconfig.base.json`。
- 指定：
    - `rootDir: "src"`
    - `outDir: "dist"`
    - `declaration: true`（生成类型声明，便于其他包消费）。

新增文件：`packages/sketcher-core/README.md`

- 文档中明确：
    - 此包负责与 UI 无关的几何模型、视图状态和编辑命令。
    - 将为前后端共用的 Sketch 文档/图元数据结构提供统一定义。
    - 当前仅为骨架，后续会从现有静态 Sketcher 抽取逻辑。

新增文件：`packages/sketcher-core/src/index.ts`

- 定义基础类型：
    - `Vec2`：二维点坐标。
    - `SketchPrimitiveType`：`"POINT" | "LINE" | "CIRCLE" | "ARC"`。
    - `SketchPrimitive`：包含 `id`、`type`、`isConstruction`、`params` 等，便于与现有 JSON 数据结构对应。
    - `SketchDocument`：包含文档 `id` 与 `primitives` 集合。
    - `ViewState`：视图偏移与缩放参数（`offsetX` / `offsetY` / `scale`）。
    - `SketcherState`：综合文档、视图和当前选中图元 ID。
- 提供一些初始化辅助函数：
    - `createEmptyDocument(id: string): SketchDocument`
    - `createInitialViewState(): ViewState`
    - `createInitialSketcherState(): SketcherState`

> 这些类型与函数为后续迁移现有 `state.js` / `renderer.js` 等逻辑提供目标结构，但目前尚未直接对接现有代码。

### 3. 创建 `@ns-cad/sketcher-ui` 包骨架

新增目录：`packages/sketcher-ui`

新增文件：`packages/sketcher-ui/package.json`

- 定义包信息：
    - `name: "@ns-cad/sketcher-ui"`
    - `version: "0.1.0"`
    - `main` / `module` / `types` 指向 `dist`。
- `dependencies` 中声明：
    - `@ns-cad/sketcher-core`: `"0.1.0"`（同一 monorepo 内部依赖）。
    - `react`: `^18.3.1`。
- `peerDependencies` 中也声明 `react`，保证与宿主应用版本对齐。
- 预留 `build` 与 `lint` 脚本（lint 为占位）。

新增文件：`packages/sketcher-ui/tsconfig.json`

- 与 `sketcher-core` 类似，继承基础 TS 配置，并输出声明。

新增文件：`packages/sketcher-ui/README.md`

- 说明角色：
    - 基于 `@ns-cad/sketcher-core` 构建 React UI。
    - 向平台壳暴露 `<SketcherPage />` 等页面级组件。
    - 通过组合画布、工具栏、属性面板、数据表等子组件实现完整编辑体验。
- 当前阶段仅为骨架，尚未实现具体组件。

新增文件：`packages/sketcher-ui/src/index.tsx`

- 暂时导出一个占位组件：
    - `SketcherPage`：简单返回一段占位文本 `"Sketcher UI package placeholder"`。
    - 定义通用 props 类型 `SketcherPageProps`，为未来扩展预留参数位置。
- 后续在接入时可以在 `apps/web` 的 `/sketcher` 路由下直接使用该组件作为页面主体。

## 对现有项目的影响

- 前端平台壳：
    - 路由结构未变化，仅占位页面视觉效果更统一，更贴近最终形态。
- Sketcher 逻辑：
    - 目前仍完全运行在原有静态页面中，`js/` 目录下的现有实现未被改动。
    - 新增的 `@ns-cad/sketcher-core` 和 `@ns-cad/sketcher-ui` 仅为未来迁移的承载结构。

## 下一步计划（Step 5 预告）

- 在 `apps/web` 中引入 `@ns-cad/sketcher-ui` 占位组件，并将 `/sketcher` 路由切换为加载该组件（仍作为新架构占位，不改变旧版入口）。
- 开始梳理现有 Sketcher 状态与渲染代码，将与 `SketcherState`/`SketchDocument` 对应的部分记录到设计文档中，为正式迁移做准备。
- 视需要，为 monorepo 新增基础脚本（例如在根目录添加针对 `packages/*` 的 build/all 命令）。 

