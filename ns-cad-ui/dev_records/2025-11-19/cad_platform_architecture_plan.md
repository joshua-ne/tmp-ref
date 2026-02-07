# CAD 平台化重构规划（2025-11-19）

## 1. 背景与总体目标

- 当前状态：项目为单页的 Sketcher 工具（`index.html` + 原生 JS），提供基础草图绘制、缩放、数据面板等功能。
- 目标：在保持现有 Sketcher 能力的基础上，将项目升级为“CAD 工具平台”，支持多个子功能模块：
    - `sketcher`：草图/约束绘图（现有功能演进）
    - `dwg-converter`：DWG → DXF 转换
    - `drawing-review`：图纸审查、批注、沟通
    - `cad-linter`：CAD 图纸规范检查 / 自动修复建议
- 平台特性要求：
    - 有统一入口和统一布局/导航，整体体验一致。
    - 各子功能通过路由模块化，团队可以相对独立开发、迭代。
    - 前端以 React + TypeScript + Vite 为基础；后端计算逻辑集中在 Python 服务。
    - 先试用成熟的第三方 UI 组件库，后续若不足再抽自研 UI 层。

## 2. 技术选型与关键决策（已确定）

1. **前端框架**：React
    - 生态成熟、组件化能力强，适合复杂交互页面。
    - 便于与各类第三方 UI 库、图形库集成。
2. **语言**：TypeScript
    - 用于前端主干代码，尤其是几何算法、图元模型、编辑状态等复杂逻辑。
3. **构建工具**：Vite
    - 提供快速开发体验和良好代码分包能力（支持路由级懒加载）。
4. **仓库形态**：monorepo（apps + packages）
    - 统一管理平台入口、多个前端子应用包、公共核心库。
    - 日后可扩展为“多语言 monorepo”（包含 Python 服务）。
5. **子功能模块（首批）**：
    - `sketcher`
    - `dwg-converter`
    - `drawing-review`
    - `cad-linter`
6. **模块化策略（当前阶段）**：
    - 仅做“路由级模块化”：每个子功能对应一个或一组路由 + 懒加载入口组件。
    - 暂不设计复杂的插件系统或运行时动态加载机制。
7. **后端计算逻辑**：
    - 由 Python 服务实现 DWG/DXF 解析、审查逻辑、linter 规则执行等。
    - 前端通过 HTTP API 调用（首选 REST，后续视需要考虑 WebSocket/长任务轮询）。
8. **UI 库**：
    - 优先试用成熟的第三方 UI 组件库（如 Ant Design、MUI 等）。
    - 若后续需求无法满足，再抽象出内部 `@ns-cad/ui` 设计系统。

## 3. 仓库与目录结构设计（monorepo）

### 3.1 顶层结构（目标形态）

> 以下为目标结构，短期会逐步从当前静态结构迁移到此结构。

```text
ns-cad-ui/
  AGENTS.md
  dev_records/
    2025-11-19/
      index_modularization_plan.md
      index_modularization_impl.md
      cad_platform_architecture_plan.md
  apps/
    web/                 # React + Vite 前端主应用（平台壳）
    api-python/          # Python 后端服务（FastAPI/Flask，后续具体定）
  packages/
    cad-core/            # 公共几何/图元模型、通用工具
    ui/                  # 公共 UI 组件库/设计系统（后续演进）
    sketcher-core/       # Sketcher 几何/约束/数据模型与算法
    sketcher-ui/         # Sketcher React 组件和页面
    dwg-converter-core/  # DWG/DXF 解析、转换（接口定义 + TS 类型）
    dwg-converter-ui/    # 转换界面（上传、进度、结果展示）
    drawing-review/      # 图纸审查前端模块（UI + 接口封装）
    cad-linter-core/     # Linter 规则模型、结果模型、类型
    cad-linter-ui/       # Linter 配置、结果展示界面
    shared-config/       # ESLint/Prettier/TSConfig/Vite 共享配置
  legacy/
    sketcher-static/     # 迁移后的原始 index.html + js/css（兼容/对照使用）
  package.json
  pnpm-workspace.yaml    # 或 npm/yarn 的 workspace 配置
  tsconfig.base.json
  ...
```

### 3.2 模块职责边界

- `apps/web`：
    - 提供统一入口（路由、布局、菜单、头部导航等）。
    - 负责“模块注册”与加载（目前仅路由级别）。
    - 处理跨模块的全局概念（如：用户信息、项目/文件选择、主题等）。
