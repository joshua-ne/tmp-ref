# Sketcher 设计说明（React + TS 版本）

日期：2025-11-19  
适用范围：`@ns-cad/sketcher-core` 和 `@ns-cad/sketcher-ui`，以及在 `apps/web` 中通过 `/sketcher` 路由使用的页面。

本文旨在帮助新加入的前端/后端/几何算法同学理解 Sketcher 的数据模型、坐标系、交互流程和扩展点，为后续演进（约束求解、与 DWG/DXF/Linter 的联动）打基础。

---

## 1. 模块角色与边界

### 1.1 @ns-cad/sketcher-core

职责：

- 定义 Sketcher 的核心数据结构：
    - 文档（`SketchDocument`）
    - 图元（`SketchPrimitive`）
    - 视图状态（`ViewState`）
- 提供与 UI 无关的核心算法：
    - 坐标变换：CAD 坐标 ↔ 画布坐标。
    - 视图适配：根据当前文档内容自动缩放/居中（fit-to-screen）。
- 不依赖 React 或任何 UI 库，仅依赖 TypeScript 标准类型。

当前文件：

- `packages/sketcher-core/src/index.ts`

### 1.2 @ns-cad/sketcher-ui

职责：

- 基于 `sketcher-core` 提供可直接挂载到平台壳的 React 页面组件：
    - `SketcherPage`（默认导出）。
- 集成 UI 和交互逻辑：
    - 使用 Ant Design 搭建布局、Tabs、表格、表单。
    - Canvas 绘制与鼠标交互。
    - JSON 加载/导出、属性编辑、数据表和约束联动。
    - 撤销/重做。

当前文件：

- `packages/sketcher-ui/src/SketcherPage.tsx`
- `packages/sketcher-ui/src/index.tsx`

平台接入：

- `apps/web/src/router/routes.tsx` 中 `/sketcher` 路由指向 `@ns-cad/sketcher-ui` 默认导出的 `SketcherPage`。

---

## 2. 数据模型

### 2.1 基本向量类型

`@ns-cad/sketcher-core` 中定义：

- `Vec2`
    - 描述二维坐标（CAD 或画布）：
        - `x: number`
        - `y: number`

### 2.2 图元（SketchPrimitive）

```ts
export type SketchPrimitiveType = "POINT" | "LINE" | "CIRCLE" | "ARC";

export type SketchPrimitive = {
    id: number;
    type: SketchPrimitiveType;
    isConstruction: boolean;
    params: number[];
};
```

约定与旧 JSON 的映射关系：

- `id` ↔ 旧 JSON 中 `primitives[*].oid`（数字 ID）。
- `type` ↔ `primitives[*].ptype`（字符串类型）。
- `isConstruction` ↔ `primitives[*].is_construction`。
- `params` ↔ `primitives[*].nums: number[]`。

参数含义（与旧版一致）：

- `POINT`：
    - `params = [x, y]`
- `LINE`：
    - `params = [x1, y1, x2, y2]`
- `CIRCLE`：
    - `params = [cx, cy, r]`
- `ARC`：
    - `params = [cx, cy, r, startAngle, endAngle]`
    - 角度为弧度制，方向与旧版一致。

### 2.3 文档（SketchDocument）

```ts
export type SketchDocument = {
    id: string;
    primitives: SketchPrimitive[];
};
```

说明：

- 当前只包含 `id` 和 `primitives`，未来可扩展：
    - 图层信息（layer）。
    - 块/组件引用。
    - 元数据（单位、精度、来源等）。

辅助函数：

- `createEmptyDocument(id: string): SketchDocument`

### 2.4 视图状态（ViewState）

```ts
export type ViewState = {
    offsetX: number;
    offsetY: number;
    scale: number;
    canvasWidth: number;
    canvasHeight: number;
};
```

语义：

- `offsetX` / `offsetY`：
    - CAD 坐标系原点在画布上的位置（以像素为单位）。
    - 在 Canvas 上，点 `(0,0)` 被映射到 `(offsetX, offsetY)`。
- `scale`：
    - CAD 单位与画布像素之间的比例系数。
    - 例如 `scale = 5` 时，CAD 中长度 1 对应画布上 5 像素。
- `canvasWidth` / `canvasHeight`：
    - 画布的实际像素尺寸。
    - 用于计算视图适配缩放（fit-to-screen）等。

