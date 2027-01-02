# 网易 ModSDK 界面

两端共用页面时，保留同一个 `defineUI`，用 [CuiApp.fromConfig(config).compileNetease()](project.md#选择构建入口) 生成画布和 Python 绑定。网易客户端通过 `SetCuiData` 初始化数据，用 `OnAction` 接收点击，用 `PatchCuiData` 合并变化的字段。

已有 Sapdon 项目见[登记网易画布](sapdon.md#登记网易画布)。需要真实拖放时，选择[独立原生容器](container.md#网易独立原生容器)或[方块容器](container.md#接入已有方块)。普通画布的物品格只能点选。

## 两端怎么选

独立页面可以直接打开，不需要绑定方块或实体。先决定哪些操作留在当前界面，再选择数据来源。

| 需求 | 国际版 JSON UI 表单 | 网易 ModSDK 画布 |
|---|---|---|
| 展开说明、选择材料 | 两端都用 [local](interaction.md#本地开关)，点击时留在当前页面 | 同左 |
| 切换已加载的页面 | [Tabs 和 Link](tabs.md) 在客户端切换 | 同左 |
| 确认操作 | `actions` 转给 `screen.on`，提交表单 | `OnAction` 收到动作名和参数，画布保持打开 |
| 更新库存或进度 | `screen.patch` 合并属性，按 [updates 策略](interaction.md#脚本数据自动更新) 在下次显示或替换表单时生效 | `PatchCuiData` 合并字段，原画布读取新值 |
| 文字中显示物品 | 固定位置用 [Text 和 icon](text.md#文字中的图标)，脚本动态排版用 `RichText` | 共用 `Text` 和 `icon(item)`，用属性更新图标 |
| 保留翻页历史 | [Router 和 Back](pages.md#写法) 由脚本处理 | 在客户端代码中保存历史，通过属性控制显示 |
| 适配携带版 | 表单编译 `page` | 可另写 [pocket](#两种布局共用数据和动作)，预览可切换布局 |

共用的[进度条](timers.md)写成 `new ProgressBar(amount, capacity)`。两端从相同的数值计算千分比。国际版的 `Timer`、脚本信号和生命周期留在行为包中。网易端可在收到世界数据后调用 `PatchCuiData`。

## 和国际版共用页面

在 `props` 中声明数据，在 `actions` 中列出页面可以发出的动作。同一个 `page` 函数负责布局、取值和按钮参数。下面的例子用两格显示物品数量。点第二格时，两端都收到 `pick` 和索引 `1`。

```js
import { Grid, Item, ItemCell, Page, defineConfig, defineUI } from 'bedrock-cui'
import { CuiApp } from 'bedrock-cui/node'

const materials = defineUI({
    id: 'cui_ui:materials',
    props: { cells: { type: Array, of: Item, max: 2 } },
    actions: ['pick'],
    page: ({ cells, pick }) => new Page().setSize(100, 60).add(
        new Grid(2).setGap(4).setSize(76, 36).add(
            cells.map((cell, i) => new ItemCell(cell, 36).onClick(pick, i)),
        ),
    ),
})
const config = defineConfig({
    namespace: 'lab',
    screens: [materials],
    netease: { scriptDir: 'demo/client' },
})
const app = CuiApp.fromConfig(config)
const international = app.compile()
const netease = app.compileNetease()
```

两个编译方法只在构建时调用。国际版按[脚本运行时](runtime.md)接入表单，用 `materials.on('pick', handler)` 接收玩家和槽号。网易把 `netease.ui` 和 `netease.textures` 写进资源包，把 `netease.python` 写进行为包，并把界面路径合入 `ui/_ui_defs.json`。

上例生成 `demo/client/materials.py`。手写的客户端类从中导入 `CuiScreen`，在 `OnAction(self, name, args)` 里检查 `name == 'pick'`，用 `args[0]` 取得槽号。客户端类的注册方法见[让客户端提供数据](#让客户端提供数据)。涉及真实库存时，服务端需要重新核对玩家、目标和槽号。

| 共用数据 | 写法 |
|---|---|
| 文字、数字 | `new Label(title)` 显示文字。数值比较用 `selected.number.eq(i)` |
| 可见性 | `setVisible(enabled)` 控制显示，`setEnabled(enabled)` 控制点击。零是有效数字，空字符串、假和空值表示缺失 |
| 物品 | `{ text: '3', icon: 'textures/items/apple' }`。物品格用 `ItemCell`，单独显示用 `ItemRenderer` |
| 列表 | 指定 `max`。数组用空值保留空位，索引从 0 开始。国际版可以为内容和显示条件分别绑定一个[数据槽](props.md#限制) |
| 动作 | `onClick(pick, i)` 的附加参数在构建时确定，必须能写成 JSON。关闭用 `new Close()` |

共用页面支持 `String`、`Number`、`Boolean`、`Item` 和定长上限的 `Array`。网易编译器会拒绝需要执行 JavaScript 的 `state`、`computed`、`methods`、生命周期和服务端 `Router`。需要这些能力时，把状态和动作处理留在各端的运行时代码中。原来的 `compileNeteaseScreen(namespace, build)` 继续支持网易原生网格与字段绑定。

### 按名称显示附加包物品

`new ItemRenderer('demo:core')` 在页面中独立显示物品。`icon('demo:core', 16)` 让同一件物品出现在 `Text` 的文字中。生成的绑定按名称从客户端取当前物品编号，同一画布复用查询结果。先在附加包里注册物品，无需在 `SetCuiData` 中重复传入固定名称的编号。共用页面的国际版配置见[显示附加包里的物品](components/item-renderer.md#显示附加包里的物品)。

运行时更换物品时，把 `Item` 属性交给 `new ItemRenderer(material)` 和 `icon(material, 16)`。调用 `self.SetCuiData({'material': {'icon': 'demo:core', 'text': '3'}})` 可同时更新图标和数量。完整页面见[运行时切换图标](components/item-renderer.md#运行时切换图标)。

## 两种布局共用数据和动作

在 `defineUI` 里用 `page` 写经典版布局，用 `pocket` 写携带版布局。下面两格在经典版中各占 22 像素，在携带版中各占 34 像素。即使第一格为空，点击第二格仍会发出 `pick(1)`。

```js
import { Grid, Item, ItemCell, Page, ProgressBar, defineUI } from 'bedrock-cui'
import { compileNeteaseScreen } from 'bedrock-cui/netease'

const layout = side => ({ cells, amount, pick }) => new Page().setSize(96, 56).add(
    new Grid(2).setGap(4).setRect(8, 4, 80, side).add(
        cells.map((item, i) => new ItemCell(item, side).setName('cell' + i).onClick(pick, i)),
    ),
    new ProgressBar(amount, 8).setRect(8, 44, 80, 6),
)
const tray = defineUI({
    id: 'cui_ui:tray',
    props: { cells: { type: Array, of: Item, max: 2 }, amount: { type: Number, default: 3 } },
    actions: ['pick'],
    page: layout(22),
    pocket: layout(34),
})
const result = compileNeteaseScreen(tray)
```

网易端生成一份 JSON UI 和一份 Python 绑定，游戏通过 `$pocket_screen` 选择布局。国际版表单用 `page`。两种布局可以调换按钮和进度条的位置。编译器按动作名和参数匹配按钮，按数值来源和上限匹配进度条。把第二格移到第一排时，仍要传原来的 `pick(1)`。字段绑定、动作参数或进度计算不一致时会报错。动作不匹配时，错误里会列出相应的参数和控件路径。用 `setName()` 给按钮命名，方便定位。

已有工程可以继续使用 [netease.pocket](sapdon.md#登记网易画布)。同一界面只选一种携带版声明方式。

在源码仓库根目录运行 `npm run example -- shared_page`。打开浏览器预览，切换布局，试着把 `amount` 从 3 改成 6 并应用。进度条将从八分之三变为四分之三。点击空的第二格，日志中会出现 `pick(1)`。

仓库的[共用材料页](../../examples/shared_page/cui.config.mjs)有四格，下面的两个接入文件都按已用格数显示进度。

- 国际版调用 [openMaterials](../../examples/shared_page/bedrock.mjs)，拿到 `reactive` 对象。收到确认后修改 `data.cells`，进度由 `amount` 的读取方法计算。
- 网易把 [MaterialPanel.py](../../examples/shared_page/MaterialPanel.py) 放在生成的 `demo/client/materials.py` 旁。用 `demo.client.MaterialPanel.MaterialPanel` 注册客户端类，界面名取生成模块的 `SCREEN_DEF`。点第二格后标题显示“槽号 1”。收到确认后调用 `view.show_cells(cells)`，传入含空位的完整列表。

这两个文件只演示显示数据。网页预览使用页面默认值，可以修改 `amount` 和 `capacity`。游戏接入示例会将上限设为 4，按实际占用格数计算进度。

## 编写画布

需要直接操作网易的字段、集合和按钮时，可以用 `bedrock-cui/netease` 单独编译。下面演示材料网格。点击“换一批”更新文字和数量，点击“关闭”返回游戏。把代码保存为源码仓库中的 `examples/materials.mjs`，在仓库根目录执行 `node examples/materials.mjs`。

`compileNeteaseScreen` 的第一个参数是独立的 UI 命名空间。第二个参数是创建控件树的函数。布局、文字样式和表达式沿用 CUI 的写法。

```js
import { Label, Panel } from 'bedrock-cui'
import { compileNeteaseScreen } from 'bedrock-cui/netease'

const ui = compileNeteaseScreen('lab_demo', ({ field, grid, button }) =>
    new Panel().setSize(180, 110).add(
        new Label(field('title')).setSize(160, 12).setOffset(0, -42),
        grid('materials', 3, 2, row =>
            new Label(row('amount')).setSize(32, 12).setAlign('center')
        ).setSize(108, 40),
        button('change').setSize(70, 18).setOffset(-40, 38).add(new Label('换一批')),
        button('close').setSize(70, 18).setOffset(40, 38).add(new Label('关闭')),
    )
)
for (const issue of ui.issues) {
    if (issue.level === 'error') throw new Error(issue.path + ' ' + issue.message)
}
console.log(ui.screenDef, ui.resourcePath)
```

控制台应显示 `lab_demo.main ui/lab_demo.json`。编译只返回内容，交给项目决定写入位置。

| 返回值 | 怎么用 |
|---|---|
| `ui.json` | 用 `JSON.stringify(ui.json, null, 2)` 写到资源包的 `ui/lab_demo.json` |
| `ui.resourcePath` | 追加到资源包 `ui/_ui_defs.json` 的 `ui_defs` 数组，保留已有条目 |
| `ui.python` | 按 UTF-8 写到客户端脚本包的 `CuiGenerated.py`。每个界面各用一个模块，业务代码放在子类中 |
| `ui.screenDef` | `RegisterUI` 使用的画布全名，生成的 Python 模块也导出了 `SCREEN_DEF` |
| `ui.issues` | 控件及绑定的检查结果，含路径和原因 |

## 让客户端提供数据

在同目录新建 `Materials.py`。示例在 `Create` 里显示第一批材料，在 `OnAction` 里切换数据。生成的 `CuiScreen` 已经处理 `close`。使用 `PushScreen` 打开的界面按 `PopScreen` 关闭。

```python
# -*- coding: utf-8 -*-
from .CuiGenerated import CuiScreen


class Materials(CuiScreen):
    def Create(self):
        self.batch = 0
        self.RefreshBatch()

    def RefreshBatch(self):
        amounts = ([3, 2, 1], [7, 4, 3, 2, 1])[self.batch]
        self.SetCuiData(
            {'title': '材料 %d' % (self.batch + 1)},
            {'materials': [{'amount': str(n)} for n in amounts]}
        )

    def OnAction(self, name, args):
        if name == 'change':
            self.batch = 1 - self.batch
            self.RefreshBatch()
```

假设客户端脚本包名为 `labScripts`。在客户端 `UiInitFinished` 回调中调用一次 `register`，需要打开时再调用 `show`。

```python
import mod.client.extraClientApi as clientApi
from .CuiGenerated import SCREEN_DEF


def register():
    return clientApi.RegisterUI('lab', 'materials', 'labScripts.Materials.Materials', SCREEN_DEF)


def show():
    return clientApi.PushScreen('lab', 'materials', {})
```

## 绑定规则

| 页面写法 | 客户端读取位置 |
|---|---|
| `field('title')` | `SetCuiData` 第一个字典的 `title` |
| `grid('materials', 3, 2, row => …)` | 第二个字典的 `materials` 列表，从索引 0 开始，最多显示 6 项 |
| `row('amount')` | 当前列表项的 `amount`，仅在该网格的模板内有效 |
| `button('change')` | 返回标准 `Button`。松开按钮时触发 `OnAction('change', args)` |
| `button('close')` | 内置关闭动作，也供返回键映射使用 |

字段类型可用 `string`（默认）、`bool`、`int`、`float`。例如 `panel.setVisible(field('ready', 'bool'))`。缺失的字段分别读作空字符串、假、0、0.0。把数量显示为文字时，先在客户端转为字符串。传给 `SetCuiData` 的每个字典会整体替换对应数据，省略的字典保持不变。缺少列表项时隐藏多余的格子。要保留一个空槽，请提供一个空字典占位。

只改几个字段时，用 `self.PatchCuiData({'title': '新的标题'})`，没有传入的字段会保留。`rows` 同样按组名合并。更新某个列表或组时传入完整的新列表。使用 [Flow](components/grid.md#跳过空项) 的列表会在数据变化后重新计算位置。国际版的 `RichText` 依赖行为包脚本排版，跨端页面请使用 `Text` 和 `icon(属性)`。

命名空间、集合、字段和动作使用字母、数字和下划线，首字符不能是数字。相同字段重复使用只生成一个回调。同名字段类型不一致或把集合字段用于另一个网格时，编译会报告错误。

网易会高频调用 `ViewBinder` 读取界面数据。让服务端校验物品操作，客户端收到结果后调用 `SetCuiData`。不要在取值回调里读写背包、结算配方或发送网络请求。详见网易的[UI 数据绑定](https://github.com/MCNeteaseDevs/netease-bedrock-wiki/blob/main/mcguide/18-%E7%95%8C%E9%9D%A2%E4%B8%8E%E4%BA%A4%E4%BA%92/70-UI%E6%95%B0%E6%8D%AE%E7%BB%91%E5%AE%9A.md)和[按钮映射及画布说明](https://github.com/MCNeteaseDevs/netease-bedrock-wiki/blob/main/mcguide/18-%E7%95%8C%E9%9D%A2%E4%B8%8E%E4%BA%A4%E4%BA%92/30-UI%E8%AF%B4%E6%98%8E%E6%96%87%E6%A1%A3.md)。