- `apps/api-python`：
    - 提供 DWG/DXF 转换、审查、linter 等后端能力的 HTTP API。
    - 不直接依赖前端实现细节，通过统一的数据契约（JSON schema）对接。
- `packages/cad-core`：
    - 定义平台级的基础数据结构和工具：
        - 点/线/圆/多段线等图元模型。
        - 坐标系转换、矩阵运算、几何计算（距离、交点等）。
        - 通用 JSON Schema 与数据校验工具。
    - 由各前端子模块和后端服务共同依赖，避免重复造轮子。
- `packages/ui`（后续演进）：
    - 在第三方 UI 库基础上封装平台通用组件（如规范统一的按钮、布局、对话框、通知等）。
    - 保证平台 UI 一致性，方便全局主题切换。
- 各业务模块包（`sketcher-*`, `dwg-converter-*`, `drawing-review`, `cad-linter-*`）：
    - 每个模块的 `*-core` 负责业务领域逻辑和类型定义。
    - 每个模块的 `*-ui` 负责 React 组件和页面实现。
    - 对外仅暴露少量入口组件和类型（例如 `<SketcherPage />`、`<DwgConverterPage />` 等）。

## 4. 前端平台架构设计（React + Vite）

### 4.1 应用入口与路由设计

- `apps/web` 中的核心文件：
    - `src/main.tsx`：React 入口，挂载根组件。
    - `src/App.tsx`：全局布局 + 路由容器。
    - `src/router/index.tsx`：集中定义路由表。
    - `src/layouts/RootLayout.tsx`：包含顶部导航 / 侧边菜单 / 内容区。
- 路由划分（首批）：
    - `/`：平台首页（例如近期文件、模块说明、入口卡片）。
    - `/sketcher`：Sketcher 编辑器。
    - `/dwg-converter`：DWG→DXF 转换页面。
    - `/drawing-review`：图纸审查工作台。
    - `/cad-linter`：规则配置 + 检查结果展示页面。
- 技术选型：
    - 使用 React Router v6，路由级懒加载：
        - 例如 `const SketcherPage = lazy(() => import('@ns-cad/sketcher-ui'));`
        - 保证初次加载体积可控，按需加载各子模块。

### 4.2 UI 库与设计系统

- 短期：
    - 选择一款成熟 UI 库（例如 Ant Design 或 MUI）作为基础组件集。
    - 统一使用该库的布局组件、表单组件、表格、对话框等，尽快完成基础界面搭建。
- 中长期：
    - 在 `packages/ui` 中封装平台级组件：
        - 统一的 `<AppLayout />`、`<SideNav />`、`<Toolbar />`、`<PropertyPanel />` 等。
        - 封装常用交互模式（确认对话框、消息提示、错误展示、loading 状态等）。
    - 为自研 UI 组件留出空间，当第三方库不满足 CAD 场景需求时逐步替换/扩展。

### 4.3 状态管理与数据访问

- 全局/跨模块状态：
    - 例如当前打开的项目/文件、用户设置、主题配置等。
    - 可考虑使用轻量状态库（如 Zustand/Jotai）或 React Context 组合实现。
- 远程数据访问：
    - 使用 `fetch` 封装或引入 React Query（TanStack Query），统一处理：
        - 请求状态（loading/error/success）。
        - 缓存和重新请求。
    - 每个业务模块在自己的 `*-ui` 包中暴露封装好的 hooks（如 `useDwgConvert()`, `useCadLint()`）。

## 5. 各子功能模块设计

### 5.1 Sketcher 模块

- 目标：
    - 将现有 `index.html` 中的绘图逻辑拆分为：
        - 独立的领域核心（`sketcher-core`）。
        - React 组件化 UI（`sketcher-ui`）。
- 包结构：
    - `packages/sketcher-core`：
        - 图元结构（点、线段、约束等）和编辑命令（添加/删除/移动/约束）。
        - 视图模型（缩放、平移、坐标转换）。
        - 数据序列化/反序列化（JSON schema）。
        - 不依赖 React，只依赖 `cad-core`。
    - `packages/sketcher-ui`：
        - `<SketcherPage />`：整体页面，包括工具栏、画布、属性面板、右侧数据表。
        - `<SketchCanvas />`：canvas 或 SVG 画布组件，消费 `sketcher-core` 提供的状态与命令。
        - `<ConstraintTable />` 等辅助组件。
- 与现有页面的关系：
    - 第一阶段：保留当前 `index.html` 作为 `legacy/sketcher-static/index.html`，在新平台中可选以 iframe 方式挂载，便于对照验证。
    - 第二阶段：逐步将核心算法迁移至 `sketcher-core`，并在 `sketcher-ui` 中重建 UI。
    - 迁移完成后，将平台 `/sketcher` 指向新的 React 版本。

