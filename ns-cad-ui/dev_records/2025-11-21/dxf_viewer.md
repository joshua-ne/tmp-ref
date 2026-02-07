# 前端如何实现 DXF Viewer 文件预览方案（含 DWG 自动转换）

本说明文档用于指导前端项目组，如何在 Web 环境中实现 **DXF
文件在线预览**，并兼容用户上传 **DWG 文件自动转换为 DXF** 的场景。

------------------------------------------------------------------------

## \## 🎯 功能目标

1.  支持用户上传 `.dwg` 或 `.dxf` 文件。\
2.  若上传 `.dwg` 文件，前端需调用后端转换接口，将文件转换为 `.dxf`。\
3.  转换后的 DXF 文件可：
    -   直接让浏览器触发下载，或\
    -   交给前端 DXF Viewer（如 dxf-viewer）进行在线预览。\
4.  若用户上传 `.dxf` 文件，则无需调用转换接口，可直接预览。

------------------------------------------------------------------------

# \## 🧱 总体处理流程

    用户上传文件（dwg/dxf）
            │
            ├── 若为 .dxf → 前端直接预览
            │
            └── 若为 .dwg → 调用后台转换 API（DWG → DXF）
                               │
                               └── 获得 .dxf 文件 → 前端触发下载或在线预览

------------------------------------------------------------------------

# \## 🛠 1. DWG → DXF 转换接口调用说明

后端已提供统一转换接口：

### **接口地址**

    POST http://115.175.224.216:11236/convert/dxf

### **用途**

将 DWG 文件转换为 DXF 文件，供前端展示或下载使用。

------------------------------------------------------------------------

## \### 🔧 cURL 示例（后端真实可用）

``` bash
curl -X POST "http://115.175.224.216:11236/convert/dxf"   -F "file=@example.dwg"   -o example.dxf
```

------------------------------------------------------------------------

# \## 📦 前端如何调用（示例代码）

### \### 上传 DWG → 自动转换为 DXF

``` ts
async function uploadAndConvertDWG(file: File) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("http://115.175.224.216:11236/convert/dxf", {
    method: "POST",
    body: formData,
  });

  const blob = await response.blob(); // DXF 文件内容
  const dxfUrl = URL.createObjectURL(blob);

  // 1）触发浏览器下载
  const a = document.createElement("a");
  a.href = dxfUrl;
  a.download = file.name.replace(".dwg", ".dxf");
  a.click();

  // 2）或交给 DXF Viewer 展示
  // viewer.load(dxfUrl);
}
```

------------------------------------------------------------------------

# \## 🧩 2. 上传 .dxf 文件（无需转换）

如果用户的文件后缀名本身就是 `.dxf`：

-   **无需调用转换接口**
-   可直接将文件转换为 URL 并交给 DXF Viewer 组件展示：

``` ts
const url = URL.createObjectURL(file);
viewer.load(url);
```

------------------------------------------------------------------------

# \## 🎨 3. 推荐前端 DXF 预览方案：dxf-viewer

前端使用：

-   **dxf-viewer（基于 Three.js）**
-   支持 DXF 的主要实体渲染
-   支持平移、缩放、旋转
-   完全运行在浏览器端，适合 WebApp/PWA

### 基本示例：

``` ts
import { Viewer } from "dxf-viewer";

const viewer = new Viewer(document.getElementById("dxfCanvas"));
viewer.load(dxfUrl);
```

------------------------------------------------------------------------

# \## 📌 4. 前端判断文件类型规则

``` ts
function isDWG(file: File) {
  return file.name.toLowerCase().endsWith(".dwg");
}

function isDXF(file: File) {
  return file.name.toLowerCase().endsWith(".dxf");
}
```

上传后统一判断：

``` ts
if (isDWG(file)) {
  uploadAndConvertDWG(file);
} else if (isDXF(file)) {
  loadDXFDirectly(file);
}
```

------------------------------------------------------------------------

# \## 📁 5. 前端完整示例流程（简化版）

``` ts
async function handleUpload(file: File) {
  if (isDWG(file)) {
    // ① DWG 文件 → 后端转换为 DXF
    const blob = await convertDWG(file);
    const url = URL.createObjectURL(blob);
    viewer.load(url); // 在线查看
  } else if (isDXF(file)) {
    // ② DXF 文件 → 可直接查看
    const url = URL.createObjectURL(file);
    viewer.load(url);
  } else {
    alert("仅支持 DWG/DXF 文件");
  }
}
```

------------------------------------------------------------------------

# \## ✔ 总结（给前端组的关键点）

### 1. 用户上传 `.dwg` → **必须调用转换接口**

    POST http://115.175.224.216:11236/convert/dxf

### 2. 后端返回一个 `.dxf` 文件内容（application/dxf）

前端可以： - 触发下载\
- 或直接送给 DXF Viewer 渲染

### 3. 用户上传 `.dxf` → 前端可直接使用，无需任何转换

------------------------------------------------------------------------

如需我帮你生成 **前端 + 后端完整示例项目（React + Flask）** 或
**前端组件的 TypeScript 封装版本**，告诉我即可！
