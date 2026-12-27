# 控件与组件树

界面由控件组成：文字、图片、容器等。容器中放入其他控件，控件之间形成一棵树，称为组件树。本节介绍创建控件、设置属性、组成组件树，以及按名称查找、移除和复制控件。

## 控件

每种控件对应一个类。用 `new` 创建控件时，构造函数只接收必需的参数，例如文字的内容、图片的路径：

```js
import { Column, Image, Label, Panel } from 'bedrock-cui'

const panel = new Panel()                                 // 容器，本身没有外观
const title = new Label('物品图鉴')                        // 文字
const icon = new Image('textures/items/diamond')          // 图片
const list = new Column()                                 // 让子控件纵向依次排列
```

常用的控件如下：

| 类 | 用途 |
|---|---|
| `Panel` | 容器。子控件按各自的锚点与偏移定位（见[尺寸与位置](layout.md)）。 |
| `Image` | 图片，支持九宫格（见[图片与贴图](images.md)）。 |
| `Label` | 一段文字，由游戏折行。 |
| `Paragraph` | 一段较长的文字，按给定宽度折行（见[文字](text.md)）。 |
| [`Row`、`Column`](components/row-column.md) | 横排、竖排、间距、对齐与伸展。固定宽度的横排还可换行。 |
| [`Flow`](components/grid.md#跳过空项) | 列表跳过空项，按列数换行。 |
| [`RichText`](components/text.md#运行时图文) | 国际版在运行时排版含图标的文字。 |
| [`Grid`](components/grid.md) | 等分行列，支持自动补行、跨格和指定位置。 |
| [`ItemRenderer`](components/item-renderer.md) | 在普通页面中显示游戏物品外观。 |
| [`ItemCell`](components/button.md#物品按钮) | 用贴图和文字显示可点击的物品格。 |
| `Scroll` | 内容超出时可滚动的区域（见[滚动](scroll.md)）。 |
| `Button`、`Toggle` | 按钮（见[逻辑](logic.md#按钮与方法)）与开关（见[选项卡](tabs.md#单个开关toggle)）。 |
| `Page`、`Router`、`Tabs`、`Link`、`Close` 等 | 界面文件中的页面、页面组与跳转（见[界面文件](screens.md#页面函数)、[页面](pages.md)、[选项卡](tabs.md)，关闭见[逻辑](logic.md#生命周期)）。 |
| `ProgressBar` | 随计时器前进的进度条（见[计时显示](timers.md)）。 |

需要直接控制原生 `stack_panel` 的子控件层级时，见 [Stack](components/stack.md)。需要移动、拆分物品时，见[原生容器](container.md)。

## 设置属性

控件的其余属性（颜色、尺寸、位置等）在创建之后设置。最常用的写法是 `控件.setXxx(值)`：它设置一项属性，并返回控件本身，所以可以连续调用：

```js
import { Color, Label } from 'bedrock-cui'

const label = new Label('钻石').setColor(Color.WHITE).setLayer(2)
```

同一项属性还有两种写法，效果相同：

```js
import { Color, Label } from 'bedrock-cui'

const label = new Label('钻石')
label.color = Color.WHITE                              // 直接赋值
label.set({ color: Color.WHITE, layer: 2 })            // 一次设置多项
```

`控件.set({ 属性名: 值, … })` 是创建之后一次设置多项属性的方法，值会转换为对应的类型，例如 `size: [100, 20]` 与 `size: Size.of(100, 20)` 等价。构造函数只接收必需的参数，其余属性都在创建之后设置。

## 组成组件树

`容器.add(控件…)` 把一个或多个控件加入容器，成为它的子控件；参数也可以是一段文字，相当于 `new Label(文字)`。`add()` 返回容器本身：

```js
import { Image, Label, Panel, Size } from 'bedrock-cui'

const card = new Panel().setSize(120, 40).add(
    new Image('textures/ui/dialog_background_opaque').setSize(Size.full()),
    new Label('钻石'),
)
```

用 `add()` 可以直接接收函数返回的控件数组。嵌套数组按原顺序展开，不会额外生成面板。构建时跳过 `false`、`null` 和 `undefined`。打开界面后才知道的显示条件要用 `setVisible()`，见[页面函数](screens.md#页面函数)。

一个控件只能有一个父控件。同样的内容要出现在两处时，用下文的 `clone()` 复制一份。

## 名称

每个控件都有名称。`控件.setName(名称)` 设置名称：

```js
import { Label } from 'bedrock-cui'

const title = new Label('钻石').setName('title')
```

未设置名称的控件，按类型和在父控件中的顺序自动命名，例如 `panel0`、`label1`。名称有三个用途：

- 静态检查的输出用名称组成的路径指出控件的位置，例如 `root/panel0/card/intro`；
- 下文的 `find()` 按名称查找控件；
- 生成的 JSON UI 中，控件以名称为键。

同一个容器中的子控件不能重名，否则静态检查报错（`duplicate-name`）。不同容器中的子控件可以同名。

## 查找、移除与复制

`容器.find(名称)` 在容器的所有子孙控件中查找第一个名称相同的控件，找不到时返回 `undefined`：

```js
import { Label, Panel } from 'bedrock-cui'

const card = new Panel().add(
    new Panel().setName('header').add(new Label('钻石').setName('title')),
)
const title = card.find('title')              // 在子控件的子控件中也能找到
```

`容器.remove(控件)` 把容器的一个直接子控件移除，参数是控件本身（不是名称）。移除后，这个控件可以加入别的容器。

组件树在构建时一次搭好，通常不需要移除控件：需要「有时显示、有时不显示」时，用显示条件（`setVisible()`，见[数据（props）](props.md)）。`remove()` 主要用于自定义组件在内部重新搭建自己的子控件。

`控件.clone()` 复制控件及其全部子控件，返回的副本没有父控件，可以加入任何容器。副本的名称与原控件相同，所以把它加入同一个容器时，需要另设名称：

```js
import { Label, Panel } from 'bedrock-cui'

const first = new Label('钻石').setName('first')
const row = new Panel().add(first, first.clone().setName('second'))
```

## 自定义组件

可以复用的界面部件，通过继承内置的控件类编写：在构造函数中创建子控件并加入自己：

```js preview=bar 220x40
import { Anchor, Color, Image, Label, Length, Panel, Size } from 'bedrock-cui'

/** 带背景的标题栏 */
class TitleBar extends Panel {
    constructor(text) {
        super()
        this.setSize(Size.of(Length.pct(100), 16))
        this.add(
            new Image('textures/ui/dialog_background_opaque').setSize(Size.full()),
            new Label(text).setColor(Color.hex('#3c2814')).setAnchor(Anchor.CENTER),
        )
    }
}

const bar = new TitleBar('物品图鉴').setAnchor(Anchor.TOP_LEFT)
```

自定义组件本身也是控件：可以继续调用 `setAnchor()` 等方法，也可以作为父类，派生新的组件。
