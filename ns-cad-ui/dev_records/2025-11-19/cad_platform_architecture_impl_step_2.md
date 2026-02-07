# CAD 平台化实施记录 Step 2 —— React + TS + Vite 前端主应用骨架

日期：2025-11-19  
目标：在 `apps/web` 下搭建 React + TypeScript + Vite 的前端平台壳骨架，并提供基础路由与占位页面，为后续各模块接入打基础。

## 本步范围

- 在 monorepo 中新增 `apps/web`，作为统一入口的前端应用。
- 采用 React + TypeScript + Vite，搭建最基础的工程结构。
- 使用 React Router 提供路由级模块划分：
    - `/` 平台首页。
    - `/sketcher` Sketcher 模块占位页面。
    - `/dwg-converter` DWG→DXF 转换模块占位页面。
    - `/drawing-review` 图纸审查模块占位页面。
    - `/cad-linter` CAD Linter 模块占位页面。
- 提供一个简单但清晰的布局：左侧导航 + 右侧内容区。
- 不引入具体 UI 组件库（AntD/MUI 等）——等待后续选型决策。

## 具体改动内容

### 1. 创建 `apps/web` 包

新增文件：`apps/web/package.json`

- 定义包名与基础脚本：
    - `name: "@ns-cad/web"`
    - `private: true`
    - `scripts`：
        - `dev`: 启动 Vite 开发服务器。
        - `build`: 打包。
        - `preview`: 预览打包结果。
        - `lint`: 暂时为占位（后续接入 ESLint）。
- 添加依赖：
    - `react`, `react-dom`
    - `react-router-dom`（用于路由）。
- 添加开发依赖：
    - `typescript`
    - `vite`
    - `@vitejs/plugin-react-swc`
    - `@types/react`, `@types/react-dom`

> 通过在根目录运行 `pnpm install`，即可为整个 monorepo 安装依赖。  
> 之后可在 `apps/web` 下通过 `pnpm dev` 或在根目录通过 `pnpm dev`（使用 filter）启动前端应用。

### 2. TypeScript 配置

新增文件：`apps/web/tsconfig.json`

- 继承根级 `tsconfig.base.json`：
    - `extends: "../../tsconfig.base.json"`。
- 限定当前应用的编译范围：
    - `rootDir: "src"`
    - `outDir: "dist"`
    - `include`: `"src"` 与 `vite-env.d.ts`。

新增文件：`apps/web/vite-env.d.ts`

- 引用 Vite 的类型声明：
    - `/// <reference types="vite/client" />`

### 3. Vite 配置与 HTML 入口

新增文件：`apps/web/vite.config.ts`

- 使用 React 插件：
    - 引入 `@vitejs/plugin-react-swc` 并在 `plugins` 中启用。
- 配置别名：
    - 将 `"@"` 指向 `src` 目录，方便后续在应用内部使用短路径导入。
- 配置开发服务器：
    - `server.port = 5173`（默认端口，可按需修改）。

新增文件：`apps/web/index.html`

- 作为 Vite 应用的 HTML 入口：
    - 包含一个 `id="root"` 的容器。
    - 通过 `<script type="module" src="/src/main.tsx"></script>` 载入 React 入口。

### 4. React 入口与 App 组件

新增文件：`apps/web/src/main.tsx`

- 标准 React 18 入口写法：
    - 使用 `ReactDOM.createRoot`。
    - 包裹 `React.StrictMode`。
    - 使用 `BrowserRouter` 提供路由功能。
    - 渲染 `App` 组件。

新增文件：`apps/web/src/App.tsx`

- 使用 `useRoutes` 和集中路由配置：
    - 从 `./router/routes` 引入路由表。
    - `const element = useRoutes(routes);` 并返回 `element`。
- `App` 本身不关心布局，只负责承接路由结果，布局由 `RootLayout` 处理。

### 5. 路由表与布局

新增文件：`apps/web/src/router/routes.tsx`

- 定义路由结构：
    - 顶层路由：
        - `path: "/"`，`element: <RootLayout />`。
    - 子路由：
        - `index: true`，对应 `<HomePage />`。
        - `/sketcher` → `<SketcherPlaceholderPage />`。
        - `/dwg-converter` → `<DwgConverterPlaceholderPage />`。
        - `/drawing-review` → `<DrawingReviewPlaceholderPage />`。
        - `/cad-linter` → `<CadLinterPlaceholderPage />`。
        - 兜底路由：`path: "*"`, `element: <Navigate to="/" replace />`。

新增文件：`apps/web/src/layouts/RootLayout.tsx`

- 实现平台级基础布局：
    - 左侧 `nav`：展示平台标题和各模块菜单。
    - 使用 `Link` 跳转到不同路由。
    - 使用 `useLocation` 高亮当前选中菜单。
    - 右侧 `main`：通过 `<Outlet />` 承载当前路由对应的页面内容。
- 样式采用内联形式，保持简单：
    - 整体布局为 `flex`，高度 `100vh`。
    - 左侧宽度固定 `220px`，右侧填满剩余空间。

### 6. 占位页面（Pages）

为每个未来模块提供一个简单的占位页面，说明模块用途和后续规划，帮助团队成员快速理解整体结构。

新增文件：

- `apps/web/src/pages/HomePage.tsx`
    - 说明整个 NS CAD 平台的定位与当前阶段的状态。
    - 列出四个模块的简要介绍。
- `apps/web/src/pages/SketcherPlaceholderPage.tsx`
    - 表明这里将接入基于 React + TS 重构后的 Sketcher。
    - 说明暂时仍可通过原有入口使用传统 Sketcher。
- `apps/web/src/pages/DwgConverterPlaceholderPage.tsx`
    - 描述未来将提供 DWG 上传、转换进度、DXF 下载等能力。
    - 提到会与 Python 后端的转换 API 对接。
- `apps/web/src/pages/DrawingReviewPlaceholderPage.tsx`
    - 描述未来的审查任务、批注与图纸视图联动功能。
- `apps/web/src/pages/CadLinterPlaceholderPage.tsx`
    - 描述未来的规则配置、检查执行和与图纸视图联动的功能。

## 对现有项目的影响

- 现有静态 `index.html` 与 Sketcher 页面完全未改动，仍可独立使用。
- 新增的 `apps/web` 是一个并行存在的 React 应用：
    - 未来可以作为统一入口，将 Sketcher 和其它模块逐步接入。
    - 当前阶段仅提供基本框架与占位页面，不影响任何现有功能。

## 下一步计划（Step 3 预告）

- 讨论并确定前端 UI 库选型（如 Ant Design / MUI）。
- 在 `apps/web` 中引入选定 UI 库，统一基础 UI 语言。
- 设计并实现更贴近目标形态的布局组件（可开始提取简单的 Layout/导航组件到未来的 `packages/ui` 中，但可以先只在 `apps/web` 内完成）。
- 视需要开始整理现有 Sketcher 逻辑，准备抽取为 `packages/sketcher-core` 的初步结构。 