初始化：

- `createInitialViewState()`：
    - 默认 `scale = 5`，`offsetX/offsetY = 0`，宽高为 `0`（后续通过实际 canvas size 更新）。
- `setCanvasSize(view, width, height)`：
    - 在 React 组件中由 canvas 容器 `getBoundingClientRect()` 得到尺寸，调用该函数更新 `canvasWidth/height`。

### 2.5 全局状态（SketcherState，核心层）

```ts
export type SketcherState = {
    document: SketchDocument | null;
    view: ViewState;
    selectedPrimitiveId: number | null;
};
```

说明：

- 目前 React 端没有直接复用此结构，而是用自己的 `useState` 对 `document/view/selectedId` 进行管理。
- 若未来需要将状态抽象成可共享的“store”（例如用于 Web Worker 或后端同步），可考虑在核心层进一步扩展此类型与相关 API。

---

## 3. 坐标系与视图算法

### 3.1 坐标转换

核心函数在 `@ns-cad/sketcher-core` 中：

- `toCanvasPoint(view: ViewState, point: Vec2): Vec2`
    - 将 CAD 坐标转换为画布坐标：
        - `canvasX = point.x * scale + offsetX`
        - `canvasY = -point.y * scale + offsetY`
    - 注意 Y 轴为向上为正，Canvas 默认向下为正，因此需取负号。

- `toCadPoint(view: ViewState, point: Vec2): Vec2`
    - 画布 → CAD：
        - `cadX = (point.x - offsetX) / scale`
        - `cadY = -(point.y - offsetY) / scale`

在 React 端（`SketcherPage` 中）：

- 所有鼠标位置先从 `clientX/clientY` 转为 canvas 内坐标 `canvasPoint`，再通过 `toCadPoint` 得到 CAD 坐标，用于命中测试和几何修改。
- 绘制时，所有几何点都通过 `toCanvasPoint` 再转到画布坐标。

### 3.2 视图适配（fit-to-screen）

函数：`fitViewToDocument(view: ViewState, document: SketchDocument | null, margin = 20): ViewState`

算法（与旧版 `fitToScreen()` 对齐）：

1. 遍历所有图元，计算 CAD 空间中的包围盒：
    - CIRCLE / ARC：利用圆心和半径。
    - LINE：利用端点。
    - POINT：利用点坐标。
2. 在包围盒基础上扩大 `margin`。
3. 根据画布尺寸 (`canvasWidth/Height`) 计算适配缩放：
    - `scaleX = canvasWidth / width`
    - `scaleY = canvasHeight / height`
    - `scale = min(scaleX, scaleY)`，并限制在 `[0.1, 50]` 范围内。
4. 根据中心点将图形居中：
    - `offsetX = canvasWidth / 2 - centerX * scale`
    - `offsetY = canvasHeight / 2 + centerY * scale`

在 React 中：

- 加载 JSON 后调用 `fitViewToDocument`，实现“自适应视图”。
- 画布 resize 时也会根据当前文档重新适配（防止窗口大小变化导致视图不合理）。

---

## 4. React 版 Sketcher UI 结构

### 4.1 页面布局（SketcherPage）

顶层结构（使用 Ant Design `Layout`）：

- 顶部 `Header`：
    - 标题：`Sketcher` + “React + TypeScript 版本”说明。
    - 操作按钮：
        - `撤销` / `重做`
        - `删除选中元素`
- 中间 `Layout`：
    - 左侧 `Sider`（宽度约 360px）：
        - `Tabs`（JSON / 数据 / 属性）。
    - 右侧 `Content`：
        - `Card`：画布 + 工具按钮（LINE/CIRCLE/ARC/POINT + 自适应视图）。
        - 底部状态区域：当前 CAD 坐标、悬停信息、状态文本。

### 4.2 左侧面板 Tabs

三个主要 tab：

1. `JSON`
    - 上半部分：输入 JSON（`TextArea` + “加载图纸”按钮）。
    - 下半部分：输出 JSON（只读 `TextArea`）。
    - 使用 `parseJsonToData` / `buildJsonFromData` 在 JSON 与内部数据结构之间转换。
