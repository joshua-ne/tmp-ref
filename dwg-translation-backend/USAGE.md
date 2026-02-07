# DWG 翻译服务使用说明

本文面向上游调用方，介绍如何部署与调用基于 FastAPI 的 DWG 翻译接口。

## 环境与依赖

- 需要安装 ODA File Converter（仓库包含 `ODAFileConverter_QT6_lnxX64_8.3dll_26.9.deb`，请按系统方式安装并确保可被 `ezdxf` 的 `odafc` 调用）。
- Python 3.10+，项目使用 `uv` 管理依赖和虚拟环境。

安装依赖：

```bash
uv sync
```

> 如果本地已激活其他虚拟环境，请先退出，或使用 `uv --active sync` 指定当前环境。

## 启动服务

```bash
uv run uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

启动后可访问：
- `GET /health` 探活
- `GET /` 简要说明
- `POST /translate` 上传 DWG 并返回已翻译的 DWG

## 翻译规则速览

- 单行字符串：仅当包含中文字符（基础 CJK 区间）时才调用翻译函数；纯英文/符号跳过。
- 多行字符串：按行切分，每行独立检测中文，含中文的行才送翻译，换行符保持原样。
- 当前翻译实现使用 `mock_translation.py` 里的 `mock_zh_to_vi` 进行“伪翻译”，后续可替换为真实 LLM 接口。
- 遍历所有 layout 与 block 定义，避免漏翻译嵌套或块内文字。
- 翻译前会先对 DXF 文本做清洗：移除常见 MTEXT 控制、解析 `\U+00XX`/`\M+` 旧式编码，转成纯 Unicode 后再翻译，减少乱码与错判。

## API 调用示例

使用 `curl` 上传 DWG：

```bash
curl -X POST "http://localhost:8000/translate" \
  -F "file=@L2YTH003-SD-R.dwg" \
  -o L2YTH003-SD-R_translated.dwg
```

响应头会给出基本统计信息：
- `X-Processed-Entities`：检测到的文本类实体数
- `X-Translated-Entities`：实际翻译的实体数
- `X-Skipped-Entities`：跳过的实体数（无中文）
- `X-DWG-Version`：导出的 DWG 版本（默认 `R2018`）

出错时返回 500，并包含错误信息。

## 本地演示

无需启动服务，可直接运行示例脚本：

```bash
uv run python test.py
```

脚本会：
1. 演示对一段含中文字符串的翻译；
2. 尝试将根目录下的 `L2YTH003-SD-R.dwg` 翻译并生成 `_translated` 结尾的 DWG。

## 关键文件

- `main.py`：FastAPI 应用及 `/translate` 端点。
- `dwg_translator.py`：DWG 文档读取、文本实体遍历与导出。
- `translator.py`：字符串级翻译与中文检测逻辑。
- `mock_translation.py`：占位翻译实现，可替换为上游 LLM 调用。
