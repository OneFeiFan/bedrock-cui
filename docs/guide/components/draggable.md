# Draggable

`Draggable` 是可拖动的容器。拖动背景时，容器及其子控件一起移动；子按钮与开关优先处理点击。默认允许双轴拖动，不限制移动范围。用法与状态范围见[拖动](../dragging.md)。

```js preview=card 220x120
import { Anchor, Color, Draggable, Image, Label, Panel, Size, Texture } from 'bedrock-cui'

const map = new Draggable().setSize(280, 160).setAnchor(Anchor.TOP_LEFT).setOffset(-30, -20)
map.add(
    new Image(Texture.SOLID).setSize(Size.full()).setColor(Color.hex('#263544')),
    new Label('起点').setAnchor(Anchor.TOP_LEFT).setOffset(46, 36),
    new Label('终点').setAnchor(Anchor.TOP_LEFT).setOffset(206, 122),
    new Label('拖动背景').setAnchor(Anchor.TOP_LEFT).setOffset(100, 74),
)
const card = new Panel().setSize(190, 90).setClip().add(map)
```

拖动产生的累计位移保留在客户端，与 `offset` 独立。服务端重新打开界面后，累计位移归零。国际版客户端的鼠标与触摸行为尚待真机确认。

`dragContained` 约束父子尺寸差；界面文件中的数据包装可能改变该父尺寸，见[限制累计位移](../dragging.md#限制累计位移)。

## API

<!-- api: Draggable -->
**创建**

- `new Draggable()`

**属性**

| 属性 | 设置方法 | 类型 | 说明 |
|---|---|---|---|
| `dragDirection` | `setDragDirection(v: DragDirection)` | `DragDirection` | 可拖动的轴 |
| `dragContained` | `setDragContained(on = true)` | `boolean` | 限制累计拖动量为 0 到父尺寸减自身尺寸 |

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->
