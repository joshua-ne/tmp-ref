# @ns-cad/sketcher-ui

Sketcher 的 React UI 包，基于 `@ns-cad/sketcher-core` 提供的领域模型和命令，构建可交互的画布与面板。

## 角色与计划

- 向平台壳暴露页面级组件（例如 `<SketcherPage />`）。
- 内部组合画布、工具栏、属性面板、数据表等子组件。
- 不直接持有 CAD 领域算法，而是通过 `@ns-cad/sketcher-core` 调用和管理状态。

当前仅为初步骨架，尚未实现具体组件，后续会随着核心逻辑迁移逐步完善。

