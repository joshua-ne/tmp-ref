# CAD 平台化实施记录 Step 3 —— 引入 Ant Design 并统一基础布局

日期：2025-11-19  
目标：为前端平台壳选择并接入一个第三方 UI 组件库，简化基础布局与导航实现，为后续各模块提供统一的视觉与交互基础。

## 本步范围

- 确定前端 UI 库选型为 Ant Design（React 版）。
- 在 `apps/web` 中接入 Ant Design：
    - 安装依赖。
    - 引入基础样式重置。
    - 使用 Ant Design 的 `Layout` 和 `Menu` 组件重构主布局。
- 保持现有路由结构不变，仅替换布局实现方式。

## 具体改动内容

### 1. 选择 UI 库：Ant Design

- 考量因素：
    - 在国内 React 社区使用广泛，文档与示例丰富。
    - 组件体系覆盖常见业务场景（布局、菜单、表格、表单等）。
    - TypeScript 支持良好，适合长期维护。
- 结论：
    - 当前阶段选用 Ant Design 作为主 UI 库。
    - 后续若有 CAD 特定 UI 诉求难以满足，再在其基础上封装自研 `@ns-cad/ui` 组件。

### 2. 在 `apps/web` 中安装 Ant Design

修改文件：`apps/web/package.json`

- 在 `dependencies` 中新增：
    - `"antd": "^5.21.0"`
- 其余 React、React Router、TypeScript、Vite 配置保持不变。

> 说明：版本号可随时间更新，当前选取的是撰写时较新的 5.x 版本。  
> 安装依赖时，在仓库根目录执行一次 `pnpm install` 即可。

### 3. 引入 Ant Design 基础样式

修改文件：`apps/web/src/main.tsx`

- 在 React 入口处引入 Ant Design 的重置样式：
    - 新增：`import "antd/dist/reset.css";`
- 保持原有结构不变：
    - 使用 `ReactDOM.createRoot` 挂载。
    - 外层包裹 `React.StrictMode` 与 `BrowserRouter`。

这样可以让 Ant Design 组件在统一的基础样式环境下工作，同时保留应用自身的样式控制权。

### 4. 使用 Ant Design 重构 RootLayout 布局

修改文件：`apps/web/src/layouts/RootLayout.tsx`

之前：

- 使用手写 `div` + `nav` + `ul/li` + 内联样式实现侧边栏和内容区布局。
- 通过 `useLocation` 和手工设置链接颜色实现“当前菜单高亮”。

现在：

- 引入 Ant Design 组件：
    - `Layout`, `Menu`, `Typography` 从 `"antd"` 导入。
- 使用 Ant Design 布局组件搭建整体结构：
    - 外层使用 `<Layout style={{ minHeight: "100vh" }}>` 作为根布局。
    - 左侧使用 `<Sider width={220} theme="light">` 作为侧边导航区域。
    - 右侧嵌套 `<Layout>`，包含 `<Header>` 与 `<Content>`：
        - `Header` 预留为顶部栏，目前仅简单描边。
        - `Content` 内通过 `<Outlet />` 承载具体页面内容。
- 使用 `Typography.Title` 显示平台标题：
    - `<Title level={4}>NS CAD Platform</Title>` 放在 Sider 顶部。
- 使用 Ant Design `Menu` 实现导航与高亮：
    - 在组件顶部通过 `useLocation()` 获取当前 `pathname`。
    - 根据路径前缀计算当前选中的菜单项 key：
        - `/` → `"home"`
        - `/sketcher` 前缀 → `"sketcher"`
        - `/dwg-converter` 前缀 → `"dwg-converter"`
        - `/drawing-review` 前缀 → `"drawing-review"`
        - `/cad-linter` 前缀 → `"cad-linter"`
    - 将 `selectedKeys={[selectedKey]}` 传给 `Menu`，实现菜单高亮。
    - 使用 `items` 属性配置菜单项，每个项的 `label` 包含一个 `Link`：
        - `label: <Link to="/">平台首页</Link>`
        - `label: <Link to="/sketcher">Sketcher</Link>` 等。

这样，平台壳的布局与导航已切换到 Ant Design 的组件实现，结构更清晰，未来扩展（如主题切换、折叠菜单、图标）更方便。

## 对现有项目的影响

- 现有路由路径保持不变：
    - `/`、`/sketcher`、`/dwg-converter`、`/drawing-review`、`/cad-linter` 均仍然可用。
- 仅前端平台壳的“视觉层”实现发生变化：
    - 侧边栏与主体区域从手写 HTML/CSS 切换为 Ant Design 组件。
- 旧版静态 Sketcher 页面（根目录 `index.html`）仍未改动，继续可用。

## 下一步计划（Step 4 预告）

- 在 `apps/web` 中逐步使用 Ant Design 的布局与组件优化各占位页面（如按钮、卡片、表格框架），为后续接入真实数据和功能做准备。
- 开始梳理现有 Sketcher 代码结构，并设计 `packages/sketcher-core` 的初步接口与目录。
- 视需要，在 monorepo 中预先创建 `packages/sketcher-core` 与 `packages/sketcher-ui` 的空包与说明文档，为后续迁移和实现留好位置。 

