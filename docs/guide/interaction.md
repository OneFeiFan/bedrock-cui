# 本地交互和数据更新

做一个材料目录时，玩家可以连续点选材料、展开说明，最后才确认使用哪一种。前两步让客户端直接处理，确认时再把槽号交给世界脚本。整个过程都不需要绑定实体。

| 需要的效果 | 写法 | 国际版打开后的行为 |
|---|---|---|
| 展开说明、在几个选项间切换 | `local` 和 `setVisible` | 客户端立即切换，不提交表单 |
| 多页内容切换 | [Tabs](tabs.md) | 客户端切换 |
| 可预计的进度变化 | [Timer 和 ProgressBar](timers.md) | 客户端从给定进度开始播放动画 |
| 自由布局里显示背包数据 | `defineUI` 和 `reactive` | 脚本跟踪变化，按页面策略决定何时替换表单 |

例如，玩家打开目录时带入一页材料的名称、图标和数量。点选材料时，客户端切换已经收到的内容。若另一位玩家随后取走了材料，脚本可以立即得知库存变化，但这张国际版表单要等下次显示才能呈现新数量。确认消耗时，仍要用世界里的最新库存判断能否执行。

## 拖动控件还是移动物品

先看松开鼠标后需要改变什么。即使画面上都是物品图标，移动一张卡片、为过滤器选一种材料、把一组物品放入背包，也需要不同的处理方式。

