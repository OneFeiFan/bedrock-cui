# 本地交互和数据更新

做一个材料目录时，玩家可以连续点选材料、展开说明，最后才确认使用哪一种。前两步让客户端直接处理，确认时再把槽号交给世界脚本。整个过程都不需要绑定实体。

| 需要的效果 | 写法 | 国际版打开后的行为 |
|---|---|---|
| 展开说明、在几个选项间切换 | `local` 和 `setVisible` | 客户端立即切换，不提交表单 |
| 多页内容切换 | [Tabs](tabs.md) | 客户端切换 |
| 可预计的进度变化 | [Timer 和 ProgressBar](timers.md) | 客户端从给定进度开始播放动画 |
| 自由布局里显示背包数据 | `defineUI` 和 `signal` | 脚本跟踪变化，按页面策略决定何时替换表单 |

例如，玩家打开目录时带入一页材料的名称、图标和数量。点选材料时，客户端切换已经收到的内容。若另一位玩家随后取走了材料，脚本可以立即得知库存变化，但这张国际版表单要等下次显示才能呈现新数量。确认消耗时，仍要用世界里的最新库存判断能否执行。

## 本地开关

在页面函数里调用 `local(false)`，把它的 `toggle` 传给按钮。点击后，所有使用 `open.value` 的控件跟着变化。这个值是 JSON UI 表达式，取反写成 `open.value.not()`。JS 的 `if` 只在构建页面时执行。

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
            ...parts.map((part, i) => new Panel().setSize(96, 20).setOffset(0, 16)
                .setVisible(picked.is(i)).add(
                    new Button().setSize(96, 20).setVisible(part).onClick(choose, i)
                        .add(new Label('确认第 ' + (i + 1) + ' 项')),
                )),
        )
    },
})
```

选择物品只改变客户端开关，脚本读不到这个开关。上例为每个槽号准备了一个确认按钮，只有选中的非空项显示按钮。点击确认时，国际版的 `materials.on('choose', (player, i) => …)` 收到原下标，网易通过 `OnAction` 收到同一动作。脚本应按玩家打开时的槽号对应关系查找物品，并在操作前核对当前物品、数量和权限。

在仓库的 `examples/local_catalog` 目录运行 `node ../../bin/bedrock-cui.mjs dev`，可以试用材料目录。切换材料、展开说明时观察右侧的表单数据，只有确认才会调用 `choose`。本地开关在重新打开时恢复初值。开关按钮的 `pressed` 外观用作选中态。

## 脚本数据自动更新

把 `signal` 直接传给 `open` 或 `patch`，也可以在 `computed` 中读取信号的 `value`。脚本只订阅生成表单时用到的信号。切换数据来源会更新订阅，关闭界面时取消订阅。

```js
import { Label, Page, defineUI, signal } from 'bedrock-cui'

export const progress = defineUI({
    id: 'cui_ui:progress',
    props: { count: { type: Number } },
    computed: { description() { return '已收集 ' + this.count + ' 个材料' } },
    page: ({ description }) => new Page().add(new Label(description).setSize(140, 12)),
})

export function showProgress(player) {
    const count = signal(0)
    progress.open(player, { count })
    return amount => { count.value += amount }
}
```

把 `showProgress(player)` 返回的函数交给收集材料的逻辑调用。每个玩家单独创建信号，避免共用库存。列表变化时给 `value` 赋新数组。信号不会自行监听世界事件，脚本仍需在事件发生时写入最新数据。

国际版自定义 JSON UI 使用 `ActionFormData`。已经打开的原生表单不能直接写入新值。在 `defineUI` 中用 `updates` 选择后台数据变化时的策略。

- `'interaction'` 会合并更新，等下一次提交给脚本的点击或显式调用 `this.refresh()` 再显示。客户端切换开关不会提交。使用 `local` 的界面默认采用此策略。
- `'auto'` 会在表单输出变化时替换原生表单。没有使用 `local` 的界面默认采用此策略。需要尽快显示后台变化时可以显式选用。

两种策略都允许网页预览原位更新。需要临时推迟一次更新时见 [patch](logic.md#更新显示)。网易独立画布由客户端调用 [PatchCuiData](netease.md)，JS 信号不会跨端同步。

## 联动资源和包体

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

国际版项目可以在 `defineConfig` 中设置 `compact: true`，让完全相同的控件定义共用 JSON UI 模板。默认关闭。它减少重复的 JSON，控件实例数和贴图数量保持不变。衡量下载大小时应比较压缩后的包。
