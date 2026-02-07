# CAD 平台化实施记录 Step 8 —— React 版 Sketcher 交互细节迁移

日期：2025-11-19  
目标：将旧版 Sketcher 在画布交互上的细节能力（平移、拖拽、控制点编辑、侧边面板联动、快捷键等）尽可能完整地迁移到 React + TS 版 `@ns-cad/sketcher-ui`，使新版本在使用体验上接近旧版，为最终移除旧版 `index.html` 做实质准备。

## 本步范围

- 不再改动旧版 JS 文件，只参考其行为。
- 在 `packages/sketcher-ui/src/SketcherPage.tsx` 中完善：
    - 画布上的平移、元素拖拽与控制点编辑。
    - 与数据表、属性面板的联动行为。
    - 侧边 Tab 的自动切换。
    - 撤销/重做快捷键（Ctrl+Z / Ctrl+Y）。
- 在 Sketcher 核心模型 `@ns-cad/sketcher-core` 基础上实现这些交互（未进一步扩展核心类型）。

## 具体改动内容

### 1. 控制点与拖拽的基础类型与函数

修改文件：`packages/sketcher-ui/src/SketcherPage.tsx`

- 新增类型：
    - `ControlPointType`：`"center" | "radius" | "start" | "end" | "mid" | "point"`。
    - `ActiveControlPoint`：包含 `primitiveId`、`type` 和索引 `index`。
- 新增辅助函数：
    1. `hitControlPoint(view, primitive, canvasPoint)`：
        - 对应旧版 `isPointOnControlPoint`。
        - 将鼠标的 canvas 坐标转换为 CAD 坐标（`toCadPoint`），根据不同图元类型判断是否命中控制点：
            - CIRCLE：圆心和半径方向控制点。
            - LINE：起点和终点。
            - ARC：圆心、半径控制点、起点、终点和中点。
            - POINT：点本身。
        - 返回 `ActiveControlPoint` 或 `null`。
    2. `editPrimitiveViaControlPoint(primitive, controlPoint, newCadPoint)`：
        - 对应旧版 `editElementViaControlPoint`。
        - 根据控制点类型更新对应的几何参数（例如更新圆心、半径，或更新弧线起止角度等），返回新的 `SketchPrimitive`。
    3. `dragPrimitiveTo(primitive, newCadPoint, dragOffset)`：
        - 对应旧版 `dragElementTo`。
        - 使用起始拖拽时记录的偏移（`dragOffset`）计算图元整体平移量，更新参数并返回新图元。
- 新增控制点绘制函数：
    - `drawControlPoint(ctx, view, point, type)`：
        - 将 CAD 点转换为画布坐标，并绘制带白色描边的圆点。
        - 不同 control point 类型使用不同颜色（与旧版颜色风格保持一致）。
    - `drawControlPointsForPrimitive(ctx, view, primitive)`：
        - 对选中的图元绘制控制点：
            - CIRCLE：圆心 + 半径端点。
            - LINE：起点 + 终点。
            - ARC：圆心 + 半径点 + 起点 + 终点 + 中点。
            - POINT：点本身。
    - 在 `drawSketch` 中，当有选中图元时，调用 `drawControlPointsForPrimitive` 绘制控制点。

### 2. 画布交互状态（平移、拖拽、控制点）

- 新增若干 `useRef` 状态，用于存放交互过程中的临时信息（避免频繁重渲染）：
    - `isPanningRef` / `panStartRef`：是否正在平移视图，以及平移起点。
    - `isDraggingRef`：是否正在拖拽（元素或控制点）。
    - `dragElementIdRef`：当前正在拖拽的图元 ID。
    - `dragOffsetRef`：拖拽开始时 CAD 坐标与图元基准点之间的偏移量。
    - `activeControlPointRef`：当前正在拖拽的控制点信息。
    - `geometryDirtyRef`：标记本次拖拽/编辑期间几何数据是否发生变更，用于在鼠标释放时统一记录历史。

