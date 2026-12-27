# 简介

## 什么是 bedrock-cui

用 JavaScript 函数组合控件，CUI 将它们编译成 Minecraft 基岩版的 JSON UI。你可以先在浏览器里调好排版和交互，再接入游戏脚本。

例如，下面这张欢迎卡片可以放进公告页，也可以作为任务详情的一部分。

```js preview=card 220x120
import { Anchor, Color, Image, Label, Panel, Paragraph, Size } from 'bedrock-cui'

const card = new Panel().setSize(200, 100)
card.add(
    new Image('textures/ui/dialog_background_opaque').setSize(Size.full()),
    new Label('欢迎').setColor(Color.hex('#3c2814')).setAnchor(Anchor.TOP_CENTER).setOffset(0, 8),
    new Paragraph('正文按给定的宽度折行。', 180).setAnchor(Anchor.TOP_LEFT).setOffset(10, 26),
)
```

## 从控件到页面

把卡片放进 `Page`，用 [`defineUI`](screens.md) 声明页面。两端共用的页面通过 `props` 接收数据，通过 `actions` 把操作交给项目脚本。普通页面可以直接打开，无需绑定方块或实体。

做任务列表时，可以按玩家的操作来决定数据放在哪里。

| 玩家操作 | 实现方式 |
|---|---|
| 浏览任务 | 用函数组合卡片，通过 `props` 传入标题和内容。参见[控件与组件树](elements.md)和[尺寸与位置](layout.md)。 |
| 展开详情、切换分类 | 用 [`local`](interaction.md#本地开关) 或 [`Tabs`](tabs.md) 切换已加载的内容，客户端直接响应。 |
| 领取奖励 | 用按钮触发 `actions` 中的动作，项目脚本核对任务进度、发放奖励并返回结果。 |
| 查看新的进度 | 国际版表单在下次显示或重新打开时更新。网易可用 `PatchCuiData` 更新当前画布。参见[两端怎么选](netease.md#两端怎么选)。 |

国际版还可以用 `state`、`computed` 和 `methods` 管理页面逻辑。[脚本数据自动更新](interaction.md#脚本数据自动更新)可以合并刷新，已打开的国际版表单仍需重新显示才能呈现新数据。

需要拖动画布或卡片时，用 [Draggable](dragging.md)。需要玩家从背包拖入物品、分堆或合堆时，用 [ContainerPage 和原生槽位](container.md)，由游戏处理库存交互。

::: tip 预备知识
文档默认读者已了解 JavaScript（ES 模块与类）以及基岩版附加包的基本结构（资源包、行为包、脚本 API）。相关资料：[MDN JavaScript 指南](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Guide)、[Minecraft 创作者文档](https://learn.microsoft.com/minecraft/creator/)。
:::

## 预览与静态检查

浏览器预览按游戏的排版规则绘制：字形点阵、字宽、折行和同一层内的绘制顺序均与 PC 及安卓设备的实际显示核对过。修改界面后预览自动刷新；界面的逻辑在浏览器中运行，动画按时间播放，不需要每次进入游戏。

静态检查在构建时进行，报告文字越出边界、文字互相重叠、文字被同一层的图片遮挡、仅在手机上出现的折行问题等，并给出控件路径和偏差的像素数。

这些检查所依据的游戏行为见[真机规则](reference/rules.md)。

## 使用方式

- 新建项目时，运行 `npx bedrock-cui create <名字>` 生成带示例界面的 SAPDon 项目。
- 已有 SAPDon 项目可以在构建入口调用 [`useSapdon()`](sapdon.md)，让界面和其他内容一起打包。
- 自己管理构建流程时，用 `CuiApp.fromConfig(config)` 读取配置。调用 `compile()` 生成国际版界面，调用 [`compileNetease()`](netease.md) 生成网易画布和 Python 绑定。

配置文件默认是 `cui.config.mjs`。运行 `bedrock-cui dev` 可以在浏览器里预览页面。

## 学习路径

- [工作原理](how-it-works.md)：原版的服务端表单是什么，bedrock-cui 怎样在它上面显示界面。
- [快速上手](quick-start.md)：创建项目、在浏览器中预览、构建并在游戏中打开。
- 搭建界面：从[控件与组件树](elements.md)开始，介绍控件、布局、文字与图片。
- 界面文件：从[界面文件](screens.md)开始，介绍数据、逻辑、页面、动画与计时显示。
- 工具：[浏览器预览](preview.md)、[静态检查](lint.md)、[构建与打包](packaging.md)。
- 参考：[各模块的 API](reference/api-core.md)、[静态检查规则](reference/lint.md)与[真机规则](reference/rules.md)。
