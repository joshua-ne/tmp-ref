# CAD 平台化实施记录 Step 9 —— 正式移除旧版 Sketcher 实现

日期：2025-11-19  
目标：在 React + TypeScript 版 Sketcher 已基本完成功能迁移的前提下，删除仓库中旧版的静态 Sketcher 实现代码，避免双维护，明确以 `/apps/web` 为唯一入口。

## 本步范围

- 删除根目录下旧版静态页面入口及其依赖的 CSS/JS 脚本。
- 不改动 `apps/` 与 `packages/` 中的新平台代码。
- 不改动 `archives/` 下的历史原型文件。

## 删除的旧版文件

1. 根页面：
    - `index.html`
        - 原来的草图编辑器静态入口页面。
        - 依赖 jQuery 和本地 JS 文件，在 DOM 上直接绑定交互。

2. 旧版样式：
    - `css/style.css`
        - 为旧版 `.app-shell` 布局、侧边面板、画布容器、工具栏等提供的样式。
        - 新版 React 应用使用 Ant Design 和自身样式，不再依赖该文件。

3. 旧版脚本（全部位于 `js/`）：
    - `js/jquery.min.js`
        - 旧版使用的本地 jQuery 库。
    - `js/main.js`
        - 旧版入口逻辑，负责初始化画布、绑定事件和 UI。
    - `js/state.js`
        - 全局 `state` 对象及视图/坐标转换函数。
    - `js/renderer.js`
        - Canvas 绘制逻辑（网格、坐标轴、几何图元、选中/悬停高亮等）。
    - `js/interactions.js`
        - 画布交互（拖拽、平移、缩放、控制点编辑等）。
    - `js/history.js`
        - 撤销/重做栈逻辑。
    - `js/toolbar.js`
        - JSON 加载/导出、属性面板、工具栏按钮等。
    - `js/tables.js`
        - 右侧数据表、约束表、跳过项的 DOM 更新逻辑。
    - `js/uiShell.js`
        - 侧边 Tab 切换和相关 UI 壳逻辑。

上述文件的功能，已经在以下新结构中得到覆盖或替代：

- 数据与视图模型：
    - `@ns-cad/sketcher-core` 中的 `SketchDocument` / `SketchPrimitive` / `ViewState` 及相关纯函数。
- 绘制与交互：
    - `@ns-cad/sketcher-ui/src/SketcherPage.tsx` 中的 React 组件 + Canvas 绘制 + 鼠标交互逻辑。
- JSON、属性与数据表：
    - 同样在 `SketcherPage` 中使用 Ant Design 的表单和表格组件重构完成。
- 撤销/重做：
    - `SketcherPage` 中的 `historyRef` + `handleUndo` / `handleRedo` + Ctrl/Cmd+Z / Ctrl/Cmd+Y 快捷键。

## 当前推荐入口

- 平台统一入口：
    - 在 monorepo 根目录（`ns-cad-ui/`）使用 pnpm 安装依赖后：
        - `pnpm install`
        - `pnpm dev`（会启动 `apps/web` 的 Vite 开发服务器）
    - 浏览器中访问：
        - 平台壳：`http://localhost:5173/`
        - React 版 Sketcher：通过侧边导航进入 “Sketcher”，对应路由 `/sketcher`。

## 对使用者的影响

- 旧的访问方式（直接打开根目录 `index.html`）不再存在。
- 所有 Sketcher 功能（包括 JSON 加载、绘图、缩放、选中、属性编辑、数据表和约束高亮等）应通过新平台壳中的 `/sketcher` 路由使用。
- 如果后续需要参考旧版实现细节，可通过 Git 历史查看被删除文件的内容；仓库中不再保留冗余副本。

本步执行后，仓库中与 Sketcher 相关的前端代码完全归属于 React + TS + Vite 架构，旧版 jQuery/DOM 实现已经移除，平台化重构进入“新架构唯一来源”的阶段。 

