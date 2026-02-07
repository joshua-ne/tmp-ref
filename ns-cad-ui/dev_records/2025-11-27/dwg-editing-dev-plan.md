# DWG/DXF 简单编辑功能前后端协同方案开发计划

- 文档日期：2025-11-27
- 相关页面：`/dwg-converter`
- 方案路线：前后端结合，后端保留原始 DWG/DXF 文档，前端以 JSON 作为 UI 模型，通过“操作列表（operations）”驱动后端对原始文档进行更新

---

## 1. 背景与目标

当前 `/dwg-converter` 页面已经支持 DWG/DXF 文件的上传与预览（通过后端转换为前端可渲染的 JSON 结构）。在此基础上，需要新增“简单编辑能力”，主要包括：

- 移动图形（线、折线、圆、文字等基础图元）；
- 编辑文字内容（修改已有文字实体的文本）。

关键诉求：

- 尽量避免 DWG/DXF 几何和属性信息的丢失；
- 尽量减少对现有预览逻辑的破坏；
- 方案可平滑扩展至后续更复杂操作（旋转、缩放、删除、新增图元等）。

综合讨论后，本次采用**前后端结合**的方案：

- 后端负责维护原始 DWG/DXF 文档（作为“唯一真源”），并基于 CAD 库执行几何与属性的真实修改；
- 前端只持有用于渲染和交互的 UI JSON 模型，不直接对 DWG/DXF 做几何运算或结构修改；
- 前端通过“操作列表”向后端提交编辑意图，由后端在原始文档上应用这些操作，再导出新的 DWG/DXF 或更新预览数据。

---

## 2. 需求范围与非目标

### 2.1 本期范围（Must）

- 支持单用户在浏览器中对已上传 DWG/DXF 进行：
  - 选中图元；
  - 拖动移动图元（平移操作）；
  - 修改文字内容。
- 编辑结果可：
  - 在前端实时预览；
  - 提交给后端应用到原始 DWG/DXF 文档；
  - 通过接口导出更新后的 DWG/DXF 文件。
- 保持对原始 DWG/DXF 的**尽量无损**：
  - 未编辑的实体结构与属性不应被破坏；
  - 仅修改必要字段（位置、文字内容等）。

### 2.2 非本期目标（后续可扩展）

- 多人协同实时编辑（WebSocket 广播、OT/CRDT 等）。
- 复杂几何操作：
  - 布尔运算（并、交、差）；
  - 高级约束求解；
  - 高级标注智能更新等。
- 完整无损覆盖所有 DWG/DXF 实体类型：
  - 本期主要针对基础图元（LINE、LWPOLYLINE、CIRCLE、ARC、TEXT 等），高级实体（DIMENSION、HATCH、BLOCK 复杂嵌套、XDATA 等）以“只读+透传”为主。

---

## 3. 总体架构设计

### 3.1 架构概览

- **后端**
  - 接收并存储上传的 DWG/DXF 原始文件；
  - 使用 CAD 库解析为内部 CAD 模型；
  - 为每个打开的文档维护会话（`docId`）和版本号（`version`）；
  - 提供：
    - 初始 UI JSON 生成接口；
    - 操作列表应用接口（将前端的编辑操作应用到原始模型）；
    - 导出接口（输出 DWG/DXF）。

- **前端**
  - 通过 `/dwg-converter` 上传 DWG/DXF 并获取对应的 `docId` 和 UI JSON；
  - 使用 UI JSON 渲染 CAD 预览并支持交互（选中、拖动、编辑文本）；
  - 将用户操作转换为结构化的“操作列表（operations）”；
  - 在合适的时机（如点击“保存”）将操作列表提交给后端；
  - 根据后端返回的最新版本与实体更新，刷新本地 UI。

### 3.2 会话与版本管理

- **文档会话（Document Session）**
  - 每次成功上传并解析 DWG/DXF，后端生成一个唯一 `docId`；
  - 后端在内存或缓存中维护 `docId -> 会话对象` 映射；
  - 会话对象包含：
    - 原始文件路径；
    - 已加载的 CAD 模型对象；
    - 当前版本号 `version`；
    - 最近访问时间（用于超时回收）。