2. `数据`
    - 几何元素（Primitives）表：
        - 列：ID / 类型 / 参数预览 / 构造线。
        - 行 hover：高亮对应图元。
        - 行 click：选中图元。
    - 约束（Constraints）表：
        - 列：序号 / 类型 / 引用 / 参数值。
        - 与画布联动高亮相关图元。
    - 跳过的元素 / 约束：
        - 显示 `sidecars.skipped_primitives` / `sidecars.skipped_constraints`。
3. `属性`
    - 当选中图元时，根据 `type` 显示对应的参数编辑器：
        - 圆：`cx/cy/radius`
        - 线：`x1/y1/x2/y2`
        - 弧：`cx/cy/radius/startAngle/endAngle`
        - 点：`px/py`
    - `isConstruction` 复选框。
    - “应用更改”按钮调用 `handleApplyProperties` 更新几何参数和构造线标记。

Tab 联动：

- 加载 JSON 成功 → 自动切换到 `数据` Tab。
- 在画布或数据表中选中元素 → 自动切换到 `属性` Tab。
- 清除选中 → 切换回 `数据` Tab。

---

## 5. 画布交互设计

### 5.1 状态引用（useRef）

为避免频繁重渲染，交互中使用多组 `useRef` 存放临时状态：

- `isPanningRef` / `panStartRef`：是否正在平移画布、平移起点。
- `isDraggingRef`：是否正在拖拽（包括拖拽元素或控制点）。
- `dragElementIdRef`：正在拖拽的元素 ID。
- `dragOffsetRef`：拖拽开始时 CAD 坐标与元素基准点的偏移。
- `activeControlPointRef`：正在拖拽的控制点信息（类型、索引等）。
- `geometryDirtyRef`：当前拖拽周期内是否已经变更了几何数据。
- `historyRef`：撤销/重做栈：
    - `undoStack: SketcherData[]`
    - `redoStack: SketcherData[]`

### 5.2 鼠标事件逻辑（简化流程）

#### 5.2.1 鼠标按下（handleCanvasMouseDown）

1. 计算当前鼠标在 canvas 内的坐标 `canvasPoint`，并映射到 CAD 坐标（用于拖拽偏移）。
2. 工具模式（`activeTool` 非空且左键）：
    - 创建一个新文档（若不存在）或在当前文档内追加图元。
    - 将新图元设为选中。
    - 使用 `applyDataChange` 记录历史。
    - 切换到 `属性` Tab。
3. 平移模式：
    - 若中键 (`button === 1`) 或按住 `Alt` 键：
        - `isPanningRef.current = true`，`panStartRef = canvasPoint`。
        - 状态栏提示“拖动视图”。
4. 控制点编辑：
    - 若当前已有选中图元，使用 `hitControlPoint` 判断是否命中其控制点。
    - 命中则设置 `activeControlPointRef`，`isDraggingRef.current = true`，状态栏提示“拖动某控制点”。
5. 元素拖拽/选中：
    - 使用 `findPrimitiveAtPoint` 查找点击位置附近的图元。
    - 如果命中：
        - 更新选中 ID，切到 `属性` Tab。
        - 记录拖拽偏移 `dragOffsetRef`，并设置 `dragElementIdRef`、`isDraggingRef`，准备拖拽。
    - 否则：
        - 清空选中与高亮，切到 `数据` Tab，状态栏提示“未选中任何元素”。

#### 5.2.2 鼠标移动（handleCanvasMouseMove）

1. 更新 CAD 坐标显示。
2. 若 `isPanningRef.current` 为真：
    - 计算 `dx/dy`，更新视图 `offsetX/offsetY`，更新 `panStartRef`，返回。
3. 若 `isDraggingRef.current` 为真：
    - 若存在 `activeControlPointRef`：
        - 调用 `editPrimitiveViaControlPoint`，通过 `applyGeometryChange` 更新对应图元。
        - 设置 `geometryDirtyRef.current = true`。
    - 若存在 `dragElementIdRef` 和 `dragOffsetRef`：
        - 调用 `dragPrimitiveTo`，通过 `applyGeometryChange` 更新该图元的位置。
        - 同样标记几何数据已变更。
    - 处理完返回，不再执行 hover 逻辑。
4. 若不在平移/拖拽模式：
    - 使用 `findPrimitiveAtPoint` 更新 `hoverPrimitiveId`，用于悬停高亮和信息显示。

