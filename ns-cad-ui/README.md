# NS CAD UI Platform

React + TypeScript + Vite 驱动的 CAD 工具平台，当前主要包含一个基于画布的 Sketcher 子模块，后续将扩展 DWG→DXF 转换、图纸审查、CAD Linter 等功能。

本仓库已从单页静态 Sketcher 重构为 monorepo 结构，旧版 `index.html` + jQuery 实现已移除，所有前端入口均通过 React 应用提供。

## 目录结构概览

- `apps/`
    - `web/`：前端主应用（平台壳），使用 React + TS + Vite。
        - 路由：
            - `/`：平台首页。
            - `/sketcher`：React 版 Sketcher 编辑器。
            - `/dwg-converter`：DWG→DXF 转换占位页。
            - `/drawing-review`：图纸审查占位页。
            - `/cad-linter`：CAD Linter 占位页。
- `packages/`
    - `sketcher-core/`：Sketcher 领域核心（几何模型、视图状态等，纯 TypeScript）。
    - `sketcher-ui/`：Sketcher 的 React UI 包，基于 `sketcher-core` 构建画布、属性和数据面板。
    - 预留：
        - `cad-core/`、`ui/`、`dwg-converter-*`、`drawing-review`、`cad-linter-*` 等（后续演进）。
- `dev_records/`
    - 每日的规划与实施记录（例如 `2025-11-19` 下的架构/实施步骤文档），用于追踪架构演进与重大决策。
- `apps/api-python/`（预留）
    - 未来的 Python 后端服务目录（例如 FastAPI），用于 DWG/DXF 解析、审查流程与 Linter 执行等。

## 开发环境与启动方式

前端开发依赖：

- Node.js ≥ 18
- pnpm（workspace 管理）

安装依赖（在仓库根目录）：

```bash
pnpm install
```

启动前端平台壳：

```bash
pnpm dev
```

默认会启动 `apps/web` 的 Vite 开发服务器，浏览器访问：

- 平台首页：`http://localhost:5173/`
- Sketcher：通过左侧导航进入 “Sketcher”（路由 `/sketcher`）

> 旧的根目录静态入口 `index.html` 已删除，请统一使用上述入口进行开发与调试。

## Sketcher 模块结构

Sketcher 按“核心逻辑 + UI”的方式拆分：

- `@ns-cad/sketcher-core`
    - 定义：
        - `SketchDocument` / `SketchPrimitive` / `ViewState` 等类型。
        - 坐标转换函数（CAD ↔ 画布）。
        - 视图适配（fit-to-screen）等基础算法。
    - 不依赖 React 或具体 UI 库，可在前后端共享。
- `@ns-cad/sketcher-ui`
    - 导出 `SketcherPage` 组件：
        - 左侧 Tabs：JSON 输入/输出、数据表、属性面板。
        - 右侧：Canvas 画布区 + 工具栏 + 状态栏。
    - 使用 Ant Design 构建 UI（表格、表单、布局等）。
    - 交互特性：
        - JSON 加载/导出，兼容旧版 JSON 结构（`primitives`/`constraints`/`sidecars`）。
        - 画布绘制网格、坐标轴和几何元素。
        - 鼠标滚轮缩放、自适应视图。
        - 元素悬停/选中、高亮。
        - 控制点拖拽编辑圆/线/弧/点。
        - 元素拖拽平移。
        - 约束表与“跳过项”表高亮联动。
        - 撤销/重做（按钮 + Ctrl/Cmd+Z / Ctrl/Cmd+Y）。

在平台壳中，`/sketcher` 路由直接渲染来自 `@ns-cad/sketcher-ui` 的页面组件。

## 团队开发建议

- 前端模块开发：
    - 新增功能优先考虑放入 `packages/*`（领域核心、UI 组件）和 `apps/web`（路由与壳）。
    - 遵循当前模块划分：核心逻辑放在 `*-core`，React 页面对外暴露在 `*-ui`。
- 代码规范：
    - 使用 TypeScript，尽量为几何和数据结构补全类型。
    - UI 一律使用 Ant Design 或在其基础上封装的内部组件，保持风格一致。
- 文档与记录：
    - 对于架构调整或较大重构，请在 `dev_records/<日期>/` 下新增记录文件，说明设计与实施步骤。

## 下一步规划（简要）

- 为 DWG→DXF 转换、图纸审查、CAD Linter 等模块建立对应的 `*-core` / `*-ui` 包，并接入 `apps/web` 路由。
- 在 `apps/api-python` 中实现对应的 Python 后端服务，前端通过 HTTP API 调用。
- 抽取公共 `cad-core` 和 `ui` 包，沉淀通用图元模型与 UI 设计系统。 

