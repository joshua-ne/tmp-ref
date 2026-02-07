# DWG/DXF 简单编辑功能后端开发 Checklist

- 文档日期：2025-11-27
- 适用项目组：DWG 服务后端
- 相关方案文档：
  - `dev_records/2025-11-27/dwg-editing-dev-plan.md`
  - `dev_records/2025-11-27/dwg-editing-openapi.yaml`

---

## 1. 基础与架构准备

- [ ] 熟读整体方案与接口文档：
  - [ ] `dwg-editing-dev-plan.md`
  - [ ] `dwg-editing-openapi.yaml`
- [ ] 选定 CAD 库并评估：
  - [ ] 支持的 DWG/DXF 版本范围
  - [ ] 读写能力（解析/导出）
  - [ ] 授权与商用许可
- [ ] 确定文档会话存储方式：
  - [ ] 全内存（适合集群规模较小、文件数量有限）
  - [ ] 外部缓存（如 Redis）+ 按需加载
- [ ] 约定 `docId` 生成规则（如 UUID/有前缀的短 ID）
- [ ] 设计会话超时与回收策略（如 30 分钟无操作自动释放）

---

## 2. 数据模型与会话管理

- [ ] 定义会话对象结构（示例）：
  - [ ] `docId: string`
  - [ ] `filePath: string`
  - [ ] `cadModel: any`（CAD 库的内部模型对象）
  - [ ] `entityIndex: Map<entityId, CadEntityRef>`
  - [ ] `version: number`
  - [ ] `lastAccessTime: Date`
- [ ] 建立 `entityId -> CAD 实体` 映射方式：
  - [ ] 优先使用 DXF handle + layout 组合确保稳定性
  - [ ] 对新建实体也能生成稳定的 `entityId`
- [ ] 实现会话管理功能：
  - [ ] 创建会话
  - [ ] 通过 `docId` 获取会话
  - [ ] 更新 `lastAccessTime`
  - [ ] 超时/手动销毁会话并清理资源

---

## 3. 接口实现：/api/dwg/open

- [ ] 处理 multipart/form-data 上传：
  - [ ] 校验文件大小、后缀名、基本合法性
  - [ ] 将文件保存到安全路径（注意权限与路径注入）
- [ ] 使用 CAD 库解析 DWG/DXF：
  - [ ] 捕获解析异常并返回 `ErrorResponse`
  - [ ] 从 CAD 模型中提取可视实体列表
- [ ] 构建 `UiModel`：
  - [ ] 遍历 CAD 实体，为每个需要渲染的实体生成 `entityId`
  - [ ] 填充 `UiEntity`（type/layer/visible/uiGeom/uiText）
  - [ ] 对于暂不支持编辑的类型也可进入 `UiModel`，但前端标记为只读
- [ ] 创建会话：
  - [ ] 存储 `cadModel + entityIndex + version=1`
  - [ ] 返回 `OpenDocumentResponse`

---

## 4. 接口实现：/api/dwg/apply-operations

- [ ] 校验请求参数：
  - [ ] 检查 `docId` 是否存在
  - [ ] 检查 `baseVersion` 是否为有效数字
  - [ ] 校验 `operations` 数组非空且结构完整
- [ ] 获取会话：
  - [ ] 不存在则返回 `DOC_NOT_FOUND`
  - [ ] 可选：比对 `baseVersion` 与当前 `version`，不一致时返回 409
- [ ] 遍历并应用每个 operation：
  - [ ] 根据 `entityId` 从 `entityIndex` 中获取 CAD 实体引用
  - [ ] 按 `type` 进行分发：
    - [ ] `MOVE_ENTITY`：
      - [ ] 从 payload 中读取 `dx/dy`
      - [ ] 将 `dx/dy` 作为 CAD 坐标平移量调用 CAD 库
    - [ ] `EDIT_TEXT`：
      - [ ] 从 payload 中读取 `newText/keepStyle`
      - [ ] 更新 TEXT 实体的文字内容，尽量保留原样式
  - [ ] 对失败的操作记录 `OperationError`（包含 `opId/errorCode/message`）
- [ ] 在全部有效操作应用后：
  - [ ] 将会话 `version++`
  - [ ] 根据改变的实体生成 `updatedEntities`（`UiEntityPatch`）
  - [ ] 返回 `ApplyOperationsResponse`

---

## 5. 接口实现：/api/dwg/export

- [ ] 校验 `docId/targetFormat` 参数：
  - [ ] 仅支持 `dwg`/`dxf` 两种格式
  - [ ] 会话不存在时返回 `DOC_NOT_FOUND`
- [ ] 获取 CAD 模型并调用导出：
  - [ ] 处理 CAD 库导出过程中的异常
  - [ ] 导出到临时文件或内存缓冲区
- [ ] 以 `application/octet-stream` 返回文件内容：
  - [ ] 设置合适的文件名（可基于原始文件名 + 时间戳）
  - [ ] 导出失败时返回 `EXPORT_FAILED` 错误响应

---

## 6. 错误处理与日志

- [ ] 统一使用 `ErrorResponse` 返回错误：
  - [ ] `success=false`
  - [ ] `errorCode`（如 `DOC_NOT_FOUND`、`INVALID_REQUEST`、`UNSUPPORTED_OPERATION`、`EXPORT_FAILED`）
  - [ ] `message` 提供简要中文说明
- [ ] 对 CAD 库相关异常进行捕获和分类（解析/编辑/导出）
- [ ] 对关键操作记录日志：
  - [ ] 上传（文件名、大小、用户信息）
  - [ ] 每次 `apply-operations`（docId、操作数量、耗时）
  - [ ] 导出（格式、耗时、是否成功）

---

## 7. 性能与运维

- [ ] 压测解析与导出性能：
  - [ ] 不同大小/复杂度 DWG/DXF 的平均耗时
  - [ ] 评估需要的资源（CPU/内存）
- [ ] 设定会话数量和文件大小上限：
  - [ ] 超限时提前返回友好错误提示
- [ ] 定期清理：
  - [ ] 过期会话及相关 CAD 模型
  - [ ] 上传的临时文件与导出的临时文件
- [ ] 基础监控：
  - [ ] 接口 QPS
  - [ ] 错误率
  - [ ] 平均解析/导出耗时

---

## 8. 联调与验收（后端视角）

- [ ] 使用 `dwg-editing-openapi.yaml` 在 Swagger/Postman 中自测三大接口
- [ ] 准备一批测试 DWG/DXF 文件（含线、圆、多段线、文字等）
- [ ] 验证流程：
  - [ ] 上传 → 预览（检查实体数量/类型是否合理）
  - [ ] 应用移动/文字编辑操作 → 导出 → 在 CAD 客户端打开验证
- [ ] 与前端联调：
  - [ ] 确认 `entityId` 在多次打开同一文件时的稳定性
  - [ ] 检查移动/文字修改后的显示是否与前端预期一致
- [ ] 记录已知不支持或存在兼容性问题的实体类型/属性，形成单独文档共享给前端与产品。