这些 ref 的职责与旧版 `state.isPanning`、`state.dragElement`、`state.activeControlPoint`、`state.geometryDirty` 相对应。

### 3. 添加专用的几何更新函数

- 新增函数：`applyGeometryChange(updater, statusMessage?)`
    - 用于画布拖拽和控制点编辑时更新数据，但**不立即写入历史栈**。
    - 内部调用 `setData` 更新 `SketcherData`，同时：
        - 设置 `geometryDirtyRef.current = true`。
        - 使用 `buildJsonFromData` 更新 `jsonOutput`。
        - 可选更新状态文字。
- 原有 `applyDataChange` 保持为“数据 + 历史”更新函数，用于加载、删除、属性面板应用等一次性操作。

### 4. 鼠标事件处理：平移、拖拽与选中

#### 4.1 `handleCanvasMouseDown`

- 新增并接管之前的点击逻辑（取代 `handleCanvasClick`，后者已移除）。
- 行为顺序：
    1. 计算 `canvasPoint`（canvas 内坐标）。
    2. 处理新增图元（工具模式）：
        - 当 `activeTool` 非空且左键 (`button === 0`)：
            - 若尚无文档，则创建新文档并添加图元。
            - 否则向已有文档追加图元。
            - 使用 `applyDataChange` 记录历史。
            - 更新选中元素、状态栏，并将侧边 Tab 切换到 `"props"`。
    3. 处理平移：
        - 若中键 (`button === 1`) 或按下 `Alt` 键：
            - 设置 `isPanningRef.current = true`，记录 `panStartRef`。
            - 状态栏提示“拖动视图”。
    4. 处理控制点拖拽：
        - 如果当前有选中元素，则检查是否命中其控制点（`hitControlPoint`）。
        - 若命中：设置 `activeControlPointRef` 和 `isDraggingRef`，状态栏提示拖动哪个控制点。
    5. 处理元素选中与拖拽：
        - 使用 `findPrimitiveAtPoint` 查找点击位置的元素。
        - 若找到：
            - 更新 `selectedPrimitiveId`，侧边 Tab 切换到 `"props"`。
            - 计算 CAD 坐标和 `dragOffsetRef`，设置 `dragElementIdRef` 和 `isDraggingRef`，便于后续拖拽。
            - 状态栏提示“选中元素 … 拖拽可移动，拖拽控制点可编辑”。
        - 若未找到：
            - 清除选中与高亮，侧边 Tab 切换到 `"data"`，状态栏提示“未选中任何元素”。

#### 4.2 `handleCanvasMouseMove`

- 在原有“更新坐标/悬停”的基础上增加：
    1. 平移逻辑：
        - 若 `isPanningRef.current` 为真，则根据当前 `canvasPoint` 与 `panStartRef` 的差值 (`dx`, `dy`) 更新视图偏移：
            - `offsetX += dx`, `offsetY += dy`。
        - 更新 `panStartRef` 为当前点。
    2. 拖拽逻辑：
        - 若 `isDraggingRef.current` 为真：
            - 若存在 `activeControlPointRef`：
                - 使用 `applyGeometryChange` 与 `editPrimitiveViaControlPoint` 更新对应图元参数。
                - 状态栏提示拖动控制点。
            - 否则若存在 `dragElementIdRef` 与 `dragOffsetRef`：
                - 使用 `applyGeometryChange` 与 `dragPrimitiveTo` 平移整个图元。
                - 状态栏提示“拖拽元素”。
            - 处理完后直接 `return`，防止 hover 逻辑覆盖。
    3. 悬停逻辑：
        - 若未处于平移或拖拽状态，则与原来一样：
            - 更新 `cursorCadPoint`。
            - 使用 `findPrimitiveAtPoint` 更新 `hoverPrimitiveId`。

#### 4.3 `handleCanvasMouseUp` 与 `handleCanvasLeave`

