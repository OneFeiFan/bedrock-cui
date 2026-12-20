<img src="https://raw.githubusercontent.com/OneFeiFan/bedrock-cui/master/docs/icon.png" width="128" height="128" alt="bedrock-cui 的图标：基岩上的游戏界面面板">

# bedrock-cui

[![test](https://github.com/OneFeiFan/bedrock-cui/actions/workflows/test.yml/badge.svg)](https://github.com/OneFeiFan/bedrock-cui/actions/workflows/test.yml)
[![docs](https://github.com/OneFeiFan/bedrock-cui/actions/workflows/docs.yml/badge.svg)](https://onefeifan.github.io/bedrock-cui/)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

用 JavaScript 编写 Minecraft 基岩版的界面：一棵控件树，编译成游戏的 JSON UI，在浏览器中按游戏的排版规则预览，构建时检查常见问题。

> An object-oriented UI framework for Minecraft Bedrock JSON UI, with a pixel-accurate browser preview, build-time lint and a runtime for server forms. Documentation is in Chinese.

用 `defineUI` 定义页面，用 `props` 和 `actions` 约定数据和点击参数。一个页面可以编译为国际版服务端表单或网易 ModSDK 画布。排版、选项卡和本地开关都用纯 JavaScript 编写。浏览器可预览布局并检查文字越界、遮挡和折行。

## 从示例开始

本仓库包含尚未发布到 npm 的功能。在仓库根目录执行 `npm ci` 和 `npm run build`，进入下表任一示例目录后，运行 `node ../../bin/bedrock-cui.mjs dev`。

| 想做什么 | 示例 | 开发手册 |
|---|---|---|
| 先在客户端选择材料，确认时才通知脚本 | [local_catalog](examples/local_catalog/cui.config.mjs) | [本地交互和数据更新](docs/guide/interaction.md) |
| 让经典版和携带版共用物品格、进度和动作 | [shared_page](examples/shared_page/cui.config.mjs) | [两端如何共用页面](docs/guide/netease.md#和国际版共用页面) |
| 做跨格、自动换行的方块图鉴 | [layout_gallery](examples/layout_gallery/cui.config.mjs) | [网格](docs/guide/components/grid.md)和[行列布局](docs/guide/components/row-column.md) |
| 在配方文字里插入附加包图标 | [item_icons](examples/item_icons/cui.config.mjs) | [物品外观](docs/guide/components/item-renderer.md#显示附加包里的物品) |
| 同时切换大图、行内图标和物品格 | [dynamic_icons](examples/dynamic_icons/cui.config.mjs) | [运行时切换图标](docs/guide/components/item-renderer.md#运行时切换图标) |
| 让列表自动补位，在脚本中排版图文 | [live_recipe](examples/live_recipe/cui.config.mjs) | [Flow](docs/guide/components/grid.md#跳过空项) 和 [RichText](docs/guide/components/text.md#运行时图文) |

浏览器用预览图或立方体占位，原生物品外观以游戏客户端为准。需要操作真实背包时，参考[原生方块容器](docs/guide/container.md)和[十五槽示例](examples/native_container/page.mjs)。已有项目可以通过 [SAPDon](docs/guide/sapdon.md) 接入两端构建。

## 快速开始

需要 Node.js 22.12 或更高版本。

```bash
npx bedrock-cui create my_ui
cd my_ui
npm install
npm run dev      # 在浏览器中预览
npm run build    # 构建附加包；npm run pack 同时打包为 .mcaddon
```

一个界面写在一个文件中（`ui/*.screen.mjs`）：数据、逻辑、页面各占一块。

```js
import { Anchor, Button, Close, Image, Label, Page, Size, defineUI } from 'bedrock-cui'

// 页面：一个函数，参数是你定义的数据与方法，返回一个 Page
function ShopPage({ greeting, coinText, buy }) {
    return new Page().setSize(200, 100).add(
        new Image('textures/ui/dialog_background_opaque').setSize(Size.full()),
        new Label(greeting).setSize(160, 10).setAnchor(Anchor.TOP_LEFT).setOffset(10, 10),
        new Label(coinText).setSize(160, 10).setAnchor(Anchor.TOP_LEFT).setOffset(10, 26),
        new Button().onClick(buy).setSize(60, 18).setAnchor(Anchor.BOTTOM_RIGHT).add(new Label('购买')),
        new Close().setSize(12, 12).setAnchor(Anchor.TOP_RIGHT).add(new Label('§4x')),
    )
}

export default defineUI({
    id: 'cui_ui:shop',
    props: { greeting: { type: String, default: '欢迎' } },     // 数据：脚本传入
    state() { return { coins: 10 } },                              // 逻辑：在游戏中运行
    computed: { coinText() { return `金币：${this.coins}` } },
    methods: { buy() { this.coins -= 1 } },
    page: ShopPage,                                                // 根页面：构建时编译为 JSON UI
})
```

想在当前界面切换内容，用 `Tabs` 和 `Link`。国际版需要脚本记录翻页历史时，用 `Router` 和 `Back`。

行为包脚本只决定什么时候打开：

```js
import { world } from '@minecraft/server'
import './cui.generated.js'
import shop from '../ui/shop.screen.mjs'

world.afterEvents.itemUse.subscribe((e) => { if (e.itemStack.typeId === 'minecraft:emerald') shop.open(e.source) })
```

已有的 sapdon 项目也可以接入，见手册[在 sapdon 中使用](https://onefeifan.github.io/bedrock-cui/sapdon.html)。

## 示例：旧日成就

[examples/legacy_achievements](examples/legacy_achievements) 复刻 Java 1.11.2 的 34 项旧版成就，包含可拖动地图、前置关系、详情、玩家存档与玩法事件接入点。网页预览和游戏 JSON UI 使用同一棵组件树。

开发入口、资源准备与构建步骤见[示例说明](examples/legacy_achievements/README.md)。已构建的 `LegacyAchievements.mcaddon` 与静态网页预览可从 [Releases](https://github.com/OneFeiFan/bedrock-cui/releases) 下载。

示例保留原始触发条件：14 项原条件的事件处理器，其余 20 项由可信玩法脚本接入；物品栏打开和反弹火球的原生事件表现仍需实机确认。地图使用薄边框与右上角关闭符号。网页交互与打包已验证；国际版 PC / 安卓游戏内效果尚待实机确认。

## 文档

手册：<https://onefeifan.github.io/bedrock-cui/>

- [快速上手](https://onefeifan.github.io/bedrock-cui/quick-start.html)：创建项目、预览、构建并在游戏中打开；
- [界面文件](https://onefeifan.github.io/bedrock-cui/screens.html)：数据、逻辑与页面；
- [工作原理](https://onefeifan.github.io/bedrock-cui/how-it-works.html)：原版的服务端表单，以及 bedrock-cui 怎样在它上面显示界面；
- [组件](https://onefeifan.github.io/bedrock-cui/components/panel.html)：每个组件的示例与全部属性、方法；
- [真机规则](https://onefeifan.github.io/bedrock-cui/reference/rules.html)：框架所依据的、在真机上测得的游戏行为。

## 参与开发

见 [CONTRIBUTING.md](CONTRIBUTING.md)。问题与建议请提交到 [Issues](https://github.com/OneFeiFan/bedrock-cui/issues)，报告显示问题时请附上截图、平台与游戏版本。

## 致谢

- [sapdon](https://github.com/Meteage/sapdon)（MIT）：项目结构、构建与打包；服务端表单的挂载方式借鉴自它。
- [GNU Unifont](https://unifoundry.com/unifont/)（SIL OFL 1.1）：字距表与预览字形。
- [Mojang/bedrock-samples](https://github.com/Mojang/bedrock-samples)：原版界面定义，用于对照 JSON UI 的结构。

## 许可证

[MIT](LICENSE)。第三方内容见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。bedrock-cui 与 Mojang Studios、Microsoft 没有关联，"Minecraft" 是 Mojang Synergies AB 的商标。
