# DWG 翻译服务

一个基于 FastAPI 的 DWG 翻译接口：上传 DWG，输出翻译后的 DWG。核心逻辑使用 `ezdxf` 的 `odafc` 读取/导出，管线分为 DWG→DXF 文档、DXF 文本编码清洗、文本翻译、写回、再导出 DWG。文本翻译目前由占位的 `mock_translation.py` 提供。

## 功能概览
- 管线步骤清晰可控：
  1) DWG → 内部 DXF 文档 (`dwg_to_doc`)
  2) DXF 文本编码清洗为纯 Unicode (`clean_dxf_text`)
  3) 文本翻译（仅含中文部分，英文/符号跳过）(`translate_dxf_text`)
  4) 文本结果写回 DXF 文档
  5) DXF 文档 → DWG 导出 (`doc_to_dwg`)
- 支持 `TEXT`、`MTEXT`、`ATTRIB`、`ATTDEF` 等文本实体，遍历所有 layout 与 block 定义，避免漏翻译嵌套文字。
- 翻译前先对 DXF 文本做清洗（`dxf_cleaner.clean_document`）：去除常见 MTEXT 控制码，解析 `\U+00XX`/`\M+` 旧式编码，转换为纯 Unicode 再翻译，避免乱码。
- 通过 `/translate` 上传 DWG，返回翻译后的 DWG，同时在响应头附带处理统计。
- `/health` 探活。

## 依赖与安装
- 需安装 ODA File Converter（仓库含 `ODAFileConverter_QT6_lnxX64_8.3dll_26.9.deb`，按系统方式安装，并确保 `odafc` 可被 `ezdxf` 调用）。
- Python 3.10+，使用 `uv` 管理虚拟环境。

安装步骤：
```bash
uv sync
```
> 若本地已有激活的虚拟环境，请先退出，或使用 `uv --active sync` 指定当前环境。

## 运行服务
```bash
uv run uvicorn main:app --reload --host 0.0.0.0 --port 8000
```
启动后：
- `GET /health`：返回 `{status: ok}`
- `GET /`：简单介绍
- `POST /translate`：上传 DWG，获取翻译后的 DWG

示例调用：
```bash
curl -X POST "http://localhost:8000/translate" \
  -F "file=@L2YTH003-SD-R.dwg" \
  -o L2YTH003-SD-R_translated.dwg
```

响应头统计：
- `X-Processed-Entities`：检测到的文本类实体数
- `X-Translated-Entities`：实际翻译的实体数
- `X-Skipped-Entities`：跳过的实体数
- `X-DWG-Version`：导出的 DWG 版本（默认 `R2018`）

## 翻译规则
- 单行文本：仅当包含中文字符（基础 CJK 区间）时调用翻译；否则跳过。
- 多行文本：按行检测，含中文的行才翻译，换行符保持不变。
- 当前翻译为占位的 `mock_zh_to_vi`，后续可替换为真实 LLM 翻译。

## 本地演示
无需启动服务，可运行示例脚本：
```bash
uv run python test.py
```
脚本展示字符串翻译，并尝试对根目录的 `L2YTH003-SD-R.dwg` 翻译生成 `_translated` 文件。

## 目录结构
- `main.py`：FastAPI 入口及路由（API 接口层）。
- `pipeline.py`：DWG→DXF→清洗→翻译→DWG 的总体管线封装。
- `dwg_translator.py`：DXF 文档内遍历文本实体、调用翻译并写回（步骤 3/5）。
- `dxf_cleaner.py`：DXF 文本编码清洗为纯 Unicode（步骤 3）。
- `translator.py`：字符串级翻译与中文检测（步骤 4，只处理干净文本）。
- `mock_translation.py`：占位翻译逻辑。
- `test.py`：本地演示脚本。
- `USAGE.md`：面向调用方的更详细使用说明。

## 待完善
- 将 `mock_translation.py` 替换为真实的 LLM/翻译接口，对接鉴权、超时与重试。
- 补充端到端与实体级单元测试。
- 根据需要增加认证/鉴权、请求限流、日志与追踪。
- 支持批量翻译/异步任务持久化，以及更多 DWG 版本或实体类型。
