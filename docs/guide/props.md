# 数据（props）

`props` 声明页面接收的数据，例如活动标题、报名状态。国际版通过 `open` 或 `patch` 传入值，网易通过 `SetCuiData` 或 `PatchCuiData` 传入值。省略的字段在首次显示时取默认值。

## 声明

使用类型自带的默认值时，直接写 `String`、`Number`、`Boolean` 或 `Item`。需要指定默认值时用完整声明。列表要写容量，国际版计时器要写初始状态。

```js
import { Item, Timer } from 'bedrock-cui'

const props = {
    greeting: { type: String, default: '欢迎光临' },                             // 文字
    count:    Number,                                                          // 数字，默认 0
    item:     { type: Item, default: { text: '钻石', icon: 'textures/items/diamond' } },   // 文字与图标
    vip:      Boolean,                                                         // 是否显示，默认 false
    goods:    { type: Array, of: Item, max: 3 },                                // 列表，最多 3 项，默认为空
    cooldown: { type: Timer, default: Timer.idle(10) },                         // 计时器（见「计时显示」）
}
```

| `type` | 数据 | 省略 `default` 时 |
|---|---|---|
| `String`、`Number` | 文字 | `''`、`0` |
| `Item` | 物品名、贴图路径、完整 `idAux` 或 `{ icon, text }` | `{ text: '' }` |
| `Boolean` | 是否显示 | `false` |
| `Array` | 列表。`of` 为每一项的类型（`String` 或 `Item`，缺省为 `String`），`max` 为最多的项数（必须写） | `[]` |
| `Timer` | [计时器](timers.md) | 必须写 |

默认值有两个用途：浏览器预览直接用它显示界面；游戏中脚本没有传入这一项时也使用它。

## 在页面中使用

页面函数从参数中解构需要的数据，用在控件上，控件按用途取值：

| 用法 | 取值 |
|---|---|
| `new Label(greeting)` | [显示文字](text.md#label) |
| `new Button().setVisible(joined.not())` | 布尔属性 `joined` 为假时显示，适合在报名成功后隐藏[按钮](logic.md#按钮与方法) |
| `new Image(item)` | [显示贴图](images.md#image)，适合裁剪和染色 |
| `new ItemRenderer(item)` | 随数据切换的物品外观或贴图 |
| `icon(item, 16)` | 在 `Text` 中预留 16 像素显示相同图标 |
| `new ItemCell(item)` | [物品图标和右下角文字](components/item-renderer.md#运行时切换图标) |
| `控件.setVisible(vip)` | 有值时显示 |

同一项数据可以用在多个控件上。下面用 `item` 同时显示物品的图标和名称，`vip` 决定是否显示「会员」：

```js preview=card 220x60
import { Anchor, Color, defineUI, Image, Item, Label, Page, Size } from 'bedrock-cui'

const INK = Color.hex('#3c2814')

const card = defineUI({
    id: 'cui_ui:card',
    props: {
        item: { type: Item, default: { text: '钻石', icon: 'textures/items/diamond' } },
        vip: { type: Boolean, default: true },
    },
    page({ item, vip }) {
        return new Page().setSize(200, 40).add(
            new Image('textures/ui/dialog_background_opaque').setSize(Size.full()),
            new Image(item).setSize(16, 16).setAnchor(Anchor.CENTER_LEFT).setOffset(10, 0),
            new Label(item).setColor(INK).setSize(100, 10).setAnchor(Anchor.CENTER_LEFT).setOffset(32, 0),
            new Label('§6会员').setSize(30, 10).setAnchor(Anchor.CENTER_RIGHT).setOffset(-10, 0).setVisible(vip),
        )
    },
})
```

「有值」的含义：值为 `false`、`null`、`undefined` 或空字符串时视为没有值，其他值都视为有值。

### 列表

页面中用 `列表[序号]` 读取第几项（从 0 开始），列表的长度为 `max`。脚本传入的项数少于 `max` 时，多出的位置没有值：

```js preview=list 200x80
import { Anchor, Color, defineUI, Image, Label, Page, Size } from 'bedrock-cui'

const list = defineUI({
    id: 'cui_ui:list',
    props: { goods: { type: Array, max: 3, default: ['苹果', '面包', '牛奶'] } },
    page({ goods }) {
        const box = new Page().setSize(180, 60)
        box.add(new Image('textures/ui/dialog_background_opaque').setSize(Size.full()))
        goods.forEach((g, i) => box.add(
            new Label(g).setColor(Color.hex('#3c2814')).setSize(160, 10).setAnchor(Anchor.TOP_LEFT).setOffset(10, 8 + i * 16),
        ))
        return box
    },
})
```

### 条件

`数据.contains(文字)` 表示数据的文字中包含某段文字，可以作为显示条件，例如 `rank.contains('VIP')`。更多运算见[表达式](bindings.md)。

## 值从哪里来

| 数据从哪里来 | 打开时 | 已打开后 |
|---|---|---|
| 国际版行为包 | `notice.open(player, { joined: false })` | 用 `notice.patch(player, { joined: true })` 更新指定字段 |
| 国际版持续变化的数据 | 把 [reactive 对象](interaction.md#脚本数据自动更新)传给 `open` | 修改返回的对象，如 `data.joined = true` |
| 网易客户端 | `self.SetCuiData({"joined": False})` | `self.PatchCuiData({"joined": True})` |

以上写法使用[活动公告](../../examples/notice_board/cui.config.mjs)的报名状态。国际版逻辑可以用 `this.joined` 读取当前值。网易项目在业务确认后更新当前画布。玩家点击提交时仍需检查真实数据。

## 页面也可以显示 state 与 computed

页面函数的参数中还有 state 与 computed 中的值，用法与 props 相同，例如[界面文件](screens.md)中的 `coinText`。它们的类型由初始值决定：`state()` 返回的初始值，以及 computed 用初始状态计算出的值。列表按初始长度分配位置，空列表预留一项。需要稳定显示多项数据时，可以改用声明了 `max` 的列表属性。

如果构建时无法计算某个 `computed`，框架会提示界面 id、字段名和原因，并按空文字继续构建。依赖玩家对象的计算应当为构建环境提供同类型的返回值。国际版表单收到的列表超出预留位置时，只显示能放下的项。每次打开界面，同一列表只提醒一次。

## 限制

- **显示数据的控件需要像素尺寸**（例如 `setSize(120, 10)`）。数据经由服务端表单的按钮传递，读取按钮数据的方式要求像素尺寸。缺少时静态检查报错。
- **内容和显示条件可以分别读取一个字段**。例如 `new Label(title).setSize(120, 12).setVisible(ready)`。国际版编译器会把独立的显示条件放到外层，保留文字的位置和尺寸。单个表达式仍只能读取一个表单数据槽。若需要同时判断两个字段，可以在脚本里先算出一个布尔值。
- **页面中使用了没有定义的名字时，构建报错**，例如把 `greeting` 写成 `greting`。
- **运算只有整数**。`数据.number` 把文字转为数字（见[表达式](bindings.md)），但除法与小数都得到整数（真机）。
