<img src="https://raw.githubusercontent.com/OneFeiFan/bedrock-cui/master/docs/icon.png" width="128" height="128" alt="bedrock-cui 的图标：基岩上的游戏界面面板">

# bedrock-cui

[![test](https://github.com/OneFeiFan/bedrock-cui/actions/workflows/test.yml/badge.svg)](https://github.com/OneFeiFan/bedrock-cui/actions/workflows/test.yml)
[![docs](https://github.com/OneFeiFan/bedrock-cui/actions/workflows/docs.yml/badge.svg)](https://onefeifan.github.io/bedrock-cui/)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

用纯 JavaScript 编写 Minecraft 基岩版的 JSON UI。用函数组合控件，给页面传入数据，把玩家操作交给项目脚本。CUI 负责布局、数据绑定、浏览器预览和编译。

> A JavaScript framework for Minecraft Bedrock JSON UI with browser preview and build-time checks. Documentation is in Chinese.

用 `defineUI` 写一份页面，通过 `props` 接收数据，通过 `actions` 通知脚本。同一份页面可以编译成国际版服务端表单和网易 ModSDK 画布。展开说明、切换选项卡等操作由客户端完成。

国际版最低支持 **26.70**。网易版按 ModSDK 接口和项目配置选择版本，独立设置引擎下限。已有项目的清单设置见[构建与打包](docs/guide/packaging.md#最低游戏版本)。

## 从示例开始

[全部 13 组示例](examples/README.md)使用仓库中的 CUI，包含尚未发布到 npm 的功能。在仓库根目录执行 `npm ci`、`npm run build` 和 `node scripts/fetch-vanilla-textures.mjs`。运行 `npm run dev` 可打开[九页示例包](examples/cui_toggle_test/README.md)。其他示例的预览命令和容器包构建方法见示例索引。

| 想做什么 | 示例 | 开发手册 |
|---|---|---|
| 做活动公告，展开行程后再报名 | [notice_board](examples/notice_board/cui.config.mjs) | [用函数组合页面](docs/guide/screens.md#页面函数) |
| 在客户端展开说明、切换选项，确认时才通知脚本 | [local_catalog](examples/local_catalog/cui.config.mjs) | [本地交互和数据更新](docs/guide/interaction.md) |
| 做跨格、自动换行的方块图鉴 | [layout_gallery](examples/layout_gallery/cui.config.mjs) | [网格](docs/guide/components/grid.md)和[行列布局](docs/guide/components/row-column.md) |
| 在国际版与网易共用页面数据和动作 | [shared_page](examples/shared_page/cui.config.mjs) | [两端如何共用页面](docs/guide/netease.md#和国际版共用页面) |
| 让列表自动补位，在脚本中排版图文 | [live_recipe](examples/live_recipe/cui.config.mjs) | [Flow](docs/guide/components/grid.md#跳过空项) 和 [RichText](docs/guide/components/text.md#运行时图文) |
| 在配方文字里插入附加包图标 | [item_icons](examples/item_icons/cui.config.mjs) | [物品外观](docs/guide/components/item-renderer.md#显示附加包里的物品) |
| 同时切换大图、行内图标和物品格 | [dynamic_icons](examples/dynamic_icons/cui.config.mjs) | [运行时切换图标](docs/guide/components/item-renderer.md#运行时切换图标) |
| 原生容器和普通页面复用槽位布局 | [native_container](examples/native_container/cui.config.mjs) | [复用槽位布局](docs/guide/container.md#在普通页面中复用布局) |
| 在项目脚本中处理两次点选 | [form_slots/preview](examples/form_slots/README.md) | [表单物品格](docs/guide/components/button.md#点选来源和目标) |

浏览器用预览图或立方体占位，原生物品外观以游戏客户端为准。需要操作真实背包时，参考[方块容器和网易独立原生容器](docs/guide/container.md)和[十五槽示例](examples/native_container/page.mjs)。已有项目可以通过 [SAPDon](docs/guide/sapdon.md) 接入两端构建。

## 快速开始

需要 Node.js 22.12 或更高版本。

```bash
npx bedrock-cui create my_ui
cd my_ui
npm install
npm run dev      # 在浏览器中预览
npm run build    # 构建附加包；npm run pack 同时打包为 .mcaddon
```

试着写一个活动公告。玩家可以反复展开说明，点“报名”时才通知脚本。把下面的页面保存到 `ui/notice.screen.mjs`，在 `cui.config.mjs` 中导入它并加入 `screens` 数组。

```js
import { Button, ButtonStyle, Color, Image, Label, Page, Size, defineUI, local } from 'bedrock-cui'

const ink = Color.hex('#303030')
const style = new ButtonStyle({ default: Color.hex('#425348'), hover: Color.hex('#28652c') })

export default defineUI({
    id: 'cui_ui:notice',
    props: { detail: { type: String, default: '在村庄广场集合' } },
    actions: ['join'],
    page({ detail, join }) {
        const open = local(false)
        return new Page().setSize(192, 84).add(
            new Image('textures/ui/dialog_background_opaque').setSize(Size.full()).setKeepRatio(false),
            new Label('村庄夜游').setRect(12, 10, 168, 12).setColor(ink),
            new Label(detail).setRect(12, 30, 168, 12).setColor(ink).setVisible(open.value),
            new Button().setRect(12, 52, 80, 20).setStyle(style).onClick(open.toggle).add(
                new Label('展开说明').setVisible(open.value.not()),
                new Label('收起说明').setVisible(open.value),
            ),
            new Button().setRect(100, 52, 80, 20).setStyle(style).onClick(join).add(new Label('报名')),
        )
    },
})
```

国际版行为包在入口注册一次 `join` 回调。在项目自己的交互事件中调用 `showNotice(player)`。这里仅演示收到报名请求，实际报名条件和记录由项目处理。

```js
import './cui.generated.js'
import notice from '../ui/notice.screen.mjs'

notice.on('join', player => {
    player.sendMessage('已收到报名请求')
    notice.close(player)
})

export function showNotice(player) {
    notice.open(player, { detail: '今晚在村庄广场集合' })
}
```

网易端复用 `notice.screen.mjs`，通过 [`SetCuiData` 和 `OnAction`](docs/guide/netease.md) 传入说明、接收报名动作。需要在客户端切换多页内容时，见 [Tabs](docs/guide/tabs.md)。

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

开发前可以先看[框架职责和优化顺序](docs/design/framework.md)与[贡献指南](CONTRIBUTING.md)。问题与建议请提交到 [Issues](https://github.com/OneFeiFan/bedrock-cui/issues)，报告显示问题时请附上截图、平台与游戏版本。

## 致谢

- [sapdon](https://github.com/Meteage/sapdon)（MIT）：项目结构、构建与打包；服务端表单的挂载方式借鉴自它。
- [GNU Unifont](https://unifoundry.com/unifont/)（SIL OFL 1.1）：字距表与预览字形。
- [Mojang/bedrock-samples](https://github.com/Mojang/bedrock-samples)：原版界面定义，用于对照 JSON UI 的结构。

## 许可证

[MIT](LICENSE)。第三方内容见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。bedrock-cui 与 Mojang Studios、Microsoft 没有关联，"Minecraft" 是 Mojang Synergies AB 的商标。