| 操作 | CUI 提供的能力 | 谁更新数据 |
|---|---|---|
| 拖动卡片或平移画布 | [Draggable](dragging.md) 带着子控件一起移动 | 客户端记录显示位置 |
| 为过滤器选择物品 | 用 [ItemCell](components/button.md#点选来源和目标) 点选来源和目标 | 页面提交选择，业务脚本保存过滤条件，背包数量不变 |
| 从背包向机器放入物品 | [原生容器](container.md) 提供槽位，支持拖动、分堆和合堆 | 游戏引擎处理库存操作 |

`Draggable` 目前只处理位移。把图标拖到另一个控件上，框架不会自动识别落点或传递数据。

已有 `ContainerPage` 时，用 [`renderFormSlots`](container.md#在普通页面中复用布局) 在普通页面复用布局和槽号。表单只处理声明的按钮动作。需要按来源和目标更新数据时，项目脚本负责校验请求和返回结果。

## 本地开关

在页面函数里调用 `local(false)`，把它的 `toggle` 传给按钮。点击后，所有使用 `open.value` 的控件跟着变化。这个值是 JSON UI 表达式，取反写成 `open.value.not()`。JS 的 `if` 只在构建页面时执行。

原生容器在 `defineContainer` 的页面函数中使用相同的写法。可用它切换说明、勾选清单和更新[本地进度条](container.md#容器里的本地开关和进度条)。

```js
import { Button, Label, Page, Panel, defineUI, local } from 'bedrock-cui'

function disclosure(content) {
    const open = local(false)
    return new Panel().setSize(120, 46).add(
        new Button().setRect(0, 0, 120, 18).onClick(open.toggle).add(
            new Label('展开').setVisible(open.value.not()),
            new Label('收起').setVisible(open.value),
        ),
        new Panel().setRect(0, 22, 120, 24).setVisible(open.value).add(content),
    )
}

export const help = defineUI({
    id: 'cui_ui:help',
    page: () => new Page().add(disclosure(new Label('每次消耗两个材料'))),
})
```

`disclosure` 是一个普通 JS 函数。每次调用都有自己的开关。把一段文字、图片或整组控件作为参数传入，就能替换展开的内容。可复用的外观可以同样作为参数传入，见 [ButtonStyle](components/button.md#复用按钮背景)。

## 选择后再提交

`local(0)` 创建初始选中第 0 项的单选组。选项也可以用字符串，例如 `local('tools')`。同一组选项的类型要一致。每个值都需要一个对应的按钮，包括初始值。

```js
import { Button, Flow, Item, ItemCell, Label, Page, Panel, defineUI, local } from 'bedrock-cui'

export const materials = defineUI({
    id: 'cui_ui:materials',
    props: { parts: { type: Array, of: Item, max: 4 } },
    actions: ['choose'],
    page({ parts, choose }) {
        const picked = local(0)
        return new Page().setSize(140, 64).add(
            new Flow(parts, { columns: 4, gap: 4 }, (part, i) =>
                new ItemCell(part, 24).onClick(picked.select(i)),
            ).setOffset(0, -16),
            parts.map((part, i) => new Panel().setSize(96, 20).setOffset(0, 16)
                .setVisible(picked.is(i)).add(
                    new Button().setSize(96, 20).setVisible(part).onClick(choose, i)
                        .add(new Label('确认第 ' + (i + 1) + ' 项')),
                )),
        )
    },
})
```

选择物品只改变客户端开关，脚本读不到这个开关。上例为每个槽号准备了一个确认按钮，只有选中的非空项显示按钮。点击确认时，国际版的 `materials.on('choose', (player, i) => …)` 收到原下标，网易通过 `OnAction` 收到同一动作。脚本应按玩家打开时的槽号对应关系查找物品，并在操作前核对当前物品、数量和权限。

在仓库根目录运行 `npm run example -- local_catalog`，可以试用材料目录。目录用 [Grid](elements.md#控件) 固定四个格子，`examples/live_recipe` 用 `Flow` 让筛选后的材料向前补位。切换材料、展开说明时观察右侧的表单数据，只有确认才会调用 `choose`。本地开关在重新打开时恢复初值。开关会把 `pressed` 外观用作选中态。示例里的 `switchButton` 留空这一态，让按钮在鼠标移开后恢复普通底色。

## 脚本数据自动更新

界面自己维护的计数、列表和开关，直接放进 [state()](logic.md)。在方法里写 `this.count++` 或 `this.cells.push(item)` 就能触发更新。

当数据由界面外的 JS 管理时，用 `reactive()` 创建普通对象，直接交给 `open`。下面的收集页每次收到材料时只改一个字段。

```js
import { Label, Page, defineUI, reactive } from 'bedrock-cui'

export const progress = defineUI({
    id: 'cui_ui:progress',
    props: { count: { type: Number } },
    computed: { description() { return '已收集 ' + this.count + ' 个材料' } },
    page: ({ description }) => new Page().add(new Label(description).setSize(140, 12)),
})

export function showProgress(player) {
    const data = reactive({ count: 0 })
    progress.open(player, data)
    return data
}
```

保存 `const data = showProgress(player)` 的返回值。每次脚本确认收集成功后执行 `data.count++`。世界事件仍由项目监听。每位玩家各建一份数据，关窗时 CUI 会取消该页面的订阅。

[材料页](../../examples/shared_page/bedrock.mjs)还演示了数组和派生值。执行 `data.cells.push({ text: '3', icon: 'textures/items/apple' })` 后，格子和按已用格数计算的进度条一起更新。已有物品可直接写 `data.cells[0].text = '4'`。列表仍受页面声明的 `max` 限制。

- 保留 `reactive()` 返回的对象。用 `{ ...data }` 展开或取出单个数字再传给 `open`，后续的字段赋值就不会传过去。类实例和冻结对象内部的变化也不会被跟踪。
- 用 `progress.patch(player, { count: 10 })` 会接管 `count`，之后修改旧对象的 `count` 不再生效。其他字段仍保持原有绑定。传入新的响应式对象也可以切换数据来源。
- 只共享一个独立值时，可以传入 `signal(0)`，用 `count.value++` 更新。跨页面复用计算结果时用 `computed()`。需要让多次写入一起生效时用 `batch(() => { ... })`，先计算派生值，再通知页面。

### 页面何时显示新值

国际版自定义 JSON UI 使用 `ActionFormData`。已经打开的原生表单不能直接写入新值。在 `defineUI` 中用 `updates` 选择后台数据变化时的策略。

- `'interaction'` 会合并更新，等下一次提交给脚本的点击或显式调用 `this.refresh()` 再显示。客户端切换开关不会提交。使用 `local` 的界面默认采用此策略。
- `'auto'` 会在表单输出变化时替换原生表单。没有使用 `local` 的界面默认采用此策略。需要尽快显示后台变化时可以显式选用。

两种策略都允许网页预览原位更新。需要临时推迟一次更新时见 [patch](logic.md#更新显示)。网易独立画布由客户端调用 [PatchCuiData](netease.md)，JS 对象和信号不会自动同步到 Python。原生容器用 [slot(i)](container.md#读取真实槽位) 读取引擎提供的数据。

## 更新后执行一次

在页面方法中调用 `this.nextTick(fn)`，在页面外调用 `screen.nextTick(player, fn)`。CUI 等本轮动作、异步事件处理和合并更新结束后，再安排一次回调。下面沿用上例的 `progress`。

```js
function reportProgress(player, count) {
    progress.patch(player, { count })
    return progress.nextTick(player, () => {
        console.log('本轮进度更新已处理', count)
    })
}
```

界面未打开时返回 `false`，登记成功时返回 `true`。回调执行前关窗会取消它，重新打开也不会补执行。登记回调不会触发刷新，也不会提前显示 `'interaction'` 或 `defer` 暂存的数据。

国际版脚本在本轮处理结束后用 `system.runTimeout(fn, 1)` 调度。如果本轮重开了表单，回调在发出显示请求后执行，无法据此判断客户端是否已绘制完成。网页预览用 `requestAnimationFrame` 在下一帧绘制前回调。选中本地开关不会调用脚本，选中效果直接用开关状态控制。

## 联动资源和包体

把图标放进配方文字时，先用 [icon](text.md#文字中的图标) 确定显示位置，再选择下面的数据来源。

用 [Flow](components/grid.md#跳过空项) 限制同屏槽位数，打开时才传入本页物品。目录有几百种材料时，按同屏容量创建控件即可。列表补位不会自动减少已编译的槽位上限。

其他附加包已经提供贴图时，可以直接传 `{ icon: 'textures/other/gear', text: '3' }`。如果只有名称，国际版动态物品还可以用 `resolveItem` 查询项目收到的外观表。

```js
import { Item, ItemRenderer, Page, defineUI, signal } from 'bedrock-cui'

const icons = signal(new Map())

export function receiveIcons(entries) {
    icons.value = new Map(entries)
}

export const detail = defineUI({
    id: 'cui_ui:detail',
    props: { part: { type: Item } },
    resolveItem(name) { return icons.value.get(name) },
    page: ({ part }) => new Page().add(new ItemRenderer(part).setSize(32, 32)),
})

receiveIcons([['other:gear', 'textures/other/gear']])
```

解析顺序为 `config.items`、`resolveItem(name)`、内置映射。查询函数同步返回贴图路径、已核对的整型编号或 `undefined`。各附加包自行约定如何交换数据，资源包需要已经加载。CUI 不会发现其他行为包的脚本变量，也不会复制对方的贴图。写死在控件里的物品名仍需在构建时解析。

国际版项目可以在 `defineConfig` 中设置 `compact: true`，让相同的控件定义和表单网格外框共用 JSON UI 模板。每个格子仍保留各自的索引和绑定。默认关闭。它减少重复的 JSON，控件实例数和贴图数量保持不变。衡量下载大小时应比较压缩后的包。
