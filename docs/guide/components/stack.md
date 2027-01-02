# Stack

`Stack` 将子控件沿一个方向依次排列：`'vertical'`（默认）或 `'horizontal'`。需要间距、对齐与伸展时，使用 [`Row` 与 `Column`](row-column.md)。其他布局方式见[尺寸与位置](../layout.md)。

新页面优先用 `Row` 和 `Column`。原来使用 `new Stack('horizontal')` 并让子控件垂直居中时，可以换用 `new Row().setAlign(Align.CENTER)`。原来的 `new Stack()` 默认竖排，左右居中的写法是 `new Column().setAlign(Align.CENTER)`。

`Row` 和 `Column` 会为每个子控件增加一层面板。原生槽位、按路径查找直接子控件的代码可继续使用 `Stack`，旧入口仍然有效。

```js preview=card 220x60
import { Color, Image, Label, Panel, Size, Stack } from 'bedrock-cui'

const card = new Panel().setSize(200, 40).add(
    new Image('textures/ui/dialog_background_opaque').setSize(Size.full()),
    new Stack('horizontal').setSize(180, 10).add(
        new Label('第一项').setColor(Color.hex('#3c2814')),
        new Label(' · 第二项').setColor(Color.hex('#3c2814')),
        new Label(' · 第三项').setColor(Color.hex('#3c2814')),
    ),
)
```

## API

<!-- api: Stack -->
**创建**

- `new Stack(orientation?: 'vertical' | 'horizontal')`

**属性**

| 属性 | 设置方法 | 类型 | 说明 |
|---|---|---|---|
| `orientation` | `setOrientation(v: 'vertical' \| 'horizontal')` | `"horizontal" \| "vertical" \| undefined` | 排列方向（缺省 vertical） |

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->
