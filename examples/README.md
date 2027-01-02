# CUI 示例

在仓库根目录用 Node.js 24 准备依赖和贴图。`npm ci` 会通过 `prepare` 编译框架。已有依赖且修改过源码时，运行 `npm run build` 即可更新本地构建。

```sh
npm ci
node scripts/fetch-vanilla-textures.mjs
npm run example -- notice_board
```

打开终端显示的地址。点“查看行程”会展开公告，点“报名”才发出 `join`。在预览右侧勾选 `joined` 并更新数据，模拟脚本确认报名。

运行 `npm run example` 列出示例。用 `Ctrl+C` 结束预览，换一个目录名运行，例如 `npm run example -- native_container`。四格示例会打开离线演示。旧日成就请先按[资源说明](legacy_achievements/README.md)准备贴图和字体。

## 怎样读这些例子

每组示例都从 `cui.config.mjs` 开始。`screens` 列出普通页面，`containers` 登记真实容器。在仓库的示例中，配置含 `netease` 表示同时提供网易编译目标。其余示例演示国际版。国际版最低支持 26.70，网易按项目使用的 ModSDK 接口选择版本。

- 双端共用页面时，先看 `props` 的字段和 `actions` 的参数，再读 `page` 和可选的 `pocket`。项目脚本接收确认动作，`local` 负责窗口内切换。
- 只想改界面时，在预览中核对布局、槽号和动作。需要在游戏里打开时，按[项目配置](../docs/guide/project.md)接入自己的构建。表格中的普通页面示例不一定带有独立游戏包。
- 查看原生交互时，使用下方[容器测试包](#构建容器示例)。原版木桶和自定义方块走不同的资源入口。

## 页面和交互

| 示例 | 动手试试 | 看哪段代码 |
|---|---|---|
| [notice_board](notice_board/cui.config.mjs) | 展开行程，点击报名 | `local(false)` 控制展开，`joined` 决定是否显示报名按钮 |
| [sapdon-project](sapdon-project/README.md) | 来回翻书，检查玩家名 | `Tabs` 和 `Link` 切页，`book.open` 传入数据 |
| [layout_gallery](layout_gallery/cui.config.mjs) | 点选方块卡片 | 首项跨两列，标签自动换行，`pick` 返回物品标识符 |
| [shared_page](shared_page/cui.config.mjs) | 点第二个空格 | 两种格宽都发出 `pick(1)`。[国际版](shared_page/bedrock.mjs)修改 `cells`，[网易](shared_page/MaterialPanel.py)用 `show_cells` 更新格子和进度 |
| [local_catalog](local_catalog/cui.config.mjs) | 在固定的四格中点选材料，再确认 | 选中高亮留在客户端，确认时发出 `choose(i)` |
| [cui_toggle_test](cui_toggle_test/README.md) | 打开目录、配方详情和拖动示例 | 九个页面演示本地导航、脚本导航、布局、动画、计时和绑定 |
| [legacy_achievements](legacy_achievements/README.md) | 拖动地图，开关详情 | 地图放在详情页组外，切换详情时保留拖动位置 |

## 图标、配方和库存

| 示例 | 动手试试 | 看哪段代码 |
|---|---|---|
| [item_icons](item_icons/cui.config.mjs) | 对照大图和配方文字中的图标 | `ItemRenderer` 和 `icon()` 共用[附加包外观](item_icons/materials.mjs) |
| [dynamic_icons](dynamic_icons/cui.config.mjs) | 点击「切换材料」直到出现空位 | 国际版的三处图标共用一个计算属性 |
| [live_recipe](live_recipe/cui.config.mjs) | 筛选后点最后一格，查看原槽号 4 | 国际版的 `Flow` 跳过空项，`RichText` 排版动态文字 |
| [form_slots](form_slots/README.md) | 点来源和空位，再取回 | 项目脚本处理两次点选，只改示例数据 |
| [native_container](native_container/page.mjs) | 查看 15 格的材料、中转和样本区 | [项目配置](native_container/cui.config.mjs)登记两端方块与网易独立容器，普通页用 [renderFormSlots](native_container/picker.mjs) 本地选格 |
| [slot_gallery](slot_gallery/cui.config.mjs) | 对照左边工作台和右边木桶 | 两边共用 27 个槽号和初始摆放，只有木桶操作真实库存 |

原版面板、关闭按钮和文字样式来自 [vanilla.mjs](vanilla.mjs)。复制示例到自己的工程时，同时复制它导入的辅助文件并调整相对路径。网易需要在项目中注册用到的自定义物品。浏览器能验证排版和动作，原生拖拽、分堆和资源包覆盖效果需要在对应游戏中检查。

## 构建容器示例

在仓库根目录分别指定一个尚不存在的输出目录。

```sh
node examples/native_container/build.mjs lab-packs
node examples/native_container/build.mjs lab-wide --wide
node examples/native_container/build.mjs lab-local --local
node examples/native_container/build.mjs lab-inspect --inspect
node examples/native_container/build.mjs lab-channel --channel
node examples/slot_gallery/build.mjs gallery-packs
```

- `lab-packs` 分别生成国际版和网易版的方块容器包。加载对应端的双包后使用 `cui_demo:lab_bench`。经典布局下，左侧是材料九宫格，中间是中转格，右侧是五个样本格。国际版 26.71 若仍显示两排连续格子，请核对[资源包入口](../docs/guide/container.md#接入已有方块)。网易还可以用木棍触发独立容器。
- `lab-channel` 只测试[方块容器通信](../docs/guide/container.md#方块容器能否收发机器数据)。国际版检查窗口内能否收到 HUD 数据，网易检查原生界面代理能否回显服务端进度。仅用于测试世界。
- `lab-wide` 是同一试验台的[宽版布局](native_container/wide.mjs)，混排四种格子尺寸，携带版单独排布。
- `lab-local` 在 15 个原生槽位下方增加了[分拣清单](native_container/local.mjs)。勾选三项查看进度条，切到说明页再返回，清单保留到关窗。
- `lab-inspect` 生成[工具检查台](native_container/inspect.mjs)。在工具格放入用过的镐，查看放大图和耐久条。槽位读数待实机验证。多个试验台包使用相同的标识，每次只加载一套。
- `gallery-packs` 生成国际版对照包。**只在新建的空白测试世界中加载**，首次进入会搭建平台，并替换这个世界里所有桌面木桶的界面。右侧标题应为「整理台 · 原生木桶」。木桶里的变动不会写回左侧点选表单。

国际版表单交给脚本处理点击后可能重新显示，`local` 和 `Tabs` 适合在本地完成的切换。详见[交互和更新](../docs/guide/interaction.md)与[原生容器](../docs/guide/container.md)。
