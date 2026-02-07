# NS CAD 平台架构说明（前后端协作版）

本文面向团队成员（前端 / 后端 / 架构），说明当前与规划中的整体架构、模块划分以及前后端协作方式，方便在统一思路下扩展新功能。

## 1. 总体架构概览

平台目标：围绕 CAD 场景，构建可扩展的“工具中台”，首批能力包括：

- Sketcher：草图 / 约束编辑器（已迁移为 React 版）
- DWG → DXF 转换（规划中）
- 图纸审查（drawing-review，规划中）
- CAD Linter（规则检查与结果展示，规划中）

整体形态（规划）：

- 单一前端平台壳（React SPA），通过路由加载各子模块。
- 多个前端模块包（`packages/*`），按领域拆分核心逻辑与 UI。
- 一个或多个后端服务（首选 Python / FastAPI），提供 DWG/DXF 解析、审查与 Linter 能力。

简化模块图：

```text
          +------------------------+
          |      apps/web         |
          |  React + TS + Vite    |
          +----------+------------+
                     |
     route /sketcher |  route /dwg-converter /drawing-review /cad-linter
                     v
  +------------------------------+
  |   packages/* (front-end)    |
  |  - sketcher-ui              |
  |  - sketcher-core            |
  |  - dwg-converter-ui (规划)  |
  |  - drawing-review (规划)    |
  |  - cad-linter-ui/core (规)  |
  +------------------------------+
                     |
         JSON / API  |  (统一数据模型与契约)
                     v
  +------------------------------+
  |     apps/api-python (规)    |
  |  FastAPI/Flask:             |
  |  - DWG/DXF 服务             |
  |  - Linter 服务              |
  |  - 审查流程服务             |
  +------------------------------+
```

## 2. 前端架构

### 2.1 前端应用与包划分

- `apps/web`
    - 唯一前端应用入口。
    - 负责：
        - 全局布局、导航（左侧菜单 + 顶部栏）。
        - 路由管理（React Router）。
        - 聚合各业务模块的页面。
- `packages/`（当前已存在与规划的包）
    - 已存在：
        - `sketcher-core`：Sketcher 的领域核心。
        - `sketcher-ui`：Sketcher 的 React 页面与 UI。
    - 规划中（命名示例，可根据实际落地调整）：
        - `cad-core`：公共几何与图元模型、通用工具。
        - `ui`：平台级 UI 封装（在 AntD 之上）。
        - `dwg-converter-core` / `dwg-converter-ui`
        - `drawing-review`
        - `cad-linter-core` / `cad-linter-ui`

原则：

- `*-core`：只放纯逻辑/数据结构，不依赖 React 或具体 UI。
- `*-ui`：暴露 React 组件，依赖对应的 `*-core`。
- 平台壳只依赖 `*-ui`，不直接依赖 `*-core` 内部实现。

### 2.2 Sketcher 前端模块（当前状态）

- `@ns-cad/sketcher-core`
    - 类型：
        - `SketchDocument` / `SketchPrimitive` / `ViewState` 等。
        - `SketchPrimitive` 映射旧 JSON 中的 `primitives[*]`：
            - `id` ↔ `oid`
            - `type` ↔ `ptype`（`"LINE"|"CIRCLE"|"ARC"|"POINT"`）
            - `params` ↔ `nums: number[]`
            - `isConstruction` ↔ `is_construction`
    - 功能：
        - 坐标变换：`toCanvasPoint` / `toCadPoint`。
        - 视图初始化与适配：`createInitialViewState` / `setCanvasSize` / `fitViewToDocument`。
    - 不含 UI，后续可复用到 Python 侧（通过 JSON）或其他前端模块。

- `@ns-cad/sketcher-ui`
    - 页面级组件：`SketcherPage`（已接入 `/sketcher` 路由）。
    - 使用 Ant Design 搭建 UI：
        - 左侧 Tabs：JSON / 数据 / 属性。
        - 右侧：Canvas + 工具条 + 状态栏。
    - 功能覆盖：
        - JSON 加载 / 导出（兼容旧 JSON 结构：`primitives`/`constraints`/`sidecars`）。
        - 画布绘制、缩放、自适应视图。
        - 悬停 / 选中 / 高亮。
        - 控制点编辑、元素拖拽。
        - 约束表、跳过项表与画布高亮联动。
        - 撤销/重做（按钮 + Ctrl/Cmd+Z / Ctrl/Cmd+Y）。

## 3. 后端架构（规划）

### 3.1 apps/api-python 目录结构建议

预期目录结构（建议使用 FastAPI）：

```text
apps/api-python/
  pyproject.toml / requirements.txt
  app/
    main.py             # FastAPI 入口
    api/
      __init__.py
      dwg_converter.py  # DWG/DXF 相关路由
      linter.py         # CAD Linter 路由
      review.py         # 审查任务路由
    models/
      dwg.py            # 与前端共享的 DWG/DXF 数据模型
      linter.py         # 规则、结果模型
      review.py         # 审查任务/批注模型
    services/
      dwg_converter.py  # 实际调用 DWG/DXF 库
      linter.py         # 规则执行引擎
      review.py         # 审查流程逻辑
    config.py
```

### 3.2 API 设计建议

