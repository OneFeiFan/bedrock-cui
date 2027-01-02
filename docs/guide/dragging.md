# 拖动

基岩版 JSON UI 的 `input_panel` 可在客户端处理拖动。框架的 `Draggable` 将容器及其子控件一起移动，适合地图、节点图和可移动卡片；拖动过程中不调用服务端方法。

## 视口与画布

大于显示区域的内容放进 `Draggable`，外层用定尺寸的 `Panel` 裁剪。`Draggable` 默认允许双轴拖动，累计位移没有边界限制：

```js preview=viewport 240x145
import { Anchor, Color, Draggable, Image, Label, Panel, Size, Texture } from 'bedrock-cui'

const canvas = new Draggable().setSize(320, 210).setAnchor(Anchor.TOP_LEFT).setOffset(-40, -25)
canvas.add(new Image(Texture.SOLID).setSize(Size.full()).setColor(Color.hex('#263544')))
for (const { name, x, y } of [{ name: '工作台', x: 58, y: 42 }, { name: '矿洞', x: 172, y: 90 }, { name: '村庄', x: 250, y: 160 }]) {
    canvas.add(new Label(name).setAnchor(Anchor.TOP_LEFT).setOffset(x, y))
}
const viewport = new Panel().setSize(210, 115).setClip().add(canvas)
```

上例中的 `offset` 是画布的初始位置。拖动产生另一份累计位移，显示位置由初始位置加上累计位移确定；拖动不修改 `canvas.offset`。裁剪只控制显示范围，不限制拖动距离。

`Scroll` 用于纵向排列和滚动列表；两者的区别见[滚动](scroll.md)。

## 拖动方向

`容器.setDragDirection(方向)` 设置可拖动的轴，也可直接赋值给 `dragDirection`：

| 方向 | 行为 |
|---|---|
| `both` | 双轴拖动，默认值 |
| `horizontal` | 只允许水平移动 |
| `vertical` | 只允许垂直移动 |
| `none` | 关闭拖动，子控件仍可交互 |

```js
import { Draggable } from 'bedrock-cui'

const strip = new Draggable().setSize(240, 40).setDragDirection('horizontal')
const card = new Draggable().setSize(80, 40).setDragDirection('none')
```

## 子按钮

子按钮与开关优先接收输入。在按钮上按下时，按钮处理点击；在背景上按下时，拖动容器。下面的开关提供点击反馈，不会重新打开表单：

```js preview=card 220x130
import { Anchor, Color, Draggable, Image, Label, Panel, Size, Texture, Toggle } from 'bedrock-cui'

const toggle = new Toggle('drag_probe', 0).setRadio(false).setDefaultState(false).setSize(64, 20)
toggle.unchecked.add(new Image(Texture.SOLID).setSize(Size.full()).setColor(Color.hex('#685840')), new Label('点击选中'))
toggle.checked.add(new Image(Texture.SOLID).setSize(Size.full()).setColor(Color.hex('#386b45')), new Label('已选中'))
const movable = new Draggable().setSize(150, 60).setAnchor(Anchor.TOP_LEFT)
movable.add(new Image(Texture.SOLID).setSize(Size.full()).setColor(Color.hex('#263544')), toggle)
const card = new Panel().setSize(190, 100).setClip().add(movable)
```

国际版客户端的鼠标与触摸输入、拖动后子按钮的命中位置，尚待真机确认。

## 限制累计位移

`容器.setDragContained()` 将 `dragContained` 设为 `true`；默认值为 `false`。该限制作用于原生控件的累计拖动量：每个轴从 0 到「父尺寸减自身尺寸」，与普通 `offset` 独立。下例从父容器左上角开始拖动较小的卡片：

```js preview=area 220x130
import { Anchor, Color, Draggable, Image, Label, Panel, Size, Texture } from 'bedrock-cui'

const movable = new Draggable().setSize(68, 30).setAnchor(Anchor.TOP_LEFT).setDragContained()
movable.add(new Image(Texture.SOLID).setSize(Size.full()).setColor(Color.hex('#386b45')), new Label('拖动卡片'))
const area = new Panel().setSize(190, 100).add(
    new Image(Texture.SOLID).setSize(Size.full()).setColor(Color.hex('#263544')),
    movable,
)
```

上例中，卡片的累计位移范围为 X 轴 0–122、Y 轴 0–70。此模式适用于父容器比可拖动控件大的情况，且起始 `offset` 为 0。比视口大的画布应保留 `dragContained:false`；给画布设置负 `offset` 不会改变累计位移的初始零点。

在界面文件中，`Draggable` 自身直接读取 [props](props.md) 时，编译器可能添加与其等大的数据容器，使 `contained` 的父子尺寸差变成 0。需要限制拖动范围时，将动态 `visible`、`enabled` 等数据读取放在外层 `Panel` 上，为该面板设置区域尺寸，并将较小的 `Draggable` 放在其内部。

## 状态范围与预览复位

累计拖动位移属于客户端控件，初始为 0。服务端重新打开界面时，该位移丢失；按钮方法或服务端翻页引起的重开也会回到初始位置。当前 API 不提供读取累计位移、拖动回调或将其保存到服务端的功能。

浏览器预览使用独立的本地位移模拟同一机制。`mountPreview()` 返回的 `preview.resetDrags()` 清除全部预览拖动位移，不修改控件的 `offset`，也不向游戏发送操作：

```js
import { Draggable } from 'bedrock-cui'
import { mountPreview } from 'bedrock-cui/web'

const movable = new Draggable().setSize(120, 60)
const preview = mountPreview(document.getElementById('app'), { root: movable, viewport: [320, 200] })
document.getElementById('reset').addEventListener('click', () => preview.resetDrags())
```

完整的属性见 [Draggable](components/draggable.md)，预览的接入方式见[浏览器预览](preview.md)。

`bedrock-cui/dom` 的 [renderHtml](web-output.md) 只生成静态 HTML，保留容器定位；需要上述鼠标与触摸交互时使用 `mountPreview()`。

可运行的地图示例见[旧日成就](examples/legacy-achievements.md)。
