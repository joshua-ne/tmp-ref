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