- **版本号（Version）**
  - 后端在每次成功应用操作列表后，将 `version` 递增；
  - 前端在提交操作列表时携带 `baseVersion`；
  - 简单场景下，支持**单用户单会话**，版本冲突情况基本不会出现，但仍保留字段以便未来扩展。

---

## 4. 数据模型设计

### 4.1 前端 UI JSON 模型

UI JSON 仅用于前端渲染和交互，是后端 CAD 模型的一层“视图”。约定：

- 每个可交互实体都有一个稳定的 `entityId`，由后端生成；
- 前端不擅自创建或修改 `entityId`；
- 对于暂时不关心的属性，前端可不展示，但后端会在内部模型中透传。

示例结构（简化）：

```json
{
    "docId": "abc123",
    "version": 5,
    "entities": [
        {
            "entityId": "E12345",
            "type": "TEXT",
            "layer": "0",
            "visible": true,
            "uiGeom": {
                "x": 100.0,
                "y": 200.0,
                "rotation": 0
            },
            "uiText": {
                "content": "Hello",
                "fontSize": 12
            }
        }
    ]
}
```

字段说明：

- `docId`：当前 UI 模型绑定的文档会话 ID；
- `version`：当前 UI 模型基于的后端版本号；
- `entities`：
  - `entityId`：后端分配，通常可映射到 DXF handle + layout 等；
  - `type`：实体类型（如 `LINE`、`LWPOLYLINE`、`CIRCLE`、`ARC`、`TEXT` 等）；
  - `layer` / `visible`：用于前端层管理和显示控制；
  - `uiGeom` / `uiText`：为前端渲染准备的简化几何与文本信息。

### 4.2 操作列表（Operations）模型

操作列表定义“前端希望在原始 DWG/DXF 上执行的编辑意图”，由后端负责解释并转换为 CAD 库调用。

通用结构：

```json
{
    "docId": "abc123",
    "baseVersion": 5,
    "operations": [
        {
            "opId": "op-001",
            "type": "MOVE_ENTITY",
            "entityId": "E12345",
            "payload": {
                "dx": 10.0,
                "dy": -5.0
            }
        },
        {
            "opId": "op-002",
            "type": "EDIT_TEXT",
            "entityId": "E67890",
            "payload": {
                "newText": "门洞 1#",
                "keepStyle": true
            }
        }
    ]
}
```

字段说明：

- `docId`：操作目标文档；
- `baseVersion`：前端认为当前编辑基于的版本；
- `operations`：操作数组。

单个操作：

- `opId`：操作唯一 ID，用于幂等处理（避免重复提交）；
- `type`：操作类型，本期计划支持：
  - `MOVE_ENTITY`：平移实体；
  - `EDIT_TEXT`：修改文字内容；
  - （预留）`DELETE_ENTITY`、`ADD_ENTITY` 等；
- `entityId`：目标实体；
- `payload`：操作参数。

---

## 5. 后端接口设计（草案）

> 实际接入时可基于此草案在 OpenAPI/Swagger 中补充更精确的定义。

### 5.1 打开/上传文档接口

**接口名称**：上传并打开 DWG/DXF  
**方法**：`POST /api/dwg/open`  
**说明**：接收 DWG/DXF 文件，创建文档会话并返回初始 UI JSON。

请求（multipart/form-data，示例）：

- `file`: DWG/DXF 文件；
- （可选）`fileName`：文件名；
- （可选）`options`：解析选项。

响应（JSON 示例）：

```json
{
    "docId": "abc123",
    "version": 1,
    "uiModel": {
        "docId": "abc123",
        "version": 1,
        "entities": [
            {
                "entityId": "E12345",
                "type": "TEXT",
                "layer": "0",
                "visible": true,
                "uiGeom": { "x": 100, "y": 200, "rotation": 0 },
                "uiText": { "content": "Hello", "fontSize": 12 }
            }
        ]
    }
}
```