### 5.2 DWG → DXF 转换模块（dwg-converter）

- 前端（`dwg-converter-ui`）：
    - 提供文件上传界面（DWG）。
    - 展示转换进度与结果（DXF 下载链接、错误信息）。
    - 对接 Python 后端 API（参见第 6 节）。
- 核心（`dwg-converter-core`）：
    - 定义前后端共享的请求/响应数据结构与 TypeScript 类型。
    - 封装调用 API 的工具方法/hook（如 `useDwgConvertJob()`）。
- 后端：
    - 提供 `POST /api/dwg/convert` 等接口。
    - 支持同步转换（小文件）和异步任务（大文件）两种模式。

### 5.3 图纸审查模块（drawing-review）

- 目标：
    - 为项目/文件提供审查流程，包括：
        - 审查任务创建、分配。
        - 审查意见/批注（定位到图元或视图区域）。
        - 审查状态流转（待审、审查中、完成等）。
- 前端（`drawing-review` 包）：
    - `<DrawingReviewPage />`：列表 + 详情 + 审查视图。
    - 与 Sketcher 或 DXF 预览集成，用于高亮被标注的元素。
    - 视情况与 `cad-linter` 结果联动（例如，一键跳到有问题的图元）。
- 与后端的接口：
    - 定义审查任务、批注、附件的 JSON 结构。
    - 后端负责持久化和权限控制。

### 5.4 CAD Linter 模块（cad-linter）

- 目标：
    - 对 DWG/DXF 文件或内部图元数据进行规则检查。
    - 提供规则配置、执行、结果展示与定位能力。
- 核心（`cad-linter-core`）：
    - 规则模型（例如“图层命名规范”、“线型/文字高度限制”等）。
    - Lint 结果模型（问题类型、严重程度、所在图元/位置等）。
    - 前后端共享数据契约。
- 前端（`cad-linter-ui`）：
    - 规则配置界面（简单表单或高级配置）。
    - Lint 结果表格 + 图形定位（与 Sketcher/预览联动，高亮问题区域）。
- 后端：
    - 提供 `POST /api/lint/run`（提交文件/项目与规则配置，返回结果）。
    - 支持复用 DWG/DXF 解析逻辑和 `cad-core` 模型。

## 6. 后端 Python 服务设计（初步）

> 本节只做高层规划，具体实现细节（框架/库）待后续决策。

- 目录建议：`apps/api-python`
    - 采用 FastAPI 或 Flask（倾向 FastAPI，类型友好、文档自动生成）。
    - 结构示例：
        - `app/main.py`：入口与路由挂载。
        - `app/routers/dwg_converter.py`
        - `app/routers/linter.py`
        - `app/routers/review.py`
        - `app/models/`：Pydantic 模型（与前端 TS 类型对应）。
- 核心职责：
    - DWG/DXF 文件处理（可调用第三方库或内部 C++/Rust 工具）。
    - Linter 规则执行，返回结构化结果。
    - 图纸审查数据的管理（可先使用轻量数据库，如 SQLite/PostgreSQL）。
- API 设计示例：
    - `POST /api/dwg/convert`：上传 DWG，返回 DXF 文件/下载链接。
    - `POST /api/lint/run`：上传文件或引用已有文件 ID，返回 lint 报告。
    - `GET /api/review/tasks` / `POST /api/review/tasks`：管理审查任务。

## 7. 渐进式实施路线

### 阶段 0：准备与决策收尾

- 已完成：
    - 技术选型：React + TypeScript + Vite + monorepo。
    - 模块范围：sketcher、dwg-converter、drawing-review、cad-linter。
- 待确认/补充（见第 8 节）：
    - UI 库具体选择（例如 AntD / MUI）。
    - Python Web 框架（FastAPI / Flask）。
    - monorepo 包管理工具（建议 pnpm）。

### 阶段 1：工程框架搭建

1. **初始化 monorepo 与前端基础工程**
    - 引入 pnpm/yarn workspace，配置 `apps/*` 与 `packages/*`。
    - 在 `apps/web` 中使用 Vite + React + TS 初始化项目。
    - 配置基础 lint/format（ESLint + Prettier + TypeScript 基础规则）。
2. **完成统一入口与基础布局**
    - 实现平台根布局（导航 + 内容区）。
    - 配置基础路由：
        - `/`（首页）、`/sketcher`、`/dwg-converter`、`/drawing-review`、`/cad-linter`。
    - 为每个子路由提供占位页（仅简单文字 + 布局）。
