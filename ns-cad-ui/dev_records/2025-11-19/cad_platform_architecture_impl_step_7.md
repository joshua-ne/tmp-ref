# CAD 平台化实施记录 Step 7 —— React 版 Sketcher UI 初步完成迁移

日期：2025-11-19  
目标：在 `@ns-cad/sketcher-ui` 中实现一个尽可能覆盖旧版功能的 React 版 Sketcher 页面，包括：JSON 加载与导出、画布绘制与缩放、元素选中与新增、属性编辑、数据表与约束高亮等，为后续完全移除旧版 `index.html` 打下基础。

## 本步范围

- 将旧版 `renderer.js` / `interactions.js` / `toolbar.js` / `tables.js` 中的核心能力用 React + TypeScript + Ant Design 重构到 `@ns-cad/sketcher-ui`。
- 通过 `apps/web` 的 `/sketcher` 路由直接渲染新的 React 版 Sketcher 页面。
- 保持旧版静态 Sketcher 不动，作为对照与备用入口。

## 具体改动内容

### 1. 为 sketcher-ui 引入 Ant Design 依赖

修改文件：`packages/sketcher-ui/package.json`

- 在 `dependencies` 中加入：
    - `"antd": "^5.21.0"`
- 在 `peerDependencies` 中也声明：
    - `"antd": "^5.21.0"`

说明：

- 这样 `@ns-cad/sketcher-ui` 可以直接使用 Ant Design 组件，与 `apps/web` 保持 UI 一致。
- CSS 重置仍由 `apps/web/src/main.tsx` 中引入的 `antd/dist/reset.css` 提供。

### 2. 新建 React 版 Sketcher 页面组件

新增文件：`packages/sketcher-ui/src/SketcherPage.tsx`

核心结构：

- 使用 Ant Design `Layout` 构建页面：
    - 顶部 `Header`：
        - 标题：`Sketcher React + TypeScript 版本`。
        - 右侧按钮：`撤销`、`重做`、`删除选中元素`。
    - 中间 `Layout`：
        - 左侧 `Sider`：宽度约 360px，为侧边面板区域。
        - 右侧 `Content`：为画布与状态显示区域。

#### 2.1 核心状态管理

- 使用 `@ns-cad/sketcher-core` 中的类型与工具：
    - `SketchDocument`、`SketchPrimitive`、`SketchPrimitiveType`、`Vec2`、`ViewState`。
    - `createEmptyDocument`、`createInitialViewState`、`setCanvasSize`、`fitViewToDocument`、`toCadPoint`、`toCanvasPoint`。
- 在 React 组件中维护的主要状态：
    - `data: SketcherData`：
        - `document: SketchDocument | null`
        - `constraints: any[]`
        - `sidecars: { skipped_primitives?: any[]; skipped_constraints?: any[] }`
    - `view: ViewState`：视图偏移、缩放和画布尺寸。
    - `hoverPrimitiveId: number | null`：当前悬停元素 ID。
    - `selectedPrimitiveId: number | null`：当前选中元素 ID。
    - `highlightPrimitiveIds: number[]`：用于高亮（例如从表格或约束跳转）。
    - `statusText: string`：状态栏信息（替代旧版 `#status`）。
    - `jsonInput: string` / `jsonOutput: string`：JSON 输入与输出内容。
    - `cursorCadPoint: Vec2 | null`：当前鼠标 CAD 坐标。
    - `hoverInfo: string`：当前悬停元素信息。
    - `activeTool: ToolType`：当前选中的绘图工具（`LINE`/`CIRCLE`/`ARC`/`POINT` 或空）。
    - `propertyValues: PropertyValues`：属性编辑面板中当前元素的字段值（例如 `cx`/`cy`/`radius` 等）。
- 历史记录：
    - 使用 `historyRef: HistoryState` 模拟旧版 `history.js`：
        - `undoStack: SketcherData[]`
        - `redoStack: SketcherData[]`
    - 提供：
        - `handleUndo()`：从 `undoStack` 回退到上一状态，并推入 `redoStack`。
        - `handleRedo()`：从 `redoStack` 取出最新状态并恢复到当前。
    - 通过 `applyDataChange()` 统一在数据更新后记录快照，并更新 `jsonOutput`。

#### 2.2 JSON 加载与导出

辅助函数：