- `handleCanvasMouseUp`：
    - 若 `geometryDirtyRef.current` 为真：
        - 从当前 `data` 拷贝快照，压入历史 `undoStack`，清空 `redoStack`。
        - 重置 `geometryDirtyRef`。
    - 重置平移/拖拽相关 ref：`isPanningRef`、`isDraggingRef`、`panStartRef`、`activeControlPointRef`、`dragElementIdRef`、`dragOffsetRef`。
- `handleCanvasLeave`：
    - 行为类似 `handleCanvasMouseUp`，并额外清空：
        - `hoverPrimitiveId`、`cursorCadPoint`。
- `<canvas>` 绑定事件更新：
    - 改为使用：
        - `onMouseDown={handleCanvasMouseDown}`
        - `onMouseMove={handleCanvasMouseMove}`
        - `onMouseUp={handleCanvasMouseUp}`
        - `onMouseLeave={handleCanvasLeave}`
        - `onWheel={handleWheel}`

### 5. 侧边 Tab 联动与快捷键

- 新增 `activeSideTabKey` 状态：
    - `const [activeSideTabKey, setActiveSideTabKey] = useState("json");`
    - `<Tabs>` 改为受控：
        - `activeKey={activeSideTabKey}`
        - `onChange={setActiveSideTabKey}`
- 在关键操作中更新 Tab：
    - 加载 JSON 后：`setActiveSideTabKey("data")`。
    - 选中元素（画布或表格）：`setActiveSideTabKey("props")`。
    - 清除选中：`setActiveSideTabKey("data")`。
    - 新增元素后：同样切到 `"props"`。

- 新增键盘快捷键：
    - 使用 `useEffect` 在组件挂载时监听 `window` 的 `keydown` 事件：
        - 忽略输入框、文本域或可编辑元素上的按键。
        - 当 `Ctrl/Cmd + Z` 时调用 `handleUndo()`。
        - 当 `Ctrl/Cmd + Y` 时调用 `handleRedo()`。
    - 卸载时移除监听。

### 6. 当前迁移效果与旧版差异

新 React 版 Sketcher 现在在交互上已经覆盖了旧版的主要能力：

- JSON 加载/导出，与原结构兼容。
- 画布绘制（网格、坐标轴、几何图元）与缩放（滚轮 + 自适应）。
- 悬停高亮与坐标显示。
- 通过画布和表格选中元素；侧边属性面板联动。
- 使用控制点对圆、线、弧、点进行直接编辑。
- 通过拖拽移动元素整体位置。
- 约束表和“跳过项”表联动高亮。
- 撤销/重做按钮 + Ctrl+Z / Ctrl+Y 快捷键。

仍与旧版存在的细微差别主要包括：

- 旧版的“工具拖拽预览”与“拖拽放置”逻辑目前简化为“点击工具按钮 + 在画布点击放置”。
- 高 DPI 画布（devicePixelRatio 调整）尚未实现，当前版本根据容器尺寸设置 canvas 宽高即可。
- 旧版的一些光标样式提示（cursor 切换）在新版本中采用较为简化的处理。

这些差异不影响主要功能，但在后续如有需要，可以继续微调。

## 下一步建议（迈向移除旧版）

- 在浏览器中对比旧版与 React 版 Sketcher 的行为，确认：
    - JSON 解析与导出是否一致。
    - 缩放与适配逻辑是否一致。
    - 控制点编辑与拖拽是否满足使用需求。
- 若体验对齐且没有关键能力缺失：
    - 可在仓库中将旧版 `index.html` 和相关 `js/*.js` 移动到 `legacy/` 目录，仅保留为参考。
    - 或在确认无需要后直接删除旧版文件，并在文档中标记新 `/sketcher` 为唯一入口。

本步完成后，新架构下的 React 版 Sketcher 在功能与交互上已经“基本可独立”，后续可以正式计划移除旧版实现。 