3. **保留并隔离现有 Sketcher**
    - 将当前 `index.html` + 相关 JS/CSS 移入 `legacy/sketcher-static/`（或类似目录），保证原始功能仍可访问。
    - 在平台中提供一个“旧版 Sketcher”入口（例如开发期路由 `/sketcher-legacy`）。

### 阶段 2：Sketcher 模块化重构

1. **抽取核心逻辑到 `sketcher-core`**
    - 从现有 JS 中识别：
        - 几何/图元模型。
        - 视图变换（缩放、平移）。
        - 选择/高亮/命令执行逻辑。
    - 将其迁移为 TypeScript 模块，定义清晰的 API（命令与状态）。
2. **实现 React 版 `sketcher-ui`**
    - 使用选定的 UI 库构建新 UI：
        - 顶部工具栏（图元创建、选择、撤销重做等）。
        - 左/右侧面板（属性、约束表、图元列表等）。
        - 中间画布组件（canvas 或 SVG）。
    - 将 `sketcher-core` 状态通过 hooks 接入 React 组件。
3. **替换平台 `/sketcher` 路由**
    - 将 `/sketcher` 从占位页切换为加载 `<SketcherPage />`。
    - 保持 `/sketcher-legacy` 可访问用于对照测试，直到新版本稳定。

### 阶段 3：新增 DWG 转换与 Linter 模块

1. **DWG→DXF 转换**
    - 在后端实现基础的 `POST /api/dwg/convert`。
    - 在前端 `dwg-converter-ui` 中实现上传/进度/结果展示。
2. **CAD Linter**
    - 设计 linter 规则模型与结果结构（前后端共享）。
    - 后端实现基础规则集（如图层命名、线宽限制等）。
    - 前端实现结果列表 + 简单定位联动（如点击问题，跳转到预览的对应位置）。

### 阶段 4：图纸审查模块与模块间联动

1. **图纸审查基本流程**
    - 前端实现审查任务列表/详情页，支持创建任务、查看状态。
    - 审查详情页中嵌入 Sketcher 或图纸预览组件。
2. **与 Linter / DWG 转换联动**
    - 在审查任务中引用 linter 报告，支持“一键跳转到问题”。
    - 支持基于转换后的 DXF 或内部数据生成审查视图。

### 阶段 5：工程化优化与插件化预留

- 抽象模块注册机制（轻量）：
    - 每个 `*-ui` 模块导出诸如 `getRoutes()`、`getMenuEntries()` 等接口。
    - 平台在启动时统一收集，构建路由与导航。
- 抽取和稳定 `cad-core` 与 `ui` 的 API，减少后续破坏性变更。

## 8. 待决策/后续需要确认的点

1. **UI 库最终选择**
    - 选型候选：Ant Design / MUI / 其他。
    - 考虑因素：
        - 团队熟悉度。
        - TypeScript 支持与文档质量。
        - 表格/表单/复杂布局的表现。
2. **Python Web 框架**
    - 倾向 FastAPI（类型良好，自动文档）。
    - 备选 Flask（简单、成熟）。
3. **包管理工具**
    - 建议 pnpm（性能与磁盘占用更优）。
    - 备选 npm workspaces / Yarn workspaces。
4. **统一代码规范**
    - ESLint 规则集（例如基于 `eslint-config-react-app` 或自定义）。
    - Prettier 格式化配置。
    - 提交前钩子（lint-staged + husky）是否需要。
5. **DWG/DXF 底层解析方案**
    - 使用现有成熟库（商业/开源）还是自研/封装现有工具。
    - 对 Python 与前端数据结构的映射方式。

## 9. 近期具体行动清单（建议）

1. 在 dev_records 中记录本规划（已完成）。
2. 拆分第一阶段具体任务：
    - 初始化 `apps/web`（React + TS + Vite）。
    - 配置基础路由和占位页面。
    - 将现有 `index.html` 移入 `legacy/`，保留访问能力。
3. 为第二阶段提前做准备：
    - 粗略梳理现有 Sketcher 代码结构，初步划分哪些部分属于 `sketcher-core`。
    - 识别所有需要前后端共享的数据结构，为后续 `cad-core` 和 Python 模型设计打基础。

> 本文档定位为“平台化重构的高层规划与架构设计”，后续可以在同目录新增更细的实施记录文件（例如 `cad_platform_phase1_impl.md`、`sketcher_core_design.md` 等），按阶段沉淀细节与决策。 