- `mapPrimitiveFromRaw(raw, fallbackId)` / `mapPrimitiveToRaw(primitive)`：
    - 在旧版 JSON 结构与内部 `SketchPrimitive` 结构之间转换：
        - `oid` ↔ `id`
        - `ptype` ↔ `type`
        - `nums` ↔ `params`
        - `is_construction` ↔ `isConstruction`
- `parseJsonToData(jsonText: string): SketcherData`：
    - 将原始 JSON 解析为：
        - 规范化 `SketchDocument`（只对 primitives 进行数据整形）。
        - 保留 `constraints` 和 `sidecars` 原始结构。
- `buildJsonFromData(data: SketcherData): string`：
    - 将当前状态重新序列化回旧版 JSON 结构，供导出查看。

界面与交互：

- 在侧边 Tabs 中的 “JSON” 面板：
    - 上半部分 “输入 JSON”：
        - `TextArea` 输入框，配合“加载图纸”按钮。
        - 点击按钮时调用 `handleLoadFromJson()`：
            - 解析 JSON。
            - 更新 `data.document`、`constraints`、`sidecars`。
            - 初始化 `undoStack` 为当前状态快照。
            - 使用 `fitViewToDocument()` 自动调整视图缩放与位置。
    - 下半部分 “输出 JSON”：
        - `TextArea` 只读展示 `jsonOutput`。
        - 每次数据变更通过 `buildJsonFromData()` 生成最新 JSON。

#### 2.3 画布绘制与缩放

- 使用 `canvasRef` 和 `canvasContainerRef` 管理画布：
    - `useEffect` 中监听窗口 resize：
        - 根据容器尺寸设置 canvas 的 `width` / `height`。
        - 使用 `setCanvasSize()` 更新 `view`，并在有文档时调用 `fitViewToDocument()`。
- 绘制函数：
    - `drawSketch(canvas, view, document, selectedId, hoveredId, highlightIds)`：
        - 清空画布。
        - 调用 `drawGrid()` 绘制网格（按 `view.scale` 调整）。
        - 调用 `drawAxes()` 绘制坐标轴。
        - 遍历 `document.primitives`，调用 `drawPrimitive()` 绘制主图元。
        - 对选中元素与悬停元素，分别调用 `drawOutlinedPrimitive()` 用不同颜色虚线描边。
    - `drawPrimitive()` / `drawCircle()` / `drawLine()` / `drawArc()` / `drawPoint()`：
        - 使用 `toCanvasPoint()` 将 CAD 坐标转换为画布坐标。
        - 保留旧版视觉风格（圆心/端点的小标记等）。
- 缩放逻辑：
    - `handleWheel()`：
        - 与旧版类似，从鼠标所在位置进行缩放：
            - 计算当前鼠标 canvas 坐标与 CAD 坐标。
            - 根据滚动方向调整 `scale`。
            - 更新 `offsetX`/`offsetY`，保持缩放过程相对鼠标位置稳定。
    - “自适应视图”按钮：
        - 调用 `handleFitToScreen()`，使用 `fitViewToDocument()` 让所有图元在视口内可见。

#### 2.4 元素选中、悬停与新增

- 悬停：
    - `handleCanvasMouseMove()`：
        - 将鼠标位置转换为 CAD 坐标，更新 `cursorCadPoint`。
        - 使用 `findPrimitiveAtPoint()`（内部调用 `isPointOnPrimitive()`）遍历图元并判断命中：
            - 算法与旧版 `isPointOnElement()` 基本一致。
        - 更新 `hoverPrimitiveId` 和底部 “悬停” 信息。
- 选中：
    - `handleCanvasClick()`：
        - 在未选择工具时：
            - 使用 `findPrimitiveAtPoint()` 查找点击位置附近的图元。
            - 若命中，更新 `selectedPrimitiveId`，同步属性面板与状态栏。
            - 若未命中，清空选中状态。
    - 从数据表选中：
        - 在 primitives 表格 `onRow` 的 `onClick` 中同样更新 `selectedPrimitiveId` 与状态栏信息。
- 新增元素：
    - 工具栏按钮：
        - “LINE” / “CIRCLE” / “ARC” / “POINT” 对应 `activeTool`。
        - 再次点击同一工具按钮会取消选择。
    - 在画布上点击时，如果当前有 `activeTool`：
        - 通过 `createPrimitiveAt(type, view, canvasPoint, currentDocument)` 创建新图元：
            - 使用当前 CAD 坐标作为基准点，并根据类型设置默认参数（如线段长度、圆半径）。
        - 将新图元追加到文档 primitives 列表中。
        - 更新 `selectedPrimitiveId`、状态栏和历史记录。

