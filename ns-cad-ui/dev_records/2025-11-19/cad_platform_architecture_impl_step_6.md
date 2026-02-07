# CAD 平台化实施记录 Step 6 —— Sketcher 核心视图模型抽象（为移除旧版做准备）

日期：2025-11-19  
目标：从现有 `js/state.js` / `js/renderer.js` 的视图与缩放逻辑中抽出核心概念，在 `@ns-cad/sketcher-core` 中建立类型安全的视图模型与基础算法，为后续 React 版 Sketcher 和最终移除旧版 `index.html` 做准备。

## 本步范围

- 只改动 `@ns-cad/sketcher-core`，不动旧版 JS 文件的行为。
- 在 TypeScript 中抽象出：
    - 文档 / 图元模型。
    - 视图状态（offset/scale/canvas 尺寸）。
    - 坐标转换方法（CAD 坐标 ↔ 画布坐标）。
    - “缩放以适配图元”的视图计算逻辑（对应旧版的 `fitToScreen`）。
- 为后续 React 画布组件提供纯函数 API，让交互逻辑可以不直接依赖 DOM。

## 具体改动内容

### 1. 扩展并调整 Sketcher 核心类型

修改文件：`packages/sketcher-core/src/index.ts`

- `SketchPrimitive`：
    - 旧：`id: string; type: SketchPrimitiveType; isConstruction: boolean; params: number[];`
    - 新：
        - `id: number;` —— 与旧版 JSON 中的 `oid` 对齐（数字 ID，更便于与表格等联动）。
        - `type: SketchPrimitiveType;`
        - `isConstruction: boolean;` —— 对应旧版的 `is_construction`。
        - `params: number[];` —— 对应旧版的 `nums` 数组。
- `SketchDocument`：
    - 保持结构：`{ id: string; primitives: SketchPrimitive[] }`。
- `ViewState`：
    - 旧：`offsetX`, `offsetY`, `scale`。
    - 新增画布尺寸：
        - `offsetX: number;`
        - `offsetY: number;`
        - `scale: number;`
        - `canvasWidth: number;`
        - `canvasHeight: number;`
    - 这与旧版 `state` 中对 `canvas.width` / `canvas.height` 的使用解耦，使视图计算成为纯函数。
- `SketcherState`：
    - 旧：`selectedPrimitiveId: string | null;`
    - 新：`selectedPrimitiveId: number | null;`，与 `SketchPrimitive.id` 类型对齐。

> 说明：旧版 JS 中 `state.currentData.primitives[*].oid` 使用的是数字 ID，本步在 TS 模型中也统一为数字。

### 2. 初始化函数调整

- `createInitialViewState()`：
    - 旧：`scale` 默认 `1`。
    - 新：`scale` 默认 `5`，更贴近旧版 `state.viewScale = 5` 的初始缩放习惯。
    - 新增默认画布尺寸：
        - `canvasWidth: 0`
        - `canvasHeight: 0`
- `createInitialSketcherState()`：
    - 组合新的 `ViewState` 与 `selectedPrimitiveId: null`。

这些默认值并不会改变现有 JS 行为，因为当前 TS 核心尚未接入旧版代码，仅服务未来的 React 实现。

### 3. 视图相关纯函数

新增函数（`packages/sketcher-core/src/index.ts` 中）：

1. `setCanvasSize(view: ViewState, width: number, height: number): ViewState`
    - 作用：在不依赖 DOM 的情况下更新视图中的画布尺寸。
    - 用于 React 画布组件在 `resize` 时，将新宽高更新到核心状态。

2. `centerViewOnOrigin(view: ViewState): ViewState`
    - 对应旧版 `centerView()` 的思路，但更加通用：
        - 在已知 `canvasWidth` / `canvasHeight` 的前提下，将视图原点（0,0）居中显示。
    - 未来可用于加载空文档或重置视图状态。

3. `toCanvasPoint(view: ViewState, point: Vec2): Vec2`
    - 实现与旧版 `toCanvasX` / `toCanvasY` 相同的逻辑，但以向量形式表达：
        - `x_canvas = x_cad * scale + offsetX`
        - `y_canvas = -y_cad * scale + offsetY`

4. `toCadPoint(view: ViewState, point: Vec2): Vec2`
    - 反向转换，对应旧版 `toCadX` / `toCadY`：
        - `x_cad = (x_canvas - offsetX) / scale`
        - `y_cad = -(y_canvas - offsetY) / scale`

> 这些函数后续会被 React 版交互逻辑使用，用于鼠标坐标与 CAD 坐标之间的互相转换。

### 4. 适配文档的视图缩放（fitToScreen）

新增函数：`fitViewToDocument(view: ViewState, document: SketchDocument | null, margin = 20): ViewState`

- 目标：将旧版 `fitToScreen()` 中的算法迁移到 TypeScript 核心层，并与新的类型体系对齐。
- 实现步骤与旧版一致：
    1. 遍历 `document.primitives`，根据类型计算包围盒：
        - `CIRCLE`: 以 `(cx, cy, r)` 扩展包围盒。
        - `LINE`: 以两端点扩展包围盒。
        - `ARC`: 先按整圆半径扩展包围盒（后续如需更精确可再细化）。
        - `POINT`: 直接使用点坐标。
    2. 在包围盒基础上外扩 `margin`。
    3. 按 `canvasWidth` / `canvasHeight` 计算 `scaleX` / `scaleY`，取最小值作为新的缩放比例。
        - 限制到 `[0.1, 50]` 范围内，与旧版逻辑一致。
    4. 将几何中心对齐到画布中心，计算新的 `offsetX` / `offsetY`。
- 函数返回新的 `ViewState`，不修改传入参数，使得调用者可以使用不可变更新方式管理状态。

这为 React 画布组件提供了“加载文档后自动适配视图”的基础能力，未来在 `/sketcher` 路由中可以直接调用。

## 与“移除旧版 Sketcher”的关系

通过本步，`@ns-cad/sketcher-core` 已经具备了：

- 文档与图元的基础数据模型（可映射旧 JSON 中的 primitives）。
- 视图状态的表达方式（offset / scale / canvas 尺寸）。
- 坐标映射与 fit-to-screen 的核心算法。

后续只要按以下方向推进，即可逐步摆脱旧 `index.html` + jQuery 版本：

1. 在 `@ns-cad/sketcher-ui` 中实现基于 React 的画布组件：
    - 使用 `SketcherState` + 以上视图函数处理缩放/平移。
    - 将鼠标事件转换为 `Vec2`，通过 `toCadPoint` 与 `toCanvasPoint` 完成几何逻辑。
2. 将 JSON 加载、属性面板、数据表等功能分别迁移到 React 组件中：
    - 直接操作 `SketchDocument` / `SketchPrimitive`。
    - 使用 Ant Design 的 `Form` / `Table` 等组件替代 jQuery DOM 操作。
3. 当 React 版 Sketcher 的功能达到与旧版基本等价：
    - 将平台壳 `/sketcher` 正式作为唯一入口。
    - 删除根目录 `index.html` 中的旧版 UI 与相关 jQuery 绑定，只保留必要的静态资源或将逻辑完全迁移到 TypeScript 包中。

本步是上述路线的“模型与算法抽象”阶段，尚未改变任何 UI 行为，但为后续完全移除旧版 Sketcher 打下了核心数据与视图层的基础。 

