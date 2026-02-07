# CAD 平台化实施记录 Step 1 —— Monorepo 基础框架搭建（顶层）

日期：2025-11-19  
目标：在不影响现有静态 Sketcher 的前提下，为后续 React + TS + Vite 平台化重构搭建最基础的 monorepo 骨架。

## 本步范围

本步骤只做“顶层工程结构”准备，不改动现有 `index.html`、`css/`、`js/` 中的逻辑：

- 引入 Node 工程管理文件，为后续安装依赖、启动 Vite 等做准备。
- 约定使用 pnpm + workspace 的 monorepo 结构。
- 创建 `apps/` 与 `packages/` 目录，并写明用途说明。

## 具体改动内容

1. 新增根级 `package.json`

- 定义 monorepo 根包信息：
    - `name: "ns-cad-platform"`
    - `private: true` 防止误发布。
- 约定使用 pnpm 作为包管理器（`packageManager: "pnpm@8.0.0"`），并要求 Node 版本 `>=18`。
- 预留常用脚本：
    - `dev`: `pnpm --filter @ns-cad/web dev`（未来针对前端平台壳的开发命令）。
    - `build`: `pnpm --filter @ns-cad/web build`。
    - `lint`: `pnpm lint --recursive`（后续在各包中补充具体 lint 命令）。

> 当前阶段尚未创建 `@ns-cad/web` 包，脚本只是约定，实际可在后续步骤实现 `apps/web` 时生效。

2. 新增 `pnpm-workspace.yaml`

- 声明 monorepo 工作空间的包路径：
    - `apps/*`
    - `packages/*`
- 后续在 `apps/web`、`packages/sketcher-core` 等目录下添加 `package.json` 即可自动被 workspace 识别。

3. 新增 `tsconfig.base.json`

- 定义全局 TypeScript 基础配置，供各 app/package 继承：
    - 目标与模块：`target: ESNext`、`module: ESNext`、`moduleResolution: Node`。
    - 开启严格模式：`strict: true` 等。
    - 设定 React JSX 模式：`jsx: "react-jsx"`。
    - 配置路径别名：
        - `@ns-cad/*` 指向 `packages/*/src`，方便后续在各模块中通过别名引用公共库。
- `include` 暂时只包含 `apps` 与 `packages` 目录。

4. 新增 `apps/` 与 `packages/` 目录及说明文档

- `apps/README.md`：
    - 说明此目录用于存放可运行应用。
    - 预留：
        - `apps/web`：React + TS + Vite 前端主应用。
        - `apps/api-python`：Python 后端服务（如 FastAPI）。
- `packages/README.md`：
    - 说明此目录用于存放可复用包。
    - 简要列出未来计划创建的包：`cad-core`、`ui`、`sketcher-*`、`dwg-converter-*`、`drawing-review`、`cad-linter-*` 等。

## 对现有项目的影响

- 现有静态入口 `index.html`、`css/`、`js/` 目录未做任何改动，直接通过浏览器打开仍按原方式工作。
- 新增的 Node/pnpm 相关文件仅为后续工程化做准备，不会改变当前部署方式。

## 下一步计划（Step 2 预告）

- 在 `apps/web` 下实际创建 React + TypeScript + Vite 的前端主应用骨架：
    - 配置基础路由（首页、Sketcher 占位页、DWG 转换占位页、Linter 占位页等）。
    - 引入选定的 UI 组件库（先占位，后续逐步使用）。
- 在新的实施记录文件中详细说明 Step 2 的目录结构和具体改动。 

