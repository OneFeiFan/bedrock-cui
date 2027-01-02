# Row 与 Column

`Row` 横向、`Column` 纵向排列子控件，支持间距（`setGap()`）、主轴方向的分布（`setJustify()`）、交叉轴方向的对齐（`setAlign()`），子控件可以调用 `setGrow()` 占用剩余空间。用法见[尺寸与位置](../layout.md#弹性布局)。两者都继承自 `Flex`。

```js preview=card 220x80
import { Align, Color, Column, Image, Justify, Label, Panel, Row, Size } from 'bedrock-cui'

const row = (name, count) => new Row().setSize(180, 10).setJustify(Justify.SPACE_BETWEEN).add(
    new Label(name).setColor(Color.hex('#3c2814')),
    new Label(count).setColor(Color.hex('#3c2814')),
)
const card = new Panel().setSize(200, 60).add(
    new Image('textures/ui/dialog_background_opaque').setSize(Size.full()),
    new Column().setGap(4).setAlign(Align.CENTER).add(row('钻石', '× 3'), row('绿宝石', '× 12'), row('金锭', '× 5')),
)
```

各取值的含义见[尺寸与位置](../layout.md#弹性布局)。

## 按宽度换行

宽度不同的标签可以用 `Row` 逐个排列。下面一行最多放 100 像素，前三项加上两个间距共 98 像素，最后一项另起一行。

```js preview=tags 140x68
import { Color, Image, Label, Panel, Row, Size, Texture } from 'bedrock-cui'

const tag = (title, width) => new Panel().setSize(width, 16).add(
    new Image(Texture.SOLID).setColor(Color.hex('#255b40')).setSize(Size.full()),
    new Label(title),
)
const tags = new Row().setWidth(100).setWrap().setGap(4).setLineGap(6).add(
    tag('矿石', 30), tag('工具', 30), tag('食物', 30), tag('建筑材料', 54),
)
```

- `setGap(4)` 留出同一行内的间距。`setLineGap(6)` 留出行间距，省略时沿用 `gap`。每行的高度取该行最高项的高度，未指定总高度时会连同内边距一起计算。
- 给容器指定像素宽度。子控件也用像素设置宽高，未翻译的静态 `Label` 可以省略尺寸。来自页面数据或语言文件的文字应预留宽高。换行项不能用 `setGrow()`，也不能比扣除内边距后的行宽更宽。
- 构建时按添加顺序确定分行。运行时隐藏控件只影响所在行，窗口变宽也不会重排。需要格子随窗口缩放时用 [Grid](grid.md)，需要两套列数时可以分别定义 `page` 和 `pocket`。

## API

<!-- api: Row -->
**创建**

- `new Row()`

**属性**

| 属性 | 设置方法 | 类型 | 说明 |
|---|---|---|---|
| `wrap` | `setWrap(on = true)` | `boolean` | 按给定的像素宽度在构建时分行 |
| `lineGap` | `setLineGap(n: number)` | `number` | 行间距（像素），缺省沿用 gap |
| `gap` | `setGap(n: number)` | `number` | 子控件之间的间距（像素） |
| `justify` | `setJustify(j: Justify)` | `Justify` | 主轴方向的分布方式 |
| `align` | `setAlign(a: Align)` | `Align` | 交叉轴方向的对齐方式 |

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->

<!-- api: Column -->
**创建**

- `new Column()`

**属性**

| 属性 | 设置方法 | 类型 | 说明 |
|---|---|---|---|
| `gap` | `setGap(n: number)` | `number` | 子控件之间的间距（像素） |
| `justify` | `setJustify(j: Justify)` | `Justify` | 主轴方向的分布方式 |
| `align` | `setAlign(a: Align)` | `Align` | 交叉轴方向的对齐方式 |

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->
