# Button

点选和展开可以用 [本地动作](../interaction.md#本地开关)，例如 `button.onClick(open.toggle)`。点击时保留当前表单。

`Button` 是按钮，外观由 `default`、`hover`、`pressed` 三个状态面板组成，另可加入始终显示的子控件。在界面文件中，`按钮.onClick(方法)` 绑定逻辑中的方法，点击时调用它（见[逻辑](../logic.md#按钮与方法)）；没有绑定方法的按钮只是界面内部的按钮，点击时不通知逻辑。关闭界面用 `Close`，跳转用 `Link`、`Back`、`Prev`、`Next`（见[页面](../pages.md)），它们的外观设置与 `Button` 相同。

```js preview=card 160x60
import { Button, Color, Image, Label, Panel, Size, Texture } from 'bedrock-cui'

const button = new Button().setSize(80, 20)
button.default.add(new Image('textures/ui/purpleBorder').setNineslice(4).setSize(Size.full()))
button.hover.add(new Image(Texture.SOLID).setColor(Color.hex('#6040a0')).setSize(Size.full()))
button.add(new Label('确定'))
const card = new Panel().setSize(120, 40).add(new Image('textures/ui/dialog_background_opaque').setSize(Size.full()), button)
```

## 暂时禁止点击

用 `new Button().setSize(60, 18).setEnabled(ready).onClick(craft)` 绑定布尔属性 `ready`。玩家缺少材料时传入 `false`，按钮保留位置，玩家无法点击。比较数量时可写 `setEnabled(amount.number.gt(0))`。本地开关和选项卡链接也支持这个条件。

国际版的动作按钮和属性绑定都要指定像素尺寸。真正消耗材料前，脚本仍需检查当前库存。

## 复用按钮背景

同一组按钮可以共用一个 `ButtonStyle`，每个按钮有自己的一套背景控件。下面两个按钮的普通态是深绿色，悬停时变亮，按下时沿用悬停颜色。

```js preview=card 180x50
import { Button, ButtonStyle, Color, Label, Panel } from 'bedrock-cui'

const green = new ButtonStyle({ default: Color.hex('#255b40'), hover: Color.hex('#347953') })
const card = new Panel().setSize(160, 36).add(
    new Button().setStyle(green).setRect(6, 6, 70, 24).add(new Label('上一页')),
    new Button().setStyle(green).setRect(84, 6, 70, 24).add(new Label('下一页')),
)
```

`default` 必填。省略 `hover` 时沿用 `default`，省略 `pressed` 时沿用 `hover`。三种背景都可以填颜色、贴图路径或 `Texture`，背景会拉伸铺满按钮。再次调用 `setStyle()` 只换背景，保留手动添加的内容。

在页面里响应点击用 `onClick()`。只想在网页预览中处理点击时用 `setOnPress()`，旧名 `onPress()` 仍可使用。

## 物品按钮

`new ItemCell(item, side)` 从页面的 `Item` 数据读取图标和右下角文字。边长 `side` 以像素为单位，默认 18，最小 12。可以用 `cell.icon` 调整贴图，用 `cell.caption` 调整文字。原生物品由游戏绘制，贴图的染色设置只对图片生效。空位也能接收 `cell.onClick(pick, i)` 绑定的点击。

显示数量时，把 `item.text` 设为数字字符串，例如 `'3'`。国际版和网易都能直接显示数量，空位传 `null`。完整示例见[两种布局共用数据和动作](../netease.md#两种布局共用数据和动作)。

`item.icon` 也能传物品名或完整的 `idAux`。用同一份数据更新物品格和配方文字，见[运行时切换图标](item-renderer.md#运行时切换图标)。需要游戏处理物品移动、合堆和拆分时，使用[原生容器](../container.md)。

## API

<!-- api: Button -->
**创建**

- `new Button()`

**属性**

| 属性 | 设置方法 | 类型 | 说明 |
|---|---|---|---|
| `default` | 只读 | `Panel` |  |
| `hover` | 只读 | `Panel` |  |
| `pressed` | 只读 | `Panel` |  |
| `pressedName` | `setPressedName()` | `string \| undefined` | 按下时发出的按钮事件（缺省 button.form_button_click） |
| `template` | `setTemplate()` | `string \| undefined` | 继承的原版模板（缺省 common.button） |
| `focusPrecedence` | `setFocusPrecedence()` | `number \| undefined` | 默认聚焦优先级（服务端重开表单、鼠标没动时，点击交给默认聚焦的控件） |

**方法**

| 方法 | 说明 |
|---|---|
| `slots()` | 状态面板（按钮 / 开关覆盖） |
| `setStyle(style: ButtonStyle)` | 设置三态背景 |
| `onClick(method: { readonly __method: string }, ...args: unknown[])`<br>`onClick(action: LocalAction)` | 点击时调用界面的方法：onClick(buy) 或带参数 onClick(buy, '钻石')（参数须可写成 JSON） |
| `setOnPress(fn: () => void)` | 仅预览：点击回调 |

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->

## ItemCell API

<!-- api: ItemCell -->
**创建**

- `new ItemCell(item: PropRef, side = 18)`

**属性**

| 属性 | 设置方法 | 类型 | 说明 |
|---|---|---|---|
| `icon` | 只读 | `Image` |  |
| `caption` | 只读 | `Label` |  |
| `default` | 只读 | `Panel` |  |
| `hover` | 只读 | `Panel` |  |
| `pressed` | 只读 | `Panel` |  |
| `pressedName` | `setPressedName()` | `string \| undefined` | 按下时发出的按钮事件（缺省 button.form_button_click） |
| `template` | `setTemplate()` | `string \| undefined` | 继承的原版模板（缺省 common.button） |
| `focusPrecedence` | `setFocusPrecedence()` | `number \| undefined` | 默认聚焦优先级（服务端重开表单、鼠标没动时，点击交给默认聚焦的控件） |

**方法**

| 方法 | 说明 |
|---|---|
| `slots()` | 状态面板（按钮 / 开关覆盖） |
| `setStyle(style: ButtonStyle)` | 设置三态背景 |
| `onClick(method: { readonly __method: string }, ...args: unknown[])`<br>`onClick(action: LocalAction)` | 点击时调用界面的方法：onClick(buy) 或带参数 onClick(buy, '钻石')（参数须可写成 JSON） |
| `setOnPress(fn: () => void)` | 仅预览：点击回调 |

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->
