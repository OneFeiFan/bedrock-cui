# 原生容器与表单布局复用

要让玩家拖动、分堆或合堆，用原生容器。要让玩家在菜单里点选材料，用普通页面和 `ItemCell`。两种页面可以共用 `ContainerPage` 的槽号、分组和位置。国际版方块要同时接入 `block` 和 `files` 才能显示自定义布局。

| 需求 | 写法 | 谁处理操作 |
|---|---|---|
| 国际版方块 | `compileContainer(page, 'bedrock')` | 游戏读写方块库存 |
| 网易方块 | `compileContainer(page, 'netease')` | 游戏读写方块库存 |
| 网易独立原生容器 | `compileContainer(page, 'netease', 'standalone')` | 游戏读写玩家的共享 UI 槽 |
| 两端普通页面 | [`page.renderFormSlots()`](#在普通页面中复用布局) | 客户端切换选中状态，项目决定要提交的动作 |

**能点选却不能拖动物品时**，先检查项目登记和实际打开的窗口。把原始 `ContainerPage` 登记到 `containers`，让游戏打开方块库存。只在 `screens` 登记 `defineUI`，即使用了同一套槽号和物品贴图，也只能收到页面动作。可以给需要拖拽的方块[声明库存入口](project.md#检查库存入口)，在漏登记时让构建报错。

国际版正式版暂不支持独立原生容器。指定 `'bedrock', 'standalone'` 会报错。已有方块时可明确选择 `'block'`。

## 先运行示例

本功能随源码提供。在 CUI 仓库根目录安装锁定依赖，再运行下面的命令。输出目录必须尚不存在。

```sh
npm run build
node examples/native_container/build.mjs out-native
```

`out-native/bedrock` 和 `out-native/netease` 各有一份行为包和资源包。把对应的一对包装入测试世界，用 `/give @s cui_demo:lab_bench` 取出试验台。放置后右键打开。示例允许自由存取，分组名称只提示用途。

经典布局下，背包上方左边是材料九宫格（槽号 0–8），中间是中转格（9），右边是样本区（10–14）。国际版若看到第一排九格、第二排六格，说明游戏使用了原版网格。请检查[资源包接入步骤](#接入已有方块)。

网易示例还可以手持木棍对空使用，打开使用同一布局的独立容器。请在空白测试世界单独加载示例。这个入口会占用木棍的使用事件，物品在关窗时由引擎返还。方块试验台仍然独立存放自己的物品。

要试不同尺寸的槽位，运行 `node examples/native_container/build.mjs out-wide --wide`。[宽版示例](../../examples/native_container/wide.mjs)用同一份 JS 生成两端的方块容器，经典界面为 248 × 202，携带版把中转和样本上下排列。两种示例共用方块和包标识，测试时只加载一套。宽版目前只做了离线验证。

## 在项目里登记容器

在 [项目配置](project.md#把两种页面登记在一起) 中写 `containers: [rack]`，两端都会编译方块容器。如果网易还需要单独打开这个布局，再加一项 `{ page: rack, target: 'netease', host: 'standalone' }`。两个宿主各自使用自己的库存。

[十五格示例](../../examples/native_container/cui.config.mjs)同时登记了普通选择页、方块和网易独立容器。[构建脚本](../../examples/native_container/build.mjs)只取容器产物。项目根目录与配置文件同目录时，可以按下面的方式读取。

```js
import { CuiApp } from 'bedrock-cui/node'
import config from './cui.config.mjs'

const app = CuiApp.fromConfig(config, import.meta.dirname)
const { files, textures, blocks, standalone, issues } = app.compileContainers('netease')
const { block, server } = blocks.lab_bench
const { screenName, slotCount } = standalone.lab_bench
```

`files` 和 `textures` 对应资源包路径，手动写出时把界面路径合入 `ui/_ui_defs.json`。把 `block` 合入已有方块，按需保存 `server` 模块。`screenName` 和 `slotCount` 用于网易独立容器。国际版改用 `app.compileContainers('bedrock')`，只读取 `blocks` 下的方块信息。同容量的方块会合并到一份路由文件。

## 方块容器能否收发机器数据

在国际版 26.71 的方块容器里，可以用 `local()` 切换说明，也可以用 `slot(i)` 读取物品状态。要让合成按钮通知服务端、让机器进度驱动当前窗口，尚未验证出可用的正式版通道。请保留原有动作入口，不要让打开、刷新、放入物品或关闭容器触发配方。

要复核某个游戏版本，在仓库根目录运行 `node examples/native_container/build.mjs out-channel --channel`。单独在空白测试世界加载生成的两份包。这个版本只注册方块容器，国际版测试时会暂用玩家的标题和动作栏。两端共用[页面和槽号](../../examples/native_container/channel/page.mjs)，都不读写测试物品。使用空手打开空的试验台，先确认 Local 能切换，再分别点 Craft 和 Rail。

| 目标 | 观察什么 |
|---|---|
| 国际版 | [服务端脚本](../../examples/native_container/channel/server.js)在开窗后轮流发送 5、25、50、75、100。检查窗口内的 TITLE、SUB、BAR 是否随之变化。关窗后查看 CLOSE 的发送次数、输入、快捷栏和脚本事件计数。计数有变化时，还要核对事件能否区分两个动作。 |
| 网易版 | [界面代理](../../examples/native_container/channel/client.py)只绑定新增的两个按钮和读数。[服务端](../../examples/native_container/channel/server.py)收到一次点击才增加一次计数。Craft 只回显，Rail 让进度每半秒前进 5%。中途关窗再打开，应收到当前进度。请用经典和携带版分别核对。 |

PC 国际版 26.71 经典布局的两轮实机对照中，服务端收到了[打开](https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/blockcontaineropenedafterevent?view=minecraft-bedrock-stable)和[关闭](https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/blockcontainerclosedafterevent?view=minecraft-bedrock-stable)事件。开窗期间发送了 66 轮和 33 轮，三个窗口内读数一直显示占位符。两次关窗时输入、快捷栏和脚本事件计数均为 0。测试所用的按钮标识和 HUD 绑定未能传递机器动作和进度。[Raw](components/raw.md) 只能写入 JSON，不能替游戏注册事件。

网易示例目前仅通过离线模拟。进度按玩家保存在内存里，离线时清除。接入真实机器前，还要由服务端核对正在查看的方块、玩家权限和任务状态。不要把测试回显作为结算依据。

## 编写布局

查构造参数、间距和格底设置时，见[原生槽位组件](components/slots.md)。下面直接编译单个布局，便于对照三个宿主的结果。

下面用四个输入位置和一个独立位置组成五格容器。三个原生目标共用编号和布局。

```js
import { ContainerPage, Slot, SlotGrid, compileContainer } from 'bedrock-cui'

const page = new ContainerPage('lab_box', '材料盒', 5)
    .setSize(162, 40)
    .add(
        new SlotGrid(0, 2, 2).setOffset(12, 2),
        new Slot(4).setOffset(116, 11),
    )

const bedrock = compileContainer(page, 'bedrock')
const netease = compileContainer(page, 'netease')
const standalone = compileContainer(page, 'netease', 'standalone')
console.log(bedrock.block, netease.block, standalone.screenName)
```

- `ContainerPage(id, title, slotCount)` 的 `id` 在资源包内唯一，用小写字母开头，只含小写字母、数字和下划线。工作区默认宽 162，按每行九格计算高度。`setSize(宽, 高)` 只设置工作区。经典界面总宽为 `Math.max(162, 宽) + 14`，总高为 `高 + 116`，下方保留居中的原版背包。
- `SlotGrid(起始槽号, 列数, 行数)` 从左到右逐行编号。`Slot(槽号)` 只画一格。每格默认 18 × 18。`setCellSize(边长)` 同时调整整组尺寸，`setGap(列间距, 行间距)` 省略第二项时两个方向使用相同间距。`setBackground(贴图)` 替换整组格底，贴图可以传路径或 [Texture](images.md#image)。
- 每个槽号必须出现一次。编译器按工作区内的实际位置检查重叠、越界、重复和缺号。不要隐藏槽位或让父控件裁掉它们，快捷转移仍可能向这些格子放入物品。

### 两种页面共用哪些组件

| 需要做什么 | 普通页面与原生容器的用法 |
|---|---|
| 给槽位分组、对齐 | 两者都可用 [Panel、Grid 和 Stack](elements.md#控件)，也可用 [Row 和 Column](layout.md#弹性布局)。用固定尺寸给槽位留足空间 |
| 放图文与说明 | 两者都可用[文字控件](text.md)、`Image`、静态 `ItemRenderer`。用 [Scroll](scroll.md) 滚动说明，用 [Draggable](dragging.md) 移动便签，给真实槽位留出独立区域 |
| 在当前界面切换内容 | 两者都可用 `local`、`ButtonStyle`、[Toggle 和 Tabs](tabs.md) 配合 `Link`。用 [Anim](animation.md) 播放装饰动画 |
| 显示进度 | 两者都可用 [ProgressBar](timers.md) 显示数值或本地表达式。原生容器没有表单的数据通道 |
| 显示每一格 | 原生容器用 `Slot`、`SlotGrid` 绑定库存。普通页面通过 `renderFormSlots` 换成 `ItemCell` 等控件 |
| 提交点击动作 | 在普通页面绑定 `Button` 或 `ItemCell`。原生容器编译时拒绝表单按钮和表单数据集合 |

### 容器里的本地开关和进度条

需要在容器里用 [`local()`](interaction.md) 时，用 `defineContainer` 编写页面函数。它返回一个 `ContainerPage`，沿用 `compileContainer` 和 `renderFormSlots`。已有的静态容器可以继续用 `new ContainerPage(...)`。

下面的按钮用来核对清单。点击后进度从四分之一变成满格，再点一次恢复。编译器把操作写成客户端开关和绑定，既不重开窗口，也不向服务端发送动作。

```js
import { Button, ButtonStyle, Label, Panel, ProgressBar, SlotGrid, compileContainer, defineContainer, local } from 'bedrock-cui'

const box = defineContainer({
    id: 'check_box', title: '材料核对', slotCount: 3,
    page(profile) {
        const checked = local(false)
        const button = new Button().setRect(86, 0, 74, 20).onClick(checked.toggle)
            .setStyle(new ButtonStyle({
                default: 'textures/ui/button_borderless_light',
                hover: 'textures/ui/button_borderless_lighthover',
                pressed: 'textures/ui/button_borderless_lightpressed',
            }))
        button.default.add(new Label('核对材料'))
        button.hover.add(new Label('核对材料'))
        button.pressed.add(new Label('已核对'))
        return new Panel().setSize(162, 40).add(
            new SlotGrid(0, 3, 1).setCellSize(profile === 'pocket' ? 26 : 18),
            button,
            new ProgressBar(checked.value.times(75).plus(25), 100).setRect(0, 31, 160, 6),
        )
    },
})
const bedrock = compileContainer(box, 'bedrock')
const netease = compileContainer(box, 'netease')
```

页面函数在构建时分别接收 `'classic'` 和 `'pocket'`。每次返回一个新建的、指定像素宽高的 `Panel`。两个平台共用这两个布局。开关和对应按钮写在同一个页面函数里。只在列表页使用的开关可以在 `Tabs` 的列表页函数里创建。

真实槽位必须始终可见。把 `Tabs`、可折叠内容、拖动和滚动区域放在槽位旁边。行列里的说明需要隐藏时，用固定尺寸的 `Panel` 包住说明，只切换里面的内容，避免挤动旁边的槽位。

这个清单只反映当前窗口的选择，重新打开会回到初值。原生容器不接收表单的 `props`、`Timer`、[Router](pages.md#写法) 或服务端按钮。需要合成、开工等业务操作时，仍须单独确认宿主提供的事件和数据来源。

运行 `node examples/native_container/build.mjs lab-local --local` 生成[分拣清单示例](../../examples/native_container/local.mjs)。它和其他试验台示例使用同一组包标识，每次只加载一套。

国际版 26.71 经典布局已实测。每勾选一项，进度条增加三分之一，取消时退回一格。切到“使用说明”再返回，勾选和进度保留。关窗重开后直接显示“核对清单”，进度归零，方块里的物品仍在原格。携带版和网易版只验证了编译结果。

### 读取真实槽位

`page(profile, slot)` 的第二个参数按工作区槽号取数据。两端共用这份声明。下面的 `Slot(0)` 负责存取，放大的工具图和耐久条只读这一格。

```js
import { ItemRenderer, Label, Panel, ProgressBar, Slot, compileContainer, defineContainer } from 'bedrock-cui'

const bench = defineContainer({
    id: 'tool_box', title: '工具检查', slotCount: 1,
    page(profile, slot) {
        const tool = slot(0)
        const wear = tool.durability
        return new Panel().setSize(162, 44).add(
            new Slot(0).setCellSize(profile === 'pocket' ? 28 : 22).setOffset(2, 8),
            new ItemRenderer(tool.item).setRect(36, 4, 36, 36),
            new Label(tool.countText).setRect(58, 29, 18, 11).setLayer(2),
            new Label('已选中').setRect(80, 5, 78, 12).setVisible(tool.selected),
            new ProgressBar(wear.value, wear.max).setRect(80, 23, 78, 6).setVisible(wear.visible),
        )
    },
})
const bed = compileContainer(bench, 'bedrock')
const net = compileContainer(bench, 'netease')
```

| 字段 | 适合用来做什么 |
|---|---|
| `slot(i).item` | 传给 `ItemRenderer` 或 `icon()` 显示原生物品外观。镜像不能接收拖放 |
| `slot(i).countText` | 显示原版数量文字。单件也可能没有文字，不能用来判断是否为空或结算物品 |
| `slot(i).selected` | 根据原生选中状态切换提示。它与鼠标悬停或点击事件含义不同 |
| `slot(i).durability`、`slot(i).storage` | 读取原版耐久条和储量条的 `visible`、`value`、`max`。没有读数时隐藏对应控件 |

物品预览和行内图标由原版渲染器按槽号直接读取。数量、耐久等读数共用该格的装饰层，只显示图标时不会生成装饰层。预览不额外占格，不创建背包副本，也不轮询脚本。工作区槽号从 0 到 `slotCount - 1`，不含玩家背包。只在当前布局里使用读数。把布局投影到普通页面时，请将依赖这些读数的说明区拆出来，改由页面数据供给。

可以把读数和 `local()` 组合，例如 `wear.visible.and(details.value)`。用 `Flow([wear.visible, bag.visible], { columns: 1 }, render)` 收起没有读数的说明行。真实槽位留在列表外。用 `new RichText({ when, then, else }, options)` 切换两段图文。两个分支都可以嵌入 `icon(tool.item)`。需要另外摆放关闭按钮时使用 `new Close()`，自行设置尺寸和外观。它沿用原版退出动作，保留原有关闭入口。

普通物品图标可以在编译时传入第四个参数，例如 `compileContainer(bench, 'bedrock', 'block', { items: { 'demo:chip': 'textures/demo/chip' } })`。要复用项目的方块材质，使用 `CuiApp.fromConfig(config).compileContainer(bench, 'bedrock')`，网易目标同理。生成的方块图标写在 `textures` 里，项目直接引用的贴图仍由项目提供。

运行 `node examples/native_container/build.mjs lab-inspect --inspect` 生成[工具检查台](../../examples/native_container/inspect.mjs)。在槽 9 依次放入两把磨损程度不同的铁镐和一叠钻石。放大图和行内图标会随物品一起切换。铁镐显示耐久条，钻石显示数量。用鼠标拿起整叠钻石后，两处图标和数量都会消失，放回后恢复。

把装有 16 颗钻石的收纳袋放入槽 9，储量条会填满四分之一。右键取出全部钻石，储量条随即隐藏，收纳袋图标仍然显示。

**验证范围**　国际版 26.71 经典布局已实测上述变化、提示切换和关闭动作。鼠标悬停时有原版高亮和物品说明，悬停和拿起物品时都没看到 `selected` 对应的“已选中工具格”。别用它判断玩家是否拿起了物品。选中提示仍需验证，以上结果也不涵盖携带版和网易版。

### 给携带版换一种排布

国际版和网易版共用一份布局。携带版默认把工作区等比缩放到背包右侧，过高时可滚动。`RichText` 里的行高和行内图标占位宽度由编译器保留，无需按平台调整。

自定义排版时，若父控件按内容（`%c` 或 `%cm`）计算宽度，请用逻辑像素指定子项宽度，避免父子互相依赖。高度同理。编译器只在按内容计算的方向保留子项的像素尺寸，另一个方向仍可随工作区缩放。

需要改变分组位置时，传入一个独立的 `Panel`，宽高用逻辑像素表示。下面把经典布局右边的大格移到携带版下方，仍然使用槽号 4。

```js
import { ContainerPage, Panel, Row, Slot, SlotGrid, compileContainer } from 'bedrock-cui'

const group = () => new SlotGrid(0, 2, 2).setCellSize(22).setGap(2)
const sample = () => new Slot(4).setCellSize(28)
const box = new ContainerPage('samples', '样本盒', 5).setSize(184, 54)
    .add(new Row().setRect(48, 4, 88, 46).setGap(14).add(group(), sample()))
    .setPocketLayout(new Panel().setSize(144, 94).add(
        group().setOffset(49, 4),
        sample().setOffset(58, 60),
    ))

const bedrock = compileContainer(box, 'bedrock')
const netease = compileContainer(box, 'netease')
```

## 在普通页面中复用布局

将「编写布局」里的 `page` 传给普通页面，在 `renderFormSlots((i, side, background) => …)` 里为每个槽号返回一个新控件。回调依次收到槽号、边长和可选的格底贴图。只需要槽号时仍可写 `i => …`。默认取经典布局，`page.renderFormSlots(render, 'pocket')` 取携带版布局。返回的面板可自行定位，原布局保持不变。

```js
// 接上例
import { Item, ItemCell, Page, defineUI, local } from 'bedrock-cui'

const picker = defineUI({
    id: 'cui_ui:picker',
    props: { cells: { type: Array, of: Item, max: page.slotCount } },
    page({ cells }) {
        const selected = local(0)
        return new Page().add(page.renderFormSlots((i, side) =>
            new ItemCell(cells[i], side).setSlotStyle(selected.is(i)).onClick(selected.select(i))
        ))
    },
})
```

默认选中第 0 格。点其他格只在客户端切换高亮，物品留在原位。要立即通知脚本，可声明 `actions: ['pick']`，从页面参数取出 `pick`，为每格返回 `new ItemCell(cells[i]).setSlotStyle().onClick(pick, i)`。国际版会提交这张表单。要等确认时才提交，见[选择后再提交](interaction.md#选择后再提交)。

在仓库根目录完成构建后，运行 `npm run example -- native_container` 或 `npm run example -- slot_gallery`。两个示例分别展示 15 格和 27 格。后者的游戏测试包仍会在专用世界中覆盖所有桌面木桶布局，木桶内的物品由游戏管理。

### 迁移旧实验代码

原来的 `page.renderSlots(render, profile)` 保留为兼容写法。做材料选单时只需改名为 `page.renderFormSlots(render, profile)`，回调和返回值不变。需要原生拖拽时，保留原始 `Slot` 和 `SlotGrid`，直接编译容器。将布局副本传给 `compileContainer` 会报错。

未发布的 `compileContainer(page, 'bedrock', 'form')` 已移除。保留原来的 `page`，改用上面的 `defineUI` 和 `renderFormSlots`。删除 `inventory`、`localSources`、`confirmSource` 选项，重新生成界面和脚本清单。旧的 `move` 事件不会自动产生。

需要先点来源再点目标时，可参考[四格示例](../../examples/form_slots/README.md)。该示例用普通的 `tap(i)` 动作，由项目脚本保存选择、校验请求并回传结果。实际操作库存时需要服务端核对玩家、会话、槽位和数量。

## 网易独立原生容器

1. 检查 `standalone.issues`，把 `files` 写到资源包，将路径追加到 `ui/_ui_defs.json` 的 `ui_defs`。独立画布有自己的命名空间，可以与同一页面的方块画布共存。它不生成 `block`。
2. 使用示例中的 `cuiLabScripts` 时，构建器把 `screenName` 和 `slotCount` 写进 `page.py`。服务端调用 `ticket = system.open(playerId)`，同一玩家已有请求或打开的画布时返回 `None`。客户端先登记请求编号，服务端再检查共享槽并调用 [OpenNeteaseContainer](https://github.com/MCNeteaseDevs/mc-netease-sdk/blob/main/1-ModAPI/接口/玩家/行为.md#openneteasecontainer)。
3. 返回成功只表示已发送打开请求。客户端匹配 [PushScreenEvent](https://github.com/MCNeteaseDevs/mc-netease-sdk/blob/main/1-ModAPI/事件/UI.md#pushscreenevent) 的 `screenDef` 后回报就绪。服务端按引擎提供的 `__id__`、请求编号和画布名匹配。示例等待 10 秒后放弃未就绪的请求。回执只标记界面状态，不能作为发放物品的依据。
4. 就绪后用 `system.read(playerId, ticket, i)` 读取物品和附加数据，空槽返回 `None`。需要放入服务端提供的新物品时，`system.put(playerId, ticket, i, item)` 只写空槽，检查返回值。失效请求和越界索引会报错。示例不会自动发放物品。

[网易 UI 槽](https://github.com/MCNeteaseDevs/netease-bedrock-wiki/blob/main/mcguide/20-玩法开发/15-自定义游戏内容/2-自定义方块/3-特殊方块/11-自定义容器.md)固定有 108 格。同一玩家的多个独立画布共享这些格子，`slotCount` 只规定本页使用的范围。示例发现任一格有遗留物就拒绝打开。不同模组仍须协调使用时间，尤其不要同时写同一玩家的共享槽。示例对工作区外的空槽放入请求设置取消，快捷转移仍需在目标客户端核对。

[读取和写入接口](https://github.com/MCNeteaseDevs/mc-netease-sdk/blob/main/1-ModAPI/接口/方块/容器.md#getplayeruiitem)都要传 `isNeteaseUI=True`。示例读取时带上 `getUserData=True`，写入时保留 `needBack=True`。SDK 文档列出第 50 号槽的写入限制，示例保守拒绝对它调用脚本写入。

示例使用 `isCloseReturnItem=True`。匹配的 `PopScreenEvent` 和玩家离开只释放会话，不另发一份物品，也不清空共享槽。不要取消关窗时的移除事件。关窗后若有残留，请先排查返还和其他界面的占用情况。不要把这套临时槽当作持久仓库。

## 接入已有方块

先选一个新的方块 ID 试装。如果已有脚本库存或拆除返还逻辑，迁移前先确定物品归属。原生容器和脚本各自保存、掉落同一批物品会造成重复。

1. 检查 `issues`。将 `block.description` 的字段合入 `minecraft:block.description`，把 `block.components` 合入 `minecraft:block.components`。保留其它属性，已有 `minecraft:block_entity` 时只合入其 `container` 字段。已有容器时先核对容量和存档。网易方块若已使用另一种 `base_block`，先查两者能否兼容。
2. 两端都按 `files` 的相对路径将 JSON 写入资源包，并将这些路径按顺序去重追加到 `ui/_ui_defs.json` 的 `ui_defs` 数组，保留原有条目。另按 `textures` 的相对路径写入 PNG 字节，进度条和纯色背景需要其中的白色贴图。PNG 不登记到 `ui_defs`。国际版只需要原版网格时可以跳过这一步。
3. 为方块添加本地化名称。国际版再为 `cui.container.<id>` 添加标题译文。标题可以按槽号顺序提示每组用途，例如「材料 9 格 · 中转 1 格 · 样本 5 格」。

| 目标 | 方块与界面入口 | 容量 |
|---|---|---|
| 国际版 26.70 起 | `minecraft:block_entity.container`，槽位集合为 `container_items` | 1–54 |
| 网易版 | `base_block` 为 `netease_container`，`netease:block_container.screen_name` 直接指定画布，槽位集合为 `netease_container` | 1–108 |

国际版资源包要保留 `ui/data_driven_container_screen.json` 这个文件名。界面先按容量筛选，再按方块配置中的标题键 `cui.container.<id>` 匹配页面。请保留这个键，在语言文件里写译文。两个方块同时共用容量和标题键时会显示同一张页面。不同模组请给页面 ID 加各自的前缀。

一个包有多个国际版容器时，从 `bedrock-cui` 导入 `mergeContainerFiles`，将各次编译的完整结果传给 `mergeContainerFiles(bench, box)`。用返回值完成第 2 步，避免逐页写入时覆盖共用入口。每个方块仍使用自己编译结果中的 `block`。从旧版升级时移除本项目旧的 `ui/cui_route_<id>.json` 登记。新增文件后若仍显示旧布局，完全退出游戏再启动。

国际版示例最低引擎为 26.70。根据[正式版更新记录](https://feedback.minecraft.net/hc/en-us/articles/50315932701837-Minecraft-Bedrock-Edition-26-70-Changelog)，Mojang 建议保留原生画布，对 `data_driven_container` 命名空间的修改没有向后兼容保证。升级游戏或叠加修改同一入口的资源包时，请重新核对布局和槽位。

## 加工期间锁住物品

用服务端的 `slots.setItemLocked(index, locked)` 锁住格子里**当前的物品**。锁定后玩家不能取走它。空格没有物品可锁，结果格上锁也会阻止正常领取。网易还要单独[限制漏斗](#限制漏斗)，否则底部漏斗能抽走带锁物品。

`compileContainer` 和 `app.compileContainer` 的方块产物都提供 `server` 字符串。需要物品锁时将它写入行为包，每种容量各用一个模块。运行上面的 `--channel` 示例会生成下面两个文件。示例不会自动修改玩家物品。

| 目标 | 行为包内文件 | 创建方式 |
|---|---|---|
| 国际版 | `scripts/cui_slots.js` | 传入方块的 `Container` |
| 网易版 | `cuiLabScripts/cui_slots.py` | 传入世界物品组件、方块坐标和维度编号 |

国际版在可写的服务端回调中取得方块库存。下面的 `block` 由项目按维度、坐标和方块 ID 核对过。

```js
import { BlockSlots } from './cui_slots.js'

const slots = new BlockSlots(block.getComponent('minecraft:inventory').container)
const changed = slots.setItemLocked(10, true)
```

网易版在同一脚本包里导入生成的模块，使用相同的槽号。

```python
import mod.server.extraServerApi as api
from .cui_slots import BlockSlots

items = api.GetEngineCompFactory().CreateItem(api.GetLevelId())
slots = BlockSlots(items, pos, dimension)
changed = slots.setItemLocked(10, True)
```

只有本次改动了锁才返回真。已经处于目标状态时返回假，跳过写入。槽号越界、容量不符、空槽、已有其他锁模式或写入回读失败时抛出异常。捕获异常后重新读取方块，确认锁定成功再开工。

任务只记录自己加过的锁。完成、取消和拆机前先核对方块和物品归属，再对这些物品调用 `slots.setItemLocked(10, false)`，Python 用 `False`。别把本来就锁住的物品一起解锁。关窗不代表任务结束，存档重载后也要按任务记录恢复。每次调用只处理一格，多格操作由项目协调。

网易 Mod PC 3.10.0.497243 单人实测，生成的模块能阻止 Shift 取出工具，同窗解锁后可取出，原有来源标记保留。国际版使用 [ContainerSlot.lockMode](https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/containerslot?view=minecraft-bedrock-stable#lockmode)，本次只做了离线验证。

## 限制漏斗

网易方块省略 `hopper` 时沿用游戏默认规则。要禁止进出，设置 `{input: false, output: false}`。只让上方漏斗向指定格子输入时，可以复用两端布局，单独给网易副本加规则。

```js
import { compileContainer, ContainerPage, SlotGrid } from 'bedrock-cui'

const page = new ContainerPage('sample_box', '样本盒', 3).add(new SlotGrid(0, 3, 1))
const bedrock = compileContainer(page, 'bedrock')
const netease = compileContainer(page.clone().setHopper({
    input: [{ face: 1, slots: [0, 1] }],
    output: false,
}), 'netease')
```

`defineContainer({ id, title, slotCount, hopper, page })` 也接受同一份规则。`input` 可用布尔值或非空列表，`face` 是游戏面编号 0–5，1 表示上面。每个面只写一次，槽号从 0 开始。空列表在引擎中可能放开限制，CUI 会拒绝编译。`output` 只控制底部能否漏出，不能按槽号筛选。详见[网易自定义容器](https://github.com/MCNeteaseDevs/netease-bedrock-wiki/blob/main/mcguide/20-玩法开发/15-自定义游戏内容/2-自定义方块/3-特殊方块/11-自定义容器.md)。

国际版[正式方块容器](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/blockreference/examples/blockcomponents/minecraftblock_block_entity?view=minecraft-bedrock-stable)未找到等价配置。传入漏斗规则时，国际版和网易独立容器会报错。上例国际版只共用排布，不保证阻止漏斗。

### 结果格只取不放

网易服务端 `PlayerTryPutCustomContainerItemServerEvent` 可以拒绝向空格放入物品。目标格已有同种物品时可能只发生 `TryAdd`，实测写入 `cancel` 仍会合堆。客户端限制可改善操作反馈，不能替代服务端权限。

拆分后给剩余产物更换批次标记，能在部分操作中阻止放回，但也会使分次领取的产物无法在背包里正常合堆。CUI 不会自动改写产物标签。要求严格只取且保留正常合堆时，请保留项目已有的服务端领取流程。

## 验证和限制

用八个相同物品测试。桌面端右键取半，放进槽号 14。关闭后读回背包和方块，分别应有四个。重新进档后移到槽号 9，再合回背包。再打开相邻的另一种容器，确认它仍使用自己的界面。

验证自定义画布时，切换到 Pocket 布局，确认左栏是物品栏，右栏能看见材料、中转、样本三个分区。若十五格连续平铺，即使存取成功也要判定自定义布局失败。将八个物品从背包依次移到中转单格、样本右下角、材料九宫格中心。每次从方块读回库存，槽号应依次为 9、14、4。全部取回并关窗后，背包应有八个，容器应为空。

国际版 26.71 在 PC 上用鼠标验证了两种布局。同容量、不同标题键的对照方块在两种布局下都保留原版网格。

- 经典布局已验证三个分区、分堆、跨区放置和合堆，保存重进后已从方块读回槽号 9 和 14 的数量。
- Pocket 布局左侧显示 36 格物品栏，右侧保留三个分区。将一颗钻石从材料中心经中转格移到样本右下角，关窗重开后仍在原位。经物品栏末格放回材料中心，再切回经典布局，位置和数量一致。本次按画面核对，未用脚本逐槽读回。

网易方块容器在 Mod PC 3.10.0.467018 已用鼠标验证桌面分堆、合堆、换槽、重进和 Pocket 三区换槽、取回。两端均未验证实体触屏。

`Slot` 只声明位置。输出限制、配方和多人结算由游戏与服务端实现。网易需要区分空槽放入、同物堆叠和快捷转移，见[物品事件](https://github.com/MCNeteaseDevs/mc-netease-sdk/blob/main/1-ModAPI/事件/物品.md)。独立原生容器仅做了离线模拟。实机需分别检查两种布局的打开、快捷转移、关窗返还、满背包和断线重进。
