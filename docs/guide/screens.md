# 界面文件

一个界面写在一个文件里，通常命名为 `ui/名字.screen.mjs`。文件用 `defineUI({ … })` 定义界面：数据、逻辑，以及界面的根页面。本节介绍文件的整体结构；各部分的写法见[数据（props）](props.md)、[逻辑](logic.md)、[页面](pages.md)和「搭建界面」一章。

在 `defineUI` 中直接写 `page({ title, buy }) { … }` 时，支持 TypeScript 的编辑器可以根据 `props`、`state`、`computed`、`methods` 和 `actions` 提示字段。列表在页面中是占位值数组，方法和动作是交给 `onClick` 的引用。另写的[携带版页面](netease.md#两种布局共用数据和动作)使用相同的参数。

## 文件的结构

下面是一个商店界面：显示金币与一件物品，点击「购买」时金币减少。

```js preview=shop 240x140
// ui/shop.screen.mjs
import { Anchor, Button, Close, Color, Image, Item, Label, Page, Size, Texture, defineUI } from 'bedrock-cui'

const INK = Color.hex('#3c2814')

// 根页面：页面函数，返回一个 Page
function ShopPage({ coinText, item, buy }) {
    const buyButton = new Button().onClick(buy).setSize(60, 18).setAnchor(Anchor.BOTTOM_RIGHT).setOffset(-10, -10)
    buyButton.default.add(new Image(Texture.SOLID).setColor(Color.hex('#5b8c3a')).setSize(Size.full()), new Label('购买'))
    buyButton.hover.add(new Image(Texture.SOLID).setColor(Color.hex('#7cb34f')).setSize(Size.full()), new Label('§e购买'))

    return new Page().setSize(220, 120).add(
        new Image('textures/ui/dialog_background_opaque').setSize(Size.full()),
        new Label(coinText).setColor(INK).setSize(180, 10).setAnchor(Anchor.TOP_LEFT).setOffset(12, 10),
        new Image(item).setSize(16, 16).setAnchor(Anchor.TOP_LEFT).setOffset(12, 34),
        new Label(item).setColor(INK).setSize(120, 10).setAnchor(Anchor.TOP_LEFT).setOffset(34, 38),
        buyButton,
        new Close().setSize(12, 12).setAnchor(Anchor.TOP_RIGHT).setOffset(-6, 6).add(new Label('§4x')),
    )
}

const shop = defineUI({
    id: 'cui_ui:shop',

    // ———— 数据：行为包脚本打开界面时传入的值，以及默认值 ————
    props: {
        item: { type: Item, default: { text: '钻石', icon: 'textures/items/diamond' } },
    },

    // ———— 逻辑：在游戏中运行 ————
    state() {
        return { coins: 10 }
    },
    computed: {
        coinText() { return `金币：${this.coins}` },
    },
    methods: {
        buy() { this.coins -= 1 },
    },

    // ———— 根页面 ————
    page: ShopPage,
})
export default shop
```

- `id`：界面 id，以 `cui_ui:` 开头（见[工作原理](how-it-works.md)）。
- `props` 声明外部传入的数据，简单类型可以省略默认值，见[数据（props）](props.md)。
- `state()`、`computed`、`methods`：逻辑。状态、由状态计算的值、点击时调用的方法，见[逻辑](logic.md)。
- `page`：根页面函数，返回一个 `Page`。

## 页面函数

两端共用的页面函数接收 `props` 和 `actions` 中声明的字段。把数据交给控件，把动作交给 `new Button().onClick(动作)`。国际版还可以读取 `state`、`computed` 和 `methods` 中的字段。

`props`、`state`、`computed`、`methods` 和 `actions` 中的名称不能重复。请避开 `player`、`mc`、`close`、`refresh`、`nextTick`、`emit`、`setInterval`、`setTimeout`、`then` 和 `toJSON`。例如玩家昵称可以写成 `playerName`。

页面由元素组成。除了[搭建界面](elements.md)一章中的控件，界面文件还用到下面这些元素：

| 元素 | 作用 |
|---|---|
| `Page` | 一页内容 |
| `Button().onClick(方法, …参数)` | 点击时调用方法（见[逻辑](logic.md)） |
| `Close()` | 关闭界面 |
| `Router({ 名称: 页面函数 })` | 一组子页面，由服务端切换（见[页面](pages.md)） |
| `Tabs({ 名称: 页面函数 })` | 一组子页面，由客户端切换（见[选项卡](tabs.md)） |
| `Link(名称)`、`Back()`、`Prev()`、`Next()` | 跳转：到某一页、返回、上一页、下一页 |

把重复内容抽成普通函数。下面的公告页自己显示标题，把其余数据和动作交给 `details`。函数可以返回一组控件，`add()` 会按顺序接收。

```js
import { Button, Label, Page, defineUI } from 'bedrock-cui'

function details({ steps, hint, showHint, join }) {
    return [
        steps.map((step, i) => new Label(step).setRect(8, 24 + i * 14, 164, 12)),
        new Label(hint).setRect(8, 54, 164, 12).setVisible(showHint),
        new Button().setRect(8, 72, 80, 20).onClick(join).add('报名'),
    ]
}

export const notice = defineUI({
    id: 'cui_ui:notice',
    props: {
        title: String, hint: String, showHint: Boolean,
        steps: { type: Array, max: 2 },
    },
    actions: ['join'],
    page({ title, ...info }) {
        return new Page().setSize(180, 100).add(
            new Label(title).setRect(8, 6, 164, 12),
            details(info),
        )
    },
})
```

`...info` 会读取其余所有字段。国际版按读取的字段分配表单数据槽。页面有长列表时，按需解构要交给子组件的字段，可以省下未使用的槽位。

完整示例在仓库的 `examples/notice_board`。进入该目录运行 `node ../../bin/bedrock-cui.mjs dev`，点击“查看行程”和“返回简介”可以在当前页面切换。点击“报名”才会发出 `join`。项目脚本确认报名后传入 `joined: true`，按钮所在的位置会显示“已报名”。国际版在表单重新显示时生效，网易可以更新当前画布。

## 页面相当于模板

页面与逻辑写在同一个文件中，但运行的时间与地点不同：

| | 页面（`page` 与其中的页面函数） | 逻辑（`state`、`computed`、`methods`、生命周期） |
|---|---|---|
| 何时运行 | 构建时运行一次 | 游戏运行时 |
| 在哪里运行 | 构建工具（Node.js）中；结果编译为 JSON UI，由游戏客户端显示 | 行为包脚本中 |
| 能做什么 | 搭建组件树，指定数据显示在哪里、按钮调用哪个方法 | 修改状态、计算显示的值、调用游戏的脚本 API |

页面相当于 Vue 的模板：它描述界面的结构，以及数据显示的位置。页面函数中写的循环、条件、函数，只在构建时运行一次，用来生成结构；游戏运行时不执行这些代码。运行时由游戏客户端计算的，只有[表达式](bindings.md)（整数运算、比较、包含、与或非）。因此页面函数拿到的 `coinText`、`item` 并不是值，而是「这项数据」的占位：它们可以显示在控件上、作为显示条件，但不能在页面函数中用 JavaScript 判断它们的内容。需要根据数据计算的，写在逻辑的 `computed` 中。

## 在逻辑中使用游戏的脚本 API

界面文件在构建时会被 Node.js 导入，所以文件开头不能导入游戏的脚本模块（`@minecraft/server`）。逻辑中用 `this.mc` 代替它，`this.player` 是打开界面的玩家：

```js
methods: {
    buy() {
        this.coins -= 1
        const bag = this.player.getComponent('minecraft:inventory').container
        bag.addItem(new this.mc.ItemStack('minecraft:diamond', 1))
    },
},
```

## 登记界面

界面要在项目配置 `cui.config.mjs` 的 `screens` 中登记，预览和构建才会包含它：

```js
// cui.config.mjs
import { defineConfig } from 'bedrock-cui'
import shop from './ui/shop.screen.mjs'

export default defineConfig({
    namespace: 'shop',
    screens: [shop],
    textures: ['res'],
})
```

## 在脚本中打开

行为包脚本导入构建生成的 `cui.generated.js` 之后，界面的 `open()` 即可使用：

```js
// scripts/index.js
import { world } from '@minecraft/server'
import './cui.generated.js'
import shop from '../ui/shop.screen.mjs'

world.afterEvents.itemUse.subscribe((e) => {
    if (e.itemStack.typeId === 'minecraft:emerald') shop.open(e.source)
})
```

| 方法 | 作用 |
|---|---|
| `shop.open(玩家, props)` | 为玩家打开界面。`props` 可省略，没有传入的项取默认值。界面已经打开时，合并新的值并更新显示 |
| `shop.close(玩家)` | 关闭玩家的这个界面，之后调用 `onClose()` |
| `shop.isOpen(玩家)` | 玩家是否打开着这个界面 |

用打开页面的那个对象调用 `patch`、`isOpen`、`nextTick` 和 `close`。两个 `defineUI` 对象即使共用一个 ID 和同一份清单，也不能互相操作对方的页面。复用同一对象时，业务脚本仍须在异步回包后核对会话，避免把旧结果写到重新打开的页面。

玩家正打开着另一个界面时，`open()` 的效果取决于调用的时机：

- 在按钮的方法中调用另一个界面的 `open(this.player)`：玩家点击时表单已经关闭，原来的界面随之关闭（调用它的 `onClose()`），显示新的界面。从一个界面跳到另一个界面用这种方式。
- 在其他时候调用（例如物品的使用事件中）：不会生效，玩家看到的仍是原来的界面。需要换成另一个界面时，先调用原来界面的 `close(玩家)`。

## 在浏览器中

- `bedrock-cui dev` 与手册网站上的预览都运行界面的逻辑：点击按钮调用方法，状态变化后重新显示，页面跳转、定时器照常工作。
- 浏览器中没有游戏：`this.mc` 与 `this.player` 是模拟对象，对它们的调用、发出的事件与聊天消息都写进日志，不产生实际效果。
