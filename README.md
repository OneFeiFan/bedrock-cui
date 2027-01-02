<img src="https://raw.githubusercontent.com/OneFeiFan/bedrock-cui/master/docs/icon.png" width="128" height="128" alt="bedrock-cui 的图标：基岩上的游戏界面面板">

# bedrock-cui

[![test](https://github.com/OneFeiFan/bedrock-cui/actions/workflows/test.yml/badge.svg)](https://github.com/OneFeiFan/bedrock-cui/actions/workflows/test.yml)
[![docs](https://github.com/OneFeiFan/bedrock-cui/actions/workflows/docs.yml/badge.svg)](https://onefeifan.github.io/bedrock-cui/)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

用纯 JavaScript 编写 Minecraft 基岩版 JSON UI。CUI 负责组件布局、数据绑定、预览和编译，项目脚本负责玩法与库存规则。

> A JavaScript framework for Minecraft Bedrock JSON UI with browser preview and build-time checks. Documentation is in Chinese.

**内测版**。下面的命令使用当前仓库源码。国际版最低支持 **26.70**，网易按项目所需的 ModSDK 接口选择版本。

## 先运行一个例子

准备 Node.js 24，在仓库根目录执行以下命令。

```sh
npm ci
node scripts/fetch-vanilla-textures.mjs
npm run example -- notice_board
```

打开终端显示的地址。点“查看行程”只会展开公告，点“报名”才在日志中出现 `join`。在右侧勾选 `joined` 并更新数据，可以模拟报名成功。完整操作见[快速上手](docs/guide/quick-start.md)。

运行 `npm run example` 列出[全部 13 组示例](examples/README.md)。停止当前预览后，把 `notice_board` 换成其他目录名即可。旧日成就需另行准备资源。

## 选择页面

| 要做什么 | 从哪里开始 | 对照示例 |
|---|---|---|
| 公告、配方、菜单 | [defineUI](docs/guide/screens.md) 用 `props` 接收数据，用 `actions` 提交操作 | [两端共用的材料页](examples/shared_page/cui.config.mjs) |
| 选中、展开和翻页 | [local 和 Tabs](docs/guide/interaction.md) 在客户端切换内容 | [材料目录](examples/local_catalog/cui.config.mjs) |
| 更新列表和进度 | [reactive](docs/guide/interaction.md#脚本数据自动更新) 跟踪 JS 字段，网易画布用 [PatchCuiData](docs/guide/netease.md) | [更新材料](examples/shared_page/bedrock.mjs) |
| 真实背包、拖放、分堆和合堆 | [原生容器](docs/guide/container.md) 用 `Slot` 和 `SlotGrid` 绑定库存 | [十五格工作台](examples/native_container/cui.config.mjs) |

普通页面可以编译成国际版表单和网易画布。原生容器可以复用排布和槽号。两者对按钮、进度和物品操作的支持范围见[选型对照](docs/guide/introduction.md)。

在同一份 [cui.config.mjs](docs/guide/project.md) 里用 `screens` 登记普通页，用 `containers` 登记原生容器。已有 [Sapdon](docs/guide/sapdon.md) 项目可把界面并入构建。

## 示例：旧日成就

[examples/legacy_achievements](examples/legacy_achievements) 复刻 Java 1.11.2 的 34 项旧版成就，包含可拖动地图、前置关系、详情、玩家存档与玩法事件接入点。网页预览和游戏 JSON UI 使用同一棵组件树。

开发入口、资源准备与构建步骤见[示例说明](examples/legacy_achievements/README.md)。已构建的 `LegacyAchievements.mcaddon` 与静态网页预览可从 [Releases](https://github.com/OneFeiFan/bedrock-cui/releases) 下载。

示例保留原始触发条件：14 项原条件的事件处理器，其余 20 项由可信玩法脚本接入；物品栏打开和反弹火球的原生事件表现仍需实机确认。地图使用薄边框与右上角关闭符号。网页交互与打包已验证；国际版 PC / 安卓游戏内效果尚待实机确认。

## 文档

从[当前源码手册](docs/guide/index.md)查看教程、组件和 API。已部署的[在线手册](https://onefeifan.github.io/bedrock-cui/)提供可编辑的页面预览，内容随网站发布更新。

## 参与开发

开发前可以先看[框架职责和优化顺序](docs/design/framework.md)与[贡献指南](CONTRIBUTING.md)。问题与建议请提交到 [Issues](https://github.com/OneFeiFan/bedrock-cui/issues)，报告显示问题时请附上截图、平台与游戏版本。

## 致谢

- [Sapdon](https://github.com/Meteage/sapdon)（MIT）：项目结构、构建与打包；服务端表单的挂载方式借鉴自它。
- [GNU Unifont](https://unifoundry.com/unifont/)（SIL OFL 1.1）：字距表与预览字形。
- [Mojang/bedrock-samples](https://github.com/Mojang/bedrock-samples)：原版界面定义，用于对照 JSON UI 的结构。

## 许可证

[MIT](LICENSE)。第三方内容见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。bedrock-cui 与 Mojang Studios、Microsoft 没有关联，"Minecraft" 是 Mojang Synergies AB 的商标。