尽量采用 REST + JSON，接口粒度围绕“任务”和“结果”：

- DWG → DXF 转换：
    - `POST /api/dwg/convert`
        - Body：上传 DWG 文件（multipart）或已有文件 ID。
        - 返回：任务 ID 或直接的 DXF 结果（小文件场景）。
    - `GET /api/dwg/convert/{task_id}`
        - 返回任务状态与 DXF 下载地址/内容。

- CAD Linter：
    - `POST /api/lint/run`
        - Body：
            - 图纸引用（DWG/DXF 文件 ID 或内部 JSON）。
            - 规则配置（可先用简单结构，后续再细化）。
        - 返回：任务 ID 或直接 lint 结果。
    - `GET /api/lint/result/{task_id}`
        - 返回 linter 结果 JSON，字段尽量贴近前端 `cad-linter-core` 类型。

- 图纸审查（review）：
    - `GET /api/review/tasks`
        - 查询审查任务列表（分页、过滤）。
    - `POST /api/review/tasks`
        - 创建新审查任务（绑定图纸、责任人等）。
    - `GET /api/review/tasks/{id}`
        - 返回任务详情、批注列表、关联 lint 结果等。
    - `POST /api/review/tasks/{id}/comments`
        - 添加批注（可附带图元 ID、坐标等）。

后端模型可使用 Pydantic（FastAPI）定义，与前端 TypeScript 类型对应。

## 4. 前后端数据契约与共享模型

建议引入一个单独的“契约层”：

- 前端：
    - 在 `packages/cad-core`（规划中）中放置：
        - 通用图元模型：图层、线型、颜色、块引用等（未来扩展）。
        - Linter 结果模型：规则 ID、严重程度、定位信息等。
        - 审查任务/批注模型：任务 ID、状态、批注内容、关联图元等。
- 后端：
    - 在 `apps/api-python/app/models/` 中使用 Pydantic 定义对应模型。
    - 尽量保持字段名与结构与前端类型一致（只在命名风格上做最小转换，如 snake_case ↔ camelCase）。

开发流程建议：

1. 在前端 `cad-core` 中先定义类型草案（TypeScript）。
2. 与后端协商字段命名与含义。
3. 后端在 Pydantic 模型中实现对应结构。
4. 前后端通过 `dev_records` 中的协议文档（例如 `cad_contracts.md`）记录版本与变更。

## 5. 模块协作与团队边界建议

### 5.1 前端小组

- Sketcher 小组：
    - 负责 `sketcher-core` / `sketcher-ui`。
    - 与 `cad-core` 协作定义基础几何模型。
- DWG Converter 小组：
    - 负责 `dwg-converter-ui` + 与后端 DWG 转换 API 对接。
    - 若前端需要展示 DXF / 结构化数据，可与 Sketcher 或其它绘图组件协作。
- Drawing Review 小组：
    - 负责审查工作台 UI 与交互。
    - 深度复用 Sketcher/预览组件，叠加审查信息。
- CAD Linter 小组：
    - 负责 linter 规则配置 UI、结果列表、与画布联动。
    - 与后端规则引擎一起定义规则格式与结果格式。

### 5.2 后端小组

- DWG/DXF 服务：
    - 对外提供统一 API，不暴露底层库细节。
    - 尽量将“文件格式解析”和“业务逻辑”分层，便于未来替换库或增加格式。
- Linter 服务：
    - 以“规则 + 输入图元数据 → 结果列表”的形式提供能力。
    - 建议规则配置与执行引擎分离；规则可以序列化为 JSON，便于前端管理与展示。
- 审查服务：
    - 管理任务、批注、关联 Linter 结果等。
    - 与权限系统、用户体系集成（视项目后续演进）。

### 5.3 协作方式

- 前后端通过以下方式保持一致：
    - `dev_records/` 中为每个大模块或协议变更增加记录。
    - 在 PR 中引用相关 dev_record 文件，说明变更对契约的影响。
    - 大改动（例如 JSON schema 调整）需在 PR 描述中明确“Breaking Change”。

## 6. 如何扩展新模块（示例：DWG → DXF）

前端：

1. 在 `packages/` 中创建：
    - `dwg-converter-core`：定义请求/响应类型与前端调用工具函数。
    - `dwg-converter-ui`：实现 `DwgConverterPage` 页面组件（上传、进度、结果展示）。
2. 在 `apps/web` 路由中，将 `/dwg-converter` 指向 `DwgConverterPage`。

后端：

1. 在 `apps/api-python` 中：
    - 新增 `app/api/dwg_converter.py` 路由。
    - 新增 `app/services/dwg_converter.py` 实现具体逻辑。
2. 约定统一的错误返回格式和任务状态字段（例如 `status: pending/running/success/failed`）。

前后端契约：

- 在 `dev_records/<日期>/dwg_converter_contract.md` 中描述：
    - 请求体字段（文件、选项）。
    - 响应体字段（DXF URL/内容、任务 ID、错误信息）。
    - 示例 JSON。

按照上述模式，其它模块（审查、Linter）也可以平行扩展。

---

如需更细的模块图（例如针对 Sketcher 内部组件拆分、Linter 规则模型设计等），建议在 `dev_records` 下为具体主题单独写扩展文档，并在本文件中添加链接指向对应记录。 

