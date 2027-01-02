# bedrock-cui/dom

将组件树渲染为静态 HTML，见[生成普通网页](../web-output.md)。

本页由 `scripts/gen-api-reference.mjs` 生成并与源码核对。详细用法见指南中的相关章节。

## 渲染

| 名称 | 种类 | 说明 |
|---|---|---|
| `renderHtml` | 函数 | 将组件树渲染为 HTML 字符串。 |

## 网页专用的元素

| 名称 | 种类 | 说明 |
|---|---|---|
| `Link` | 类 | 链接。 |
| `Html` | 类 | 原样插入的 HTML 片段。 |

## 类型

| 名称 | 种类 | 说明 |
|---|---|---|
| `RenderHtmlOptions` | 接口 | renderHtml() 的选项：assetUrl。 |
