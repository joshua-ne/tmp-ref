# index.html 模块化拆分计划

## 背景与目标
- 当前 `index.html` 集成了页面结构、全部样式以及上千行的绘图与交互脚本，维护成本高且扩展困难。
- 目标是将样式与脚本解耦为可复用的模块，形成清晰的目录结构，便于后续增量开发、调试与协作。

## 现状概要
- HTML：包含画布容器、JSON 输入/输出、数据表格、工具栏与表单等多个区域。
- CSS：集中在 `<style>` 中，既有全局布局，也有控件、表格、控制点等细粒度规则。
- JS：单个 `<script>` 封装所有状态、渲染循环、事件绑定、文件导入导出、工具栏交互等 logic。

## 目标结构（建议）
```
index.html
css/
  base.css           # 全局布局、文字与容器
  components.css     # 工具栏、表格、表单等 UI 组件
  canvas.css         # 画布、控制点、状态提示等
js/
  state.js           # 视图状态、数据缓存、配置常量
  renderer.js        # 坐标转换、网格/轴、几何体绘制
  interactions.js    # 画布交互（拖拽、缩放、hover、选择）
  toolbar.js         # 工具栏/按钮逻辑、控制点操作
  tables.js          # 数据表格和 JSON 面板更新
  main.js            # 初始化入口，加载依赖，绑定事件
assets/
  (保留 js/jquery.min.js)
```
- HTML 中 `<link>` 引入拆分后的 CSS；底部使用 `<script type="module" src="js/main.js"></script>`，其余模块通过 ES Module 方式互相 import。

## 拆分步骤
1. **样式抽离准备**
   - 将 `<style>` 内容按“基础布局 / 组件样式 / 画布相关”标记代码块。
   - 在 `css/` 目录新增对应文件并迁移样式，确认作用域不会互相覆盖。
2. **脚本模块化设计**
   - 梳理当前脚本中变量与函数：状态变量、渲染函数、事件处理、工具栏逻辑、数据表格更新。
   - 列出模块间依赖（例如 renderer 需要 state 的坐标转换方法；interactions 需要 renderer 的 `requestRedraw`）。
3. **实现 state.js**
   - 定义可导出的状态对象、初始化函数、`requestRedraw`、`setCurrentData` 等工具。
4. **实现 renderer.js**
   - 按功能拆出 `drawCAD`、`drawGrid`、`drawPrimitive` 等，用命名导出提供绘制接口。
5. **实现 interactions.js**
   - 负责画布尺寸调整、鼠标事件、拖拽/缩放逻辑，依赖 state/renderer 提供的函数。
6. **实现 toolbar.js & tables.js**
   - 工具栏按钮、表格更新、JSON 输入输出、导入导出逻辑分离，保持与 DOM 元素的绑定。
7. **main.js 组装**
   - 在文档 ready 时调用各模块初始化，注入 DOM 元素引用，设置事件监听。
8. **HTML 调整**
   - 移除内联 `<style>` 与 `<script>`，添加 `<link rel="stylesheet" href="css/base.css">` 等，以及新的 script 引用。
9. **验证**
   - 本地起静态服务器，测试加载 JSON、绘制、缩放、拖拽、工具栏新增元素、表格高亮等关键路径。

## 风险与对策
- **全局状态引用缺失**：在模块化过程中使用单例/工厂模式集中管理状态，避免重复定义。
- **样式覆盖顺序变化**：引入多文件后需注意 `base.css -> components.css -> canvas.css` 的加载顺序，必要时增加更精确选择器。
- **浏览器兼容性**：启用 ES Module，仅支持现代浏览器；在 README/AGENTS.md 标注要求。
- **历史版本影响**：`archives/` 目录保持不动，若需要复用新模块可在后续单独迁移。

## 里程碑与交付
1. M1：样式文件拆分完成，页面视觉无回归。
2. M2：state/renderer/interactions 模块上线，画布操作正常。
3. M3：工具栏与数据表格逻辑模块化，整体运行通过自测。
4. M4：文档/指南更新（AGENTS.md + 新增 README 说明）。
