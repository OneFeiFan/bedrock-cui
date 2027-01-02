# ItemRenderer

在[原生容器](../container.md#读取真实槽位)中，用 `new ItemRenderer(slot(0).item)` 显示第 0 格的只读镜像。实际取放仍在 `Slot(0)` 上完成。

`ItemRenderer` 让游戏按物品栏里的样子绘制物品。可以单独放在 `Page`、`Panel`、`Row` 和 `Grid` 中，也可以放在按钮里。页面无需绑定机器、方块坐标或背包槽位。

```js preview=card 170x64
import { Align, Button, ItemRenderer, Justify, Label, Row } from 'bedrock-cui'

const card = new Row().setSize(144, 44).setGap(8)
    .setAlign(Align.CENTER).setJustify(Justify.CENTER).add(
        new Button().setSize(40, 40).add(
            new ItemRenderer('minecraft:crafting_table').setSize(32, 32),
        ),
        new Label('工作台'),
    )
```

原生绘制使用 `inventory_item_renderer`。物品显示成立体方块还是平面图标，由游戏及资源包决定。网页预览能显示项目配置的贴图和方块图标，只有数字编号时用立方体占位。这个控件没有模型旋转、镜头或库存操作。

## 选择物品

构造函数和 `setItem()` 接受以下输入。

| 输入 | 适用场景 |
|---|---|
| 物品标识符 | [附加包物品](#显示附加包里的物品)使用自己的命名空间。内置名称有 `minecraft:crafting_table`、`minecraft:chest`、`minecraft:furnace`、`minecraft:stonecutter_block` 和 `minecraft:grass_block`。 |
| 完整的 `idAux` | 传入目标版本的 32 位有符号整数，包含物品编号和附加值。 |
| 贴图 | 传入以 `textures/` 开头的路径或 `Texture`。需要裁剪、染色时用 `Image`。 |
| 页面数据 | 用 `Item` 接收可切换的图标和数量。只传完整的 `idAux` 时可用 `Number`。 |

内置名称对应的数值也要在目标游戏版本核对。需要显示自定义贴图、数量或空格子时，见 [ItemCell](button.md#物品按钮)。

## 运行时切换图标

将同一个属性交给 `ItemRenderer`、`icon()` 和 `ItemCell`。更新一次数据，左边的大图、配方文字中的图标和右边的物品按钮会一起变化。

```js
import { Item, ItemCell, ItemRenderer, Page, Text, defineUI, icon } from 'bedrock-cui'

export const materialPage = defineUI({
    id: 'cui_ui:material',
    props: { material: { type: Item, default: 'minecraft:chest' } },
    actions: ['pick'],
    page: ({ material, pick }) => new Page().setSize(194, 56).add(
        new ItemRenderer(material).setRect(8, 8, 40, 40),
        new Text(`材料 ${icon(material, 16)}`, 88).setRect(58, 20, 88, 16),
        new ItemCell(material, 26).setRect(160, 15, 26, 26).onClick(pick),
    ),
})
```

国际版在行为包脚本里调用 `materialPage.open(player, { material: { icon: 'demo:core', text: '3' } })`。一次更新可以用 `materialPage.patch(player, { material })`。持续变化的数据可以在打开时传入 [reactive 对象](../interaction.md#脚本数据自动更新)，随后修改 `data.material`。下表给出可以直接传给 `material` 的值。

| 传入的值 | 显示结果 |
|---|---|
| `'demo:core'` | 用下文 `items` 中配置的方块图标。 |
| `{ icon: 'textures/items/diamond', text: '3' }` | 三处都显示钻石，物品按钮的右下角显示 3。 |
| `'minecraft:chest'` 或 `3538944` | 游戏按原生编号绘制箱子。 |
| `null` | 清空图标和数量，保留行内位置和物品按钮的点击区域。 |

网易使用 `self.SetCuiData({'material': {'icon': 'demo:core', 'text': '3'}})`。客户端按名称查询当前加载的物品。两端的列表都可以用 `{ type: Array, of: Item, max: 4 }` 声明，在页面中使用 `icon(materials[i])`。

国际版也可以把 `state` 和 `computed` 的值交给这三个控件。需要在多种外观之间切换时，用带 `icon` 的对象作为初始值。纯数字初始值沿用原生编号绑定。混合图标会多占一个表单按钮来传编号，同一份数据在多处使用只分配一次。

在仓库根目录运行 `npm run example -- dynamic_icons`。点击「切换材料」或右上角的物品格，可以依次看到能量核心、闪电、箱子、芯片和空位。

## 显示附加包里的物品

如果其他附加包已经提供可用贴图，可以按需传路径或使用 [resolveItem](../interaction.md#联动资源和包体)。

在控件和文字里写同一个物品标识符。下面的页面展示一块能量核心，下方的配方以图标表示核心和闪电。源码仓库的 `examples/item_icons` 自带示例贴图。在仓库根目录运行 `npm run example -- item_icons` 即可预览。

```js
import { Column, ItemRenderer, Page, Text, defineConfig, defineUI, icon } from 'bedrock-cui'

const recipe = defineUI({
    id: 'cui_ui:recipe',
    page: () => new Page().add(
        new Column().setSize(180, 60).setGap(6).add(
            new ItemRenderer('demo:core').setSize(32, 32),
            new Text(`需要 ${icon('demo:core', 16)} × 1 和 ${icon('demo:spark')} × 2`, 180),
        ),
    ),
})

export default defineConfig({
    namespace: 'recipe',
    screens: [recipe],
    textures: ['res'],
    items: {
        'demo:core': { block: 'textures/blocks/core' },
        'demo:spark': 'textures/items/spark',
    },
})
```

**网易独立画布**使用客户端已注册的物品。生成的 Python 绑定在当前画布第一次用到名称时调用 `GetItemBasicInfo`，取出 `id_aux` 交给游戏绘制。只编译网易画布时可以省略 `items`。物品与方块的注册仍由附加包负责。

**国际版表单**用 `items` 指定外观。上例从 `res/textures/blocks/core.png` 生成立体图标，闪电使用资源包里的 `textures/items/spark.png`。同一个名称可在多个页面和配方中复用。新增或调换附加包可能让原来的编号指向别的物品，建议优先选贴图或面材质。

| `items` 中的值 | 适用场景 |
|---|---|
| `'textures/items/spark'` | 已有成品图标，允许透明背景。原图需随资源包加载。 |
| `{ block: 'textures/blocks/core' }` | 完整立方体，三个面使用同一张材质。 |
| `{ block: { top, left, right } }` | 三个面分别指定贴图路径，按画面里的顶面、左面、右面排列。 |
| 整数 | 已在当前版本和附加包组合下核对过的完整 `idAux`，由游戏原生绘制。 |

用 `block` 时，每张面材质都要是正方形、不透明的 PNG，图案铺满整面。把带透明边框的物品图标当作面材质会在棱边露出背景，编译器会指出有问题的文件。半透明方块和异形模型可直接指定成品图标。

生成的立体图标是 64 × 64 PNG，水平旋转 45°、俯视 30°，左右保留透明边以保持方块比例。控件宽高相等时可以按原比例显示。光照和视角可能与物品栏略有差异。独立调用 `CuiApp.compile()` 时，将返回的 `glyphs` 中的文件按相对路径写入资源包。`useSapdon()` 会一起写出这些文件。国际版遇到没有内置编号也没有配置外观的名称时，写在页面里的固定名称会在编译时报错。运行时才传入的名称会留空图标，保留数量，并在本次打开期间对该字段提示一次。

## 给物品加上点击动作

点击交给外层 `Button` 处理。下面的页面把点击交给 `pick(0)`，物品可通过 `block` 属性更换。

```js
import { Button, ItemRenderer, Page, defineUI } from 'bedrock-cui'

const gallery = defineUI({
    id: 'cui_ui:gallery',
    props: { block: { type: Number, default: 3801088 } },
    actions: ['pick'],
    page: ({ block, pick }) => new Page().add(
        new Button().setSize(40, 40).onClick(pick, 0).add(
            new ItemRenderer(block).setSize(32, 32),
        ),
    ),
})
```

在仓库根目录运行 `npm run example -- layout_gallery`。示例把五个方块排成两行，点击卡片可在预览日志中查看传给 `pick` 的方块名。

## API

<!-- api: ItemRenderer -->
**创建**

- `new ItemRenderer(item: RenderItem)`

**属性**

| 属性 | 设置方法 | 类型 | 说明 |
|---|---|---|---|
| `item` | `setItem(value: RenderItem)` | `RenderItem` | 物品标识符、贴图、完整 idAux 或随页面数据切换的图标 |

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->