#### 5.2.3 鼠标抬起与离开（handleCanvasMouseUp / handleCanvasLeave）

1. 如果 `geometryDirtyRef.current` 为真：
    - 将当前 `data` 拷贝一份压入 `undoStack`。
    - 若栈长度超过上限（100），从头部丢弃旧记录。
    - 清空 `redoStack`。
    - 重置 `geometryDirtyRef`。
2. 重置交互相关 `ref`：
    - `isPanningRef`、`isDraggingRef`、`panStartRef`、`activeControlPointRef`、`dragElementIdRef`、`dragOffsetRef`。
3. `handleCanvasLeave` 额外清空：
    - `hoverPrimitiveId` 和 `cursorCadPoint`。

#### 5.2.4 滚轮缩放（handleWheel）

逻辑与核心层 `fitViewToDocument` 一致：

- 以鼠标所在点为缩放中心，调整 `view.scale`，限制在 `[0.1, 50]` 范围。
- 根据当前 CAD 坐标计算新的 `offsetX/offsetY`，保持视觉上“以鼠标为中心缩放”的体验。

---

## 6. 撤销/重做与快捷键

### 6.1 撤销/重做栈

结构：

- `historyRef.current = { undoStack: SketcherData[], redoStack: SketcherData[] }`

更新策略：

- 加载 JSON / 删除元素 / 属性应用等离散操作：
    - 使用 `applyDataChange`，在更新完成后把新状态压入 `undoStack`，清空 `redoStack`。
- 拖拽/控制点编辑等连续操作：
    - 使用 `applyGeometryChange` 在每帧更新几何数据，只设置 `geometryDirtyRef.current = true`。
    - 在鼠标抬起/离开时，将最终状态压入 `undoStack`，清空 `redoStack`。

### 6.2 快捷键

使用 `useEffect` 在组件挂载时注册：

- 在非可编辑元素（非 input/textarea/contentEditable）上：
    - `Ctrl/Cmd + Z` → `handleUndo()`
    - `Ctrl/Cmd + Y` → `handleRedo()`

---

## 7. 与旧版行为对齐情况

React 版 Sketcher 已覆盖的旧版能力：

- JSON 加载 / 导出（兼容旧结构）。
- 画布绘制、网格和轴线。
- 鼠标滚轮缩放与 fit-to-screen。
- 悬停高亮与 CAD 坐标显示。
- 元素选中（画布 + 表格）。
- 控制点编辑（圆、线、弧、点）。
- 元素拖拽平移。
- 约束和跳过项表与画布高亮联动。
- 撤销/重做（按钮 + 快捷键）。

有意简化或暂未实现的旧版细节：

- 工具“拖拽预览”模式（旧版的 floating toolbar 拖拽）：
    - 新版采用“点击工具按钮 + 在画布点击放置”的模式。
- 高 DPI 画布设置（旧版通过 devicePixelRatio 提高分辨率）：
    - 新版目前使用简单的 canvas 宽高设置，后续可根据需要补充 dpi 逻辑。
- 部分光标样式切换：
    - 暂采用简化策略（未完全复制旧版所有 cursor 状态）。

---

## 8. 扩展与演进建议

1. 将 Sketcher 与未来 `cad-core` 整合：
    - 把通用图元模型（layer、color、linetype）提取到 `cad-core`。
    - Sketcher 的 `SketchPrimitive` 可引用或扩展这些通用结构。
2. 增加约束求解与 Linter 联动：
    - 在 `sketcher-core` 中为约束（constraints）增加类型定义。
    - 与 CAD Linter 模块共享部分数据结构，使 Linter 可以对 Sketcher 内部图元进行规则检查。
3. 支持多文档/多视图：
    - 当前 `SketcherPage` 面向单文档；未来可以在平台壳中增加“项目/文件选择”，在 `SketcherPage` 中接收文档 ID 或数据源配置。
4. 与后端协作：
    - 若后端提供“自动修正”建议（例如 Linter 提示并给出修复参数），可直接映射到 `SketchPrimitive` 的 `params` 修改上，实现“一键修复”类操作。

> 如果后续对 Sketcher 的内部结构进行较大调整（例如引入约束求解器、支持参数化建模等），建议在新的 dev_record 中扩展本文档，而不是修改历史记录，以保留演进轨迹。 

