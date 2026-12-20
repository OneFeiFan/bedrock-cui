# 网易 ModSDK 界面

使用源码中的 `bedrock-cui/netease`，可以把 CUI 控件树编译成网易客户端能打开的画布。下面的例子显示一行状态、一个材料网格和两个按钮。点击“换一批”后，在原界面刷新文字和数量。点击“关闭”返回游戏。

这个入口还没有发布到 npm。在源码目录安装锁定依赖并执行 `npm run build`。可以把下面的代码保存为源码仓库里的 `examples/materials.mjs`，再运行 `node examples/materials.mjs`。在其他项目中使用时，让项目依赖这份本地构建。

两个版本共用一个页面时，直接传入 [defineUI 的结果](#和国际版共用页面)。只有网易端需要原生集合时，可以用下面的独立画布入口。

使用 SAPDon 的工程可以通过 [useSapdon 登记网易画布](sapdon.md#登记网易画布)，和物品、方块一次构建。只需生成多个页面及其 Python 绑定时，使用同一份配置调用 `CuiApp.fromConfig(config).compileNetease()`。

想让玩家分堆、合堆和使用真实背包时，用[原生方块容器](container.md)。独立画布适合按钮与数据显示。

## 编写画布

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

命名空间、集合、字段和动作使用字母、数字和下划线，首字符不能是数字。相同字段重复使用只生成一个回调。同名字段类型不一致或把集合字段用于另一个网格时，编译会报告错误。

网易会高频调用 `ViewBinder` 读取界面数据。让服务端校验物品操作，客户端收到结果后调用 `SetCuiData`。不要在取值回调里读写背包、结算配方或发送网络请求。详见网易的[UI 数据绑定](https://github.com/MCNeteaseDevs/netease-bedrock-wiki/blob/main/mcguide/18-%E7%95%8C%E9%9D%A2%E4%B8%8E%E4%BA%A4%E4%BA%92/70-UI%E6%95%B0%E6%8D%AE%E7%BB%91%E5%AE%9A.md)和[按钮映射及画布说明](https://github.com/MCNeteaseDevs/netease-bedrock-wiki/blob/main/mcguide/18-%E7%95%8C%E9%9D%A2%E4%B8%8E%E4%BA%A4%E4%BA%92/30-UI%E8%AF%B4%E6%98%8E%E6%96%87%E6%A1%A3.md)。

## 和国际版共用页面

在 `props` 中声明数据，在 `actions` 中列出页面可以发出的动作。同一个 `page` 函数负责布局、取值和按钮参数。下面的例子用两格显示物品数量。点第二格时，两端都收到 `pick` 和索引 `1`。

```js
import { Button, Image, Item, Label, Page, defineUI } from 'bedrock-cui'
import { CuiApp } from 'bedrock-cui/node'
import { compileNeteaseScreen } from 'bedrock-cui/netease'

const materials = defineUI({
    id: 'cui_ui:materials',
    props: { cells: { type: Array, of: Item, max: 2 } },
    actions: ['pick'],
    page: ({ cells, pick }) => new Page().setSize(100, 60).add(
        ...cells.map((cell, i) =>
            new Button().setSize(36, 36).setOffset(i * 40 - 20, 0).onClick(pick, i).add(
                new Image(cell.icon).setVisible(cell.present).setSize(16, 16),
                new Label(cell).setOffset(10, 10).setSize(12, 10),
            )),
    ),
})
const international = new CuiApp('lab').addScreen(materials).compile()
const netease = compileNeteaseScreen(materials)
```

两个编译入口只在构建时使用。国际版按[脚本运行时](./runtime.md)接入表单。将页面定义单独导出，行为包用 `materials.on('pick', (player, index) => …)` 接收动作。调用 `materials.open(player, {cells})` 打开界面，数据变化后再次调用即可刷新。

网易端按上文写入 `netease.json` 和 `netease.python` 并注册画布。客户端收到快照后调用 `self.SetCuiData({'cells': cells})`。在 `OnAction(self, name, args)` 里检查 `name == 'pick'`，用 `args[0]` 取得槽号。两端都由服务端复查玩家、目标库存和槽号，再把更新后的快照发回界面。

| 共用数据 | 写法 |
|---|---|
| 文字、数字 | `new Label(title)` 显示文字。数值比较用 `selected.number.eq(i)` |
| 可见性 | `enabled.present` 控制显示。零是有效数字，空字符串、假和空值表示缺失 |
| 物品 | `{text: '3', icon: 'textures/items/apple'}`。用 `cell.icon` 取图标 |
| 列表 | 指定 `max`。数组用空值保留空位，索引从 0 开始。一个国际版控件只能绑定一个数据槽，第二个值交给外层控件 |
| 动作 | `onClick(pick, i)` 的附加参数在构建时确定，必须能写成 JSON。关闭用 `new Close()` |

共用页面支持 `String`、`Number`、`Boolean`、`Item` 和定长上限的 `Array`。网易编译器会拒绝需要执行 JavaScript 的 `state`、`computed`、`methods`、生命周期及路由。需要这些能力时，把状态和动作处理留在各端的运行时代码中。原来的 `compileNeteaseScreen(namespace, build)` 继续支持网易原生网格与字段绑定。
