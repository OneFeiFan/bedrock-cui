# Grid

用 `new Grid(列数)` 按内容补行，用 `new Grid(列数, 行数)` 指定行列数。网格把可用宽高等分给各列和各行。子控件可以占满格子，也可以保留自己的尺寸和锚点。

## 自动补行和跨格

工作台占左侧两列和两行，右边两项各占一格。网格宽高随父面板改变，列间距和行间距保持 4 像素和 2 像素。

```js preview=card 180x96
import { Color, Grid, Image, Label, Panel, Size, Texture } from 'bedrock-cui'

const tile = (title, color) => new Panel().add(
    new Image(Texture.SOLID).setSize(Size.full()).setColor(Color.hex(color)),
    new Label(title),
)
const card = new Panel().setSize(152, 76).add(
    new Grid(3).setSize(Size.full()).setGap(4, 2).add(
        tile('工作台', '#256456').setGridSpan(2, 2),
        tile('熔炉', '#284658'),
        tile('箱子', '#284658'),
    ),
)
```

- `setGap(列间距, 行间距)` 用像素设置间距。只填一个值时，横纵间距相同。`setPadding()` 设置外圈留白。
- `子控件.setGridSpan(列数, 行数)` 设置跨度，省略行数时占一行。跨格后中间的间距也归该控件使用。
- `子控件.setGridPos(列, 行)` 从 0 开始计数。自动排布会先留出指定的位置，再按添加顺序从左往右逐行放置其余控件。位置重叠、超出列数或固定行数不足时会报告错误。
- 补行会重新均分高度。需要列表随内容增高时，可以用 `grid.dims[1]` 读取行数，按行高和间距设好总高度，再放进 [Scroll](scroll.md)。

## 固定行列的原生网格

同时给出列数和行数，且没有设置间距、内边距或跨度时，CUI 仍输出原生 `grid`。网易的集合模板也使用这种结构，留白放在模板内部。使用自动补行、间距或跨格时，CUI 会生成按百分比定位的面板。

```js preview=card 160x80
import { Grid, Image, Panel, Size } from 'bedrock-cui'

const grid = new Grid(3, 2).setSize(108, 48)
for (let i = 0; i < 6; i++) {
    grid.add(new Image('textures/items/diamond').setSize(16, 16).setGridPos(i % 3, Math.floor(i / 3)))
}
const card = new Panel().setSize(130, 60).add(new Image('textures/ui/dialog_background_opaque').setSize(Size.full()), grid)
```

## 跳过空项

背包按槽号留空时用 `Grid`。要把搜索结果、材料或奖励排紧，用 `Flow`。它按列表顺序跳过空项，排满一行后自动换行。下面的第一个格子显示箱子，第二个格子显示工作台。点击工作台会把原下标 `2` 传给 `pick`。

```js
import { Flow, Item, ItemCell, Page, defineUI } from 'bedrock-cui'

const rewards = defineUI({
    id: 'cui_ui:rewards',
    props: { items: { type: Array, of: Item, max: 6,
        default: ['minecraft:chest', null, 'minecraft:crafting_table'] } },
    actions: ['pick'],
    page: ({ items, pick }) => new Page().add(
        new Flow(items, { columns: 3, gap: 4, lineGap: 2 }, (item, i) =>
            new ItemCell(item, 24).onClick(pick, i)),
    ),
})
```

- 回调在构建时为每个位置创建一个控件。每项的像素宽高要相同。把完整列表传给 `Flow`，需要过滤的项在数据中用 `null` 表示。
- `columns` 是列数，设为 1 可得到竖向列表。`gap` 默认为 0，`lineGap` 默认沿用 `gap`。外框按最大项数预留，后面的控件不会随列表缩短而上移。
- 国际版脚本在显示表单时计算行和列，每个列表项用两个额外的表单按钮传递坐标。同一列表按相同列数排版时共用这两个按钮。网易客户端在更新列表后重新计算位置。两端的点击参数保持原下标。

两端都可以传入本地显示条件数组。例如 `new Flow([a.value, b.value], { columns: 2 }, (_, i) => new Label(names[i]).setSize(52, 12))` 只显示已勾选的项。单行或单列使用原版堆叠布局。多行多列按前面的可见项数计算位置，适合短列表。[原生容器](../container.md#读取真实槽位)里只排列说明和图标，真实槽位要保留固定的位置。

<!-- api: Flow -->
**创建**

- `new Flow(items: readonly T[], options: { columns: number, gap?: number, lineGap?: number }, render: (item: T, index: number) => Element)`

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->

## API

<!-- api: Grid -->
**创建**

- `new Grid(columns: number, rows?: number)`

**属性**

| 属性 | 设置方法 | 类型 | 说明 |
|---|---|---|---|
| `dims` | `setDims(columns: number, rows?: number)` | `[number, number]` | [列, 行]，含自动排出的行数 |
| `gap` | `setGap(x: number, y = x)` | `[number, number]` | 列间距、行间距（像素） |

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->
