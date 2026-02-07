# DWG/DXF 简单编辑功能前端开发 Checklist

- 文档日期：2025-11-27
- 适用项目组：`/dwg-converter` 前端
- 相关方案文档：
  - `dev_records/2025-11-27/dwg-editing-dev-plan.md`
  - `dev_records/2025-11-27/dwg-editing-openapi.yaml`

---

## 1. 基础准备

- [ ] 熟读整体方案与接口文档：
  - [ ] `dwg-editing-dev-plan.md`
  - [ ] `dwg-editing-openapi.yaml`
- [ ] 明确当前 `/dwg-converter` 使用的预览 JSON 结构，与新 `UiModel/UiEntity` 的差异点
- [ ] 确认接口基础路径与鉴权方式（如统一前缀 `/api`、是否需要附带 token/header）

---

## 2. UI JSON 与状态管理

- [ ] 在前端全局状态/store 中引入：
  - [ ] `docId`
  - [ ] `version`
  - [ ] `entities`（基于 `UiEntity`）
- [ ] 渲染实体时使用 `entityId` 作为唯一 key
- [ ] 画布渲染的数据结构与 `UiEntity` 字段对齐：
  - [ ] `type`
  - [ ] `layer`
  - [ ] `visible`
  - [ ] `uiGeom`（x/y/rotation）
  - [ ] `uiText`（content/fontSize）
- [ ] 建立本地 `operations` 队列结构：
  - [ ] 支持新增操作（push）
  - [ ] 支持在保存成功后清空
  - [ ] 保留 `opId` 以便调试与幂等

---

## 3. 接口接入

- [ ] 接入 `/api/dwg/open`：
  - [ ] 支持通过 form-data 上传 DWG/DXF 文件
  - [ ] 成功后保存 `docId`、`version`
  - [ ] 使用 `uiModel.entities` 初始化画布渲染
- [ ] 接入 `/api/dwg/apply-operations`：
  - [ ] 构造请求体 `{ docId, baseVersion, operations }`
  - [ ] 发送前检查 `operations` 队列是否为空（为空则可直接提示“无需保存”）
  - [ ] 成功后：
    - [ ] 更新本地 `version = newVersion`
    - [ ] 根据 `updatedEntities` 对本地实体做局部刷新
    - [ ] 清空本地 `operations` 队列
- [ ] 接入 `/api/dwg/export`：
  - [ ] 构造 `{ docId, targetFormat }` 请求
  - [ ] 处理文件流/Blob 并触发浏览器下载（可支持 DWG/DXF 两种格式）

---

## 4. 交互实现（本期：移动 + 文本编辑）

- [ ] 实体选中：
  - [ ] 支持点击选中、再次点击取消选中
  - [ ] 选中状态有明显高亮（颜色/描边）反馈
- [ ] 图元拖动（MOVE_ENTITY）：
  - [ ] 绑定画布鼠标事件（按下/移动/抬起）
  - [ ] 正确从屏幕坐标转换为 CAD 坐标（考虑缩放、平移）
  - [ ] 在拖动过程中实时更新 UI JSON 中 `uiGeom.x`/`uiGeom.y`
  - [ ] 拖动结束时生成 `MOVE_ENTITY` operation：
    - [ ] 包含 `opId/entityId/dx/dy`
    - [ ] `dx/dy` 基于 CAD 坐标（而非屏幕像素）
- [ ] 文本编辑（EDIT_TEXT）：
  - [ ] 支持双击 TEXT 实体或通过属性面板进入编辑态
  - [ ] 输入新文本后更新 `uiText.content`
  - [ ] 生成 `EDIT_TEXT` operation：
    - [ ] 包含 `opId/entityId/newText`
    - [ ] 根据产品约定设置 `keepStyle`（默认 true）
- [ ] “保存”按钮行为：
  - [ ] 点击后收集当前 `operations` 队列并调用 `/apply-operations`
  - [ ] 请求过程中显示加载/禁用按钮状态
  - [ ] 成功后给出“保存成功”提示

---

## 5. 错误处理与边界场景

- [ ] `/api/dwg/open` 失败处理：
  - [ ] 文件格式不支持/解析失败时给出明确提示
  - [ ] 允许用户重新选择文件并重试
- [ ] `/api/dwg/apply-operations` 错误处理：
  - [ ] `404 DOC_NOT_FOUND`：提示“文档会话已过期，请重新上传”
  - [ ] `409` 版本冲突：提示刷新页面或重新打开文档
  - [ ] 400/500 其他错误：展示错误信息或统一错误提示
  - [ ] 如响应中带有 `errors`（部分操作失败），在日志或调试面板中显示详细信息
- [ ] 网络异常/超时：
  - [ ] “保存”失败时允许用户重试
  - [ ] 如存在重复提交风险，确保 `opId` 能支持幂等（后端重复操作不会破坏数据）

---

## 6. 测试与验收（前端视角）

- [ ] 使用多种大小、不同来源的 DWG/DXF 文件验证上传与预览
- [ ] 对典型图元（LINE/ARC/CIRCLE/TEXT）执行移动操作，确认前端显示路径正确
- [ ] 对 TEXT 实体执行文本修改，确认前端内容更新正确
- [ ] 多次保存后刷新页面，并通过再次打开或导出验证结果保持一致
- [ ] 在缩放、平移场景下拖动图元，确认 `dx/dy` 仍然正确（不受视图变换影响）
- [ ] 对错误场景（错误 docId/baseVersion）进行手工测试，确保提示信息清晰可见