### 5.2 应用操作列表接口

**接口名称**：应用编辑操作  
**方法**：`POST /api/dwg/apply-operations`  
**说明**：将前端提交的操作列表应用到后端 CAD 模型中，并返回最新版本及受影响实体。

请求：

```json
{
    "docId": "abc123",
    "baseVersion": 1,
    "operations": [
        {
            "opId": "op-001",
            "type": "MOVE_ENTITY",
            "entityId": "E12345",
            "payload": {
                "dx": 10.0,
                "dy": -5.0
            }
        }
    ]
}
```

响应示例：

```json
{
    "success": true,
    "docId": "abc123",
    "newVersion": 2,
    "updatedEntities": [
        {
            "entityId": "E12345",
            "uiGeom": { "x": 110.0, "y": 195.0, "rotation": 0 }
        }
    ],
    "errors": []
}
```

错误场景（示例）：

- 文档不存在（`docId` 无效）；
- 版本不匹配（`baseVersion` 与服务器当前版本差异较大）；
- 操作中包含未知 `entityId` 或不支持的 `type`。

错误响应可统一为：

```json
{
    "success": false,
    "errorCode": "DOC_NOT_FOUND",
    "message": "文档会话不存在或已过期"
}
```

### 5.3 导出接口

**接口名称**：导出 DWG/DXF  
**方法**：`POST /api/dwg/export`  
**说明**：基于当前 CAD 模型导出 DWG/DXF 文件。

请求：

```json
{
    "docId": "abc123",
    "targetFormat": "dxf"
}
```

返回形式：

- 方案一：直接作为文件下载响应（`Content-Type: application/octet-stream`）；
- 方案二：返回一个临时下载 URL。

---

## 6. 前端交互与集成设计

### 6.1 加载与初始化

1. 用户在 `/dwg-converter` 页面上传 DWG/DXF 文件；
2. 前端调用 `POST /api/dwg/open`；
3. 成功后：
   - 保存 `docId`、`version`；
   - 用返回的 `uiModel` 初始化画布渲染；
   - 在前端内存中建立 `entities` 列表（含 `entityId`）。

### 6.2 编辑操作（移动与文字编辑）

#### 6.2.1 移动图元（MOVE_ENTITY）

- 交互：
  - 用户在画布中选中某个实体；
  - 鼠标拖动或键盘方向键调整位置；
  - 前端根据拖动距离计算 `dx`/`dy`。

- 前端处理：
  - 实时在 UI JSON 中更新目标实体的 `uiGeom.x` / `uiGeom.y`，保证用户立即看到效果；
  - 记录一个新的 `MOVE_ENTITY` 操作对象，追加到本地待提交的 `operations` 队列。

#### 6.2.2 编辑文字内容（EDIT_TEXT）

- 交互：
  - 双击文字或通过属性面板编辑；
  - 用户输入新的文本内容。

- 前端处理：
  - 更新 UI JSON 中对应实体的 `uiText.content`；
  - 记录一个 `EDIT_TEXT` 操作（携带 `newText`）到 `operations` 队列。

### 6.3 保存与刷新

- 用户点击“保存”按钮时：
  - 前端构造请求：
    - `docId`：当前文档；
    - `baseVersion`：当前本地记录的版本；
    - `operations`：队列中尚未提交的操作；
  - 调用 `POST /api/dwg/apply-operations`；
  - 成功后：
    - 更新本地 `version = newVersion`；
    - 根据 `updatedEntities` 更新本地 UI JSON（可以只更新差异部分）；
    - 清空本地操作队列。

### 6.4 导出

- 用户点击“导出 DWG/DXF”：
  - 前端调用 `POST /api/dwg/export`；
  - 获取文件下载流或 URL；
  - 触发浏览器下载。

---

## 7. 实施计划与里程碑

### 7.1 开发阶段划分

