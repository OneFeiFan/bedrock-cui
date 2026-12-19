# 网易 ModSDK 界面

使用源码中的 `bedrock-cui/netease`，可以把 CUI 控件树编译成网易客户端能打开的画布。下面的例子显示一行状态、一个材料网格和两个按钮。点击“换一批”后，在原界面刷新文字和数量。点击“关闭”返回游戏。

这个入口还没有发布到 npm。在源码目录安装锁定依赖并执行 `npm run build`。可以把下面的代码保存为源码仓库里的 `examples/materials.mjs`，再运行 `node examples/materials.mjs`。在其他项目中使用时，让项目依赖这份本地构建。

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

两端可以共用接收文字、按钮和数据表达式的布局函数。国际版用 `defineUI` 和 `new Button().onClick(method)`，网易端把 `field` 和 `button` 的结果传给同一个布局。国际版的服务端表单、方法和路由依赖脚本运行时，网易端不会把它们翻译成 Python。独立画布检测到表单按钮或表单数据源时会在 `issues` 中指出位置。

网易 Mod PC 已通过独立画布、字符串、集合索引、布尔可见性、按钮刷新和关闭的实机验证。返回键映射仅做了生成结果检查。真实库存交互、移动设备和多人同步需在各自的模组里验收。
