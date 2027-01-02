# 界面文件

普通页面用 `defineUI` 声明。先写 `props` 和 `actions`，再让 `page` 把它们绑定到控件。小示例可以直接写在 `cui.config.mjs` 里，项目变大后把页面拆到 `ui/名字.screen.mjs`，配置文件只负责[登记](project.md)。

在 `defineUI` 中直接写 `page({ title, buy }) { … }` 时，支持 TypeScript 的编辑器可以根据 `props`、`state`、`computed`、`methods` 和 `actions` 提示字段。列表在页面中是占位值数组，方法和动作是交给 `onClick` 的引用。另写的[携带版页面](netease.md#两种布局共用数据和动作)使用相同的参数。

## 选择编译目标

`CuiApp.fromConfig(config)` 和 `app.addScreen(screen)` 先登记页面。调用编译方法时，CUI 才执行所选目标的页面函数。每次构建都应返回新的组件树，避免在页面函数里登记事件、扣除物品或启动计时任务。

| 编译方法 | 执行的布局 | 点击 `actions` 中的 `pick` 后 |
|---|---|---|
| `app.compile()` | 国际版表单使用 `page` | 行为包用 `screen.on('pick', handler)` 接收 |
| `app.compileNetease()` | 网易画布使用 `page` 和可选的 `pocket` | 客户端用 `OnAction` 接收，再由项目决定是否通知服务端 |

两端共用页面时，把数据写进 `props`，把需要提交的动作写进 `actions`。同名动作无需再写进 `methods`。两端都可以用 [local](interaction.md#本地开关) 处理当前窗口内的选择。完整示例见[共用材料页](../../examples/shared_page/cui.config.mjs)。

## 文件的结构

下面的国际版商店演示 JS 状态和方法。点击“购买”只改变演示数字。实际交易由项目校验库存、余额与发放结果。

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
        buy() { if (this.coins > 0) this.coins-- },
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

在仓库根目录运行 `npm run example -- notice_board`，点击“查看行程”和“返回简介”可以在当前页面切换。点击“报名”才会发出 `join`。项目脚本确认报名后传入 `joined: true`，按钮所在的位置会显示“已报名”。国际版在表单重新显示时生效，网易可以更新当前画布。

## 页面相当于模板

页面与逻辑写在同一个文件中，但运行的时间与地点不同：

| | 页面（`page` 与其中的页面函数） | 逻辑（`state`、`computed`、`methods`、生命周期） |
|---|---|---|
| 何时运行 | 每次编译相应布局时 | 国际版构建时读取初始状态和计算示例值，玩家打开界面后按操作更新 |
| 在哪里运行 | 构建工具（Node.js）中；结果编译为 JSON UI，由游戏客户端显示 | 行为包脚本中 |
| 能做什么 | 搭建组件树，指定数据显示在哪里、按钮调用哪个方法 | 修改状态、计算显示的值、调用游戏的脚本 API |

页面函数中的循环和条件决定组件树的结构。游戏客户端按[表达式](bindings.md)计算可见性和显示内容。页面参数里的 `coinText` 和 `item` 是数据占位，不能直接用 JavaScript 的 `if` 判断玩家当前的数据。国际版可在 `computed` 中计算，双端共用时由项目算好后通过 `props` 传入。

## 在逻辑中使用游戏的脚本 API

界面文件在构建时也会被 Node.js 导入。避免在文件开头导入 `@minecraft/server`。国际版的 `methods` 可以从 `this.player` 读取当前玩家，通过 `this.mc` 访问游戏脚本模块。例如，将上例的 `buy` 换成下面的方法，就能给玩家发送一条消息。

```js
// 接上例，替换 methods
methods: {
    buy() {
        this.player.sendMessage('已收到购买请求')
    },
},
```

需要两端共用购买入口时，把 `buy` 声明在 `actions` 中，删除同名的 `methods.buy`，把余额显示值改由 `props` 传入。项目按[编译目标](#选择编译目标)处理购买请求。

## 登记界面

把上面的 `shop` 保存为 `ui/shop.screen.mjs`，在 `cui.config.mjs` 中导入并加入 `screens`。具体写法见[登记界面](quick-start.md#登记界面)。原生工作区单独登记在 [containers](project.md#把两种页面登记在一起)。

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
| `shop.patch(玩家, props, options?)` | [合并已打开页面的数据](logic.md#更新显示)，关闭时返回 `false` |
| `shop.nextTick(玩家, 回调)` | [本轮更新处理完后回调一次](interaction.md#更新后执行一次)，关窗取消 |
| `shop.close(玩家)` | 关闭玩家的这个界面，之后调用 `onClose()` |
| `shop.isOpen(玩家)` | 玩家是否打开着这个界面 |

用打开页面的那个对象调用 `patch`、`isOpen`、`nextTick` 和 `close`。两个 `defineUI` 对象即使共用一个 ID 和同一份清单，也不能互相操作对方的页面。复用同一对象时，业务脚本仍须在异步回包后核对会话，避免把旧结果写到重新打开的页面。

玩家正打开着另一个界面时，`open()` 的效果取决于调用的时机：

- 在按钮的方法中调用另一个界面的 `open(this.player)`：玩家点击时表单已经关闭，原来的界面随之关闭（调用它的 `onClose()`），显示新的界面。从一个界面跳到另一个界面用这种方式。
- 在其他时候调用（例如物品的使用事件中）：不会生效，玩家看到的仍是原来的界面。需要换成另一个界面时，先调用原来界面的 `close(玩家)`。

## 在浏览器中

- `bedrock-cui dev` 与手册网站上的预览都运行界面的逻辑：点击按钮调用方法，状态变化后重新显示，页面跳转、定时器照常工作。
- 浏览器中没有游戏：`this.mc` 与 `this.player` 是模拟对象，对它们的调用、发出的事件与聊天消息都写进日志，不产生实际效果。