> 当前版本暂未实现“拖拽工具预览”和“拖拽移动元素/控制点”功能，这部分将作为后续一步迁移。

#### 2.5 属性编辑面板

- 侧边 Tabs 中 “属性” 面板：
    - 在 `selectedPrimitiveId` 为 null 时提示“请先选中一个元素”。
    - 选中元素时：
        - 根据 `primitive.type` 显示对应的字段输入：
            - CIRCLE：`cx`、`cy`、`radius`
            - LINE：`x1`、`y1`、`x2`、`y2`
            - ARC：`cx`、`cy`、`radius`、`startAngle`、`endAngle`
            - POINT：`px`、`py`
        - 提供 “构造线” 复选框 (`isConstruction`)。
    - 状态同步：
        - `useEffect` 监听 `document` 和 `selectedPrimitiveId`，当选中元素变化时填充 `propertyValues`。
        - “应用更改”按钮触发 `handleApplyProperties()`：
            - 更新对应图元的 `params` 和 `isConstruction`。
            - 调用 `applyDataChange()` 记录历史、更新 JSON 输出与状态栏。

#### 2.6 数据表与约束高亮

- 数据表在 “数据” 面板中实现：
    - “几何元素 (Primitives)”：
        - 使用 `Table<PrimitiveRow>` 展示：
            - ID / 类型 / 参数预览 / 是否构造线。
        - 行样式：
            - 当前选中行添加 `sketcher-row-selected` class。
            - 被高亮图元添加 `sketcher-row-highlight` class。
        - 鼠标事件：
            - `onMouseEnter` / `onMouseLeave` 调用 `handlePrimitiveRowHover()` 更新 `highlightPrimitiveIds`。
            - `onClick` 选中元素并更新状态栏。
    - “约束条件 (Constraints)”：
        - 参考旧版 `tables.js` 的展示逻辑：
            - 列包括：索引、类型、引用（Refs）、参数值（Cvals）。
            - 使用 `title` 属性展示完整详情。
        - 鼠标事件：
            - `onMouseEnter` / `onMouseLeave` 调用 `handleConstraintRowHover()`，根据约束 `refs` 高亮相关图元。
            - `onClick` 调用 `handleConstraintRowClick()`，选中相关的第一个图元，并更新状态栏。
    - “跳过的元素 / 跳过的约束”：
        - 将 `sidecars.skipped_primitives` 和 `sidecars.skipped_constraints` 映射为对应的表格行，方便观察解析/转换过程中的异常。

### 3. 暴露组件与对接平台壳

新增文件：

- `packages/sketcher-ui/src/index.tsx`
    - 默认导出 `SketcherPage`。
    - 暴露 `SketcherPageProps` 类型（目前为空对象占位）。
- `packages/sketcher-ui/src/types.ts`
    - 定义 `SketcherPageProps` 类型，便于未来扩展。

`apps/web` 中 `/sketcher` 路由此前已经指向 `@ns-cad/sketcher-ui` 默认导出，因此无需额外调整即可渲染新的 React 版 Sketcher。

## 对现有项目的影响

- `/sketcher` 路由现在展示的是一个功能相对完整的 React 版 Sketcher：
    - 支持 JSON 加载与导出。
    - 支持画布渲染、缩放、基础选中与新增元素。
    - 支持查看/高亮约束与跳过项。
    - 支持编辑元素属性（位置、半径等）并实时反映到画布和 JSON。
- 旧版静态 `index.html` 与 jQuery 版 Sketcher 仍存在：
    - 方便对照验证行为。
    - 在 React 版本完全覆盖旧版能力之前，仍可作为备用入口。

## 后续工作与“移除旧版”的差距

要实现“可以将旧版 Sketcher 移除”的目标，还需要进一步迁移和完善：

- 交互层：
    - 拖拽移动元素（包括基于控制点的精细编辑）。
    - 更丰富的状态提示与错误处理。
    - 可能的键盘快捷键（撤销/重做等）。
- UI 细节：
    - 根据实际使用体验调整布局和样式，使之更接近或优于旧版。
    - 如有必要，引入自定义样式或在未来通过 `@ns-cad/ui` 抽象公共组件。

当这些部分完成并经过实际使用验证后，即可：

- 将 `apps/web` 的 `/sketcher` 路由视为唯一入口。
- 从根目录移除旧版 `index.html` 及相关 jQuery 绑定代码，或将其迁移到 `legacy/` 目录仅供参考。 

