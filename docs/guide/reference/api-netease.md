# bedrock-cui/netease

编译网易普通画布。多页项目用 [CuiApp.compileNetease()](api-node.md)，真实槽位用 [原生容器](../container.md)。

本页由 `scripts/gen-api-reference.mjs` 生成并与源码核对。详细用法见指南中的相关章节。

## 单页编译

| 名称 | 种类 | 说明 |
|---|---|---|
| `compileNeteaseScreen` | 函数 | 传入 defineUI 返回的页面，生成 JSON UI 和 Python 绑定。需要网易专用集合时可传命名空间和构建函数。见[网易 ModSDK 界面](../netease.md)。 |
| `NeteaseScreen` | 接口 | 单页编译结果，包括 json、python、screenDef、resourcePath 和 issues。 |
| `NeteaseBindings` | 接口 | 专用构建函数的参数。field 绑定数据，button 绑定动作，grid 创建原生集合网格。 |
| `NeteaseField` | 类型 | 按字段名和可选类型读取网易画布数据的函数。 |