1. **阶段一：后端会话与基础接口打通**
   - 完成 `POST /api/dwg/open`：
     - 支持上传 DWG/DXF，解析为内部 CAD 模型；
     - 为每个文档生成 `docId`，建立会话；
     - 返回 basic UI JSON（包含 `entityId` 和基础几何）。
   - 预留版本字段 `version`，实现简单自增逻辑。

2. **阶段二：前端 UI JSON 改造与交互实现**
   - 将现有 `/dwg-converter` 预览逻辑调整为使用 `docId + uiModel`；
   - 为图元增加 `entityId` 绑定；
   - 实现选中、拖动、文字编辑等前端交互；
   - 在前端实现操作队列和本地 UI JSON 更新。

3. **阶段三：后端操作列表应用逻辑**
   - 实现 `POST /api/dwg/apply-operations`：
     - 支持解析 `MOVE_ENTITY`、`EDIT_TEXT`；
     - 基于 CAD 库在原始模型上应用平移和文字修改；
     - 更新版本号并返回 `updatedEntities`。

4. **阶段四：导出功能与端到端联调**
   - 实现 `POST /api/dwg/export` 接口；
   - 前端集成导出功能；
   - 完成端到端流程验证：上传 → 预览 → 编辑 → 保存 → 导出 → 在 CAD 客户端打开验证。

5. **阶段五：健壮性与体验优化**
   - 增加错误处理与提示（文档过期、会话失效、操作失败等）；
   - 考虑会话超时与清理策略；
   - 根据实际使用情况优化 UI（选中高亮、撤销/重做等）。

### 7.2 验收要点

- 功能验收：
  - 上传不同来源的 DWG/DXF 文件，均可正常预览；
  - 对典型图元（线、圆、文字）执行移动和文字修改后：
    - 前端预览正确；
    - 导出的 DWG/DXF 用专业 CAD 打开后，图元位置和文字内容与预期一致。
- 稳定性验收：
  - 重复编辑和保存多次，导出的文件仍然能被主流 CAD 稳定打开；
  - 大文件在合理时间内完成解析和导出。

---

## 8. 风险与应对

### 8.1 DWG/DXF 解析与写入能力

- 风险：
  - 所依赖的 CAD 库对 DWG/DXF 支持不充分或存在兼容性问题；
  - 写回 DWG/DXF 时可能丢失某些高级实体或扩展数据。
- 对策：
  - 尽量采用成熟、稳定的 CAD 库；
  - 对于暂不支持的实体类型，保持“只读+透传”，不对其做结构性修改；
  - 通过“测试 DWG 集”进行回归验证。

### 8.2 会话管理与内存占用

- 风险：
  - 大量文档会话长时间驻留内存，导致资源压力；
  - 会话被意外清理后，前端仍在尝试操作。
- 对策：
  - 为会话设置空闲超时时间与上限，后台定期回收；
  - 在接口层做好错误提示（如 `DOC_NOT_FOUND`），引导用户重新上传文档。

### 8.3 前后端状态不一致

- 风险：
  - 前端长时间未刷新版本，操作仍基于旧版本；
  - 未来若支持多人协同，版本冲突将更加复杂。
- 对策（当前单人场景）：
  - 保留 `baseVersion` 字段，当前版本不匹配时可简单拒绝并提示用户刷新；
  - 为未来扩展多人协同时预留接口字段和基础设计。

---

## 9. 后续扩展方向（展望）

在本方案基础上，未来可逐步扩展：

- 新增操作类型：
  - 删除实体（`DELETE_ENTITY`）；
  - 新增简单图元（线段、矩形、圆）；
  - 复制、旋转、缩放等。
- 多人协同编辑：
  - 基于 WebSocket 建立实时更新通道；
  - 引入操作变换/冲突解决机制（简单乐观锁 → OT/CRDT）。
- 更丰富的属性编辑：
  - 层管理（修改图元层级）；
  - 线型、颜色、线宽、文字样式等。

本开发计划文档将作为 `/dwg-converter` 简单编辑功能前后端协同方案的基础设计依据，后续如有变更，将在 `dev_records` 目录中追加记录。

