# bedrock-cui

控件、组件、值类型、表达式、编译与静态检查、文字排版。

本页由 `scripts/gen-api-reference.mjs` 生成并与源码核对。详细用法见指南中的相关章节。

## 控件

| 名称 | 种类 | 说明 |
|---|---|---|
| `Element` | 类 | 所有控件的基类：名称、尺寸、位置、层级、显示条件，以及 add()、remove()、clone()、find()、set()。 |
| `Panel` | 类 | 容器，没有外观。子控件按各自的锚点与偏移定位。 |
| `Image` | 类 | 图片。支持九宫格、染色、透明度、取样区域与按比例裁剪。 |
| `Label` | 类 | 文字。未设置宽度时不折行，设置宽度后由游戏折行。 |
| `Flow` | 类 | 等尺寸列表自动跳过空项，按列数换行，点击仍使用原始下标。 |
| `Row` | 类 | 横向排列子控件，支持间距、对齐、伸展和按固定宽度换行。 |
| `Column` | 类 | 纵向排列子控件，支持间距、对齐和伸展。 |
| `Grid` | 类 | 按列排布子控件，可自动补行、设置间距和跨格。 |
| `Stack` | 类 | 对应原生 stack_panel，供依赖直接子控件层级的布局使用。 |
| `Scroll` | 类 | 可滚动的区域，子控件纵向排列。 |
| `Draggable` | 类 | 可拖动的容器。累计位移保留在客户端，子按钮优先处理点击。 |
| `Button` | 类 | 按钮。外观由 default、hover、pressed 三个状态面板组成。 |
| `ButtonStyle` | 类 | 普通、悬停和按下时的按钮背景，支持贴图和纯色。 |
| `ItemRenderer` | 类 | 按名称、贴图、idAux 或页面数据切换物品外观。 |
| `RenderItem` | 类型 | ItemRenderer 接受的物品标识符、贴图、整数 idAux 或页面属性。 |
| `ItemCell` | 类 | 显示物品图标和文字的按钮，空位仍可点击。 |
| `Toggle` | 类 | 开关。同组互斥；外观由四个状态面板组成。 |
| `Raw` | 类 | 原样输出的 JSON UI 元素。 |

## 原生容器

| 名称 | 种类 | 说明 |
|---|---|---|
| `ContainerPage` | 类 | 原生方块容器的工作区，指定界面 id、标题和槽位总数。 |
| `SlotGrid` | 类 | 从指定槽号开始按行排列的一组原生槽位。 |
| `Slot` | 类 | 指定槽号的一个原生槽位。 |
| `compileContainer` | 函数 | 按目标版本生成方块配置和界面文件。 |
| `ContainerTarget` | 类型 | 编译目标，取 bedrock 或 netease。 |
| `CompiledContainer` | 接口 | 方块配置、界面文件和检查结果。 |

## 组件

| 名称 | 种类 | 说明 |
|---|---|---|
| `Paragraph` | 类 | 较长的文字。默认软换行：交给游戏折行，调整汉字与英文、数字交界处的间隔。 |
| `RichText` | 类 | 国际版在运行时按宽度排列整段文字和行内图标。 |
| `RichTextOptions` | 接口 | RichText 的像素宽度、行数上限、图标数量上限和行间距。 |
| `Text` | 类 | 可插入行内图标的文字，由 bedrock-cui 排版。 |

## 图标

| 名称 | 种类 | 说明 |
|---|---|---|
| `InlineIcon` | 类 | 行内图标，用于 Text。 |
| `icon` | 函数 | 在 Text 中插入物品、贴图或随页面数据切换的图标。 |
| `GlyphSheet` | 类 | 一张字形图（emoji 页 E2–F8），用于在运行期文字中显示图标。 |
| `Glyph` | 类 | GlyphSheet 中的一个图标，转换为字符串即其字符。 |

## 值类型

| 名称 | 种类 | 说明 |
|---|---|---|
| `Length` | 类 | 一个方向上的尺寸：像素、百分比、子控件之和、填满等，可加减像素。 |
| `Size` | 类 | 宽与高。 |
| `Vec2` | 类 | 二维偏移。 |
| `Anchor` | 类 | 锚点，共九个。 |
| `Color` | 类 | 颜色。 |
| `Insets` | 类 | 内边距：左、上、右、下。 |
| `Texture` | 类 | 贴图路径，可附带尺寸与九宫格信息。 |
| `TextStyle` | 类 | 文字样式：颜色、阴影、字号、对齐。 |
| `Justify` | 枚举 | 弹性布局主轴方向的分布方式。 |
| `Align` | 枚举 | 弹性布局交叉轴方向的对齐方式。 |

## 界面文件（defineUI）

| 名称 | 种类 | 说明 |
|---|---|---|
| `defineUI` | 函数 | 定义一个界面：id、props、state、computed、methods、生命周期与根页面 page（页面函数）。携带版可另写 pocket 页面函数。返回的对象有 open / patch / close / isOpen / on / off。 |
| `PageFunction` | 类型 | 页面函数：参数是使用者在 props、state、computed、methods 中定义的名字，返回这一页的内容（通常是 Page）。 |
| `Page` | 类 | 一页内容；放在页面组中时缺省铺满页面组。 |
| `Router` | 类 | 一组子页面，由服务端切换（界面以那一页重新打开，鼠标不动也能连续点击）；startAt(名称)。每个界面最多一个。 |
| `Tabs` | 类 | 一组子页面，由客户端切换（表单不关闭）；startAt(名称)。界面重新打开后回到起始的一块。 |
| `Link` | 类 | 跳转元素：到某个子页面（new Link(名称) 或 new Link(组名:名称)）；selected 为目标页正在显示时的外观。 |
| `Back` | 类 | 跳转元素：返回上一次所在的页（Router）；没有历史时自动隐藏。 |
| `Prev` | 类 | 跳转元素：按定义的顺序到上一页；没有上一页时自动隐藏。 |
| `Next` | 类 | 跳转元素：按定义的顺序到下一页；没有下一页时自动隐藏。 |
| `NavButton` | 类 | Link、Back、Prev、Next 的共同父类：按钮的三个状态与 selected。 |
| `Close` | 类 | 关闭界面的按钮。 |
| `PropSpec` | 接口 | props 中一项的声明：{ type, default, of, max }（同 Vue 的 props）。 |
| `Item` | 类 | 用于声明物品属性，可传物品名、贴图路径、完整 idAux 或 { icon, text }。 |
| `MethodRef` | 接口 | 视图中方法的引用（从视图参数中解构得到），用于 button().onClick(方法, …参数)。 |
| `Screen` | 类 | defineUI() 返回的界面对象：id；行为包脚本中的 open(玩家, props)、patch(玩家, 部分属性)、close(玩家)、isOpen(玩家)、on(事件名, 处理函数) / off()；构建时的 build()、previewForm()。 |

## 计时显示

| 名称 | 种类 | 说明 |
|---|---|---|
| `Timer` | 类 | 记录开始时刻与总时长，驱动 ProgressBar 的动画。 |
| `ProgressBar` | 类 | 接收计时器或 value、max 数值。setHead() 设置末端竖条。 |

## 动画

| 名称 | 种类 | 说明 |
|---|---|---|
| `Anim` | 类 | 动画（客户端播放）：alpha、offset、size、color、clip（裁剪比例）、wait；then() 串成动画链，loop() 循环，setEasing() 设置缓动。用 setAnims() 加到任何控件上。 |

## 项目配置

| 名称 | 种类 | 说明 |
|---|---|---|
| `defineConfig` | 函数 | 定义项目配置（cui.config.mjs）：命名空间、界面、贴图目录、预览数据。bedrock-cui dev 与 useSapdon() 共用。 |

## 表达式与响应式

| 名称 | 种类 | 说明 |
|---|---|---|
| `local` | 函数 | 在页面函数中创建客户端开关或单选组。 |
| `LocalAction` | 接口 | 交给 Button.onClick 的本地动作。 |
| `toggleState` | 常量 | 某个开关是否选中的表达式。 |
| `Expr` | 类 | 表达式。编译为 JSON UI 的绑定，由游戏在运行时求值。 |
| `signal` | 常量 | 创建一个信号。界面读取的信号变化时，脚本端和网页预览自动安排更新。 |
| `Signal` | 类 | 信号。 |
| `batch` | 函数 | 合并一组信号写入，结束时通知订阅者。 |
| `computed` | 函数 | 由读取到的信号计算派生值。 |

## 编译与检查

| 名称 | 种类 | 说明 |
|---|---|---|

## 文字与字宽

| 名称 | 种类 | 说明 |
|---|---|---|
| `measureText` | 函数 | 模拟游戏的折行，返回各行、宽度与高度。 |
| `textWidth` | 函数 | 一段文字的宽度（界面像素）。 |
| `wrapText` | 函数 | 按当前字宽计算每一行（硬换行）。 |
| `paginate` | 函数 | 长文本分页，默认按安卓字宽计算。 |
| `autoSpace` | 函数 | 在汉字与英文、数字之间加空格。 |
| `setMetricsProfile` | 函数 | 切换全局的字宽档案：pc 或 android。 |
| `withMetricsProfile` | 函数 | 在回调期间使用指定的字宽档案。 |

## 类型

| 名称 | 种类 | 说明 |
|---|---|---|
| `DragDirection` | 类型 | 客户端拖动方向：'both'、'horizontal'、'vertical' 或 'none'。 |
| `ServerPaging` | 接口 | 一个界面的翻页路由表。 |
| `LintIssue` | 接口 | 静态检查的一项结果：rule、level、path、message。 |
| `TextureInfo` | 接口 | 贴图信息：size、nineslice、baseSize。 |
| `MetricsProfile` | 类型 | 字宽档案：'pc' 或 'android'。 |
| `SoftWrapOptions` | 接口 | softWrapText() 的选项。 |
| `WrapOptions` | 接口 | wrapText() 的选项。 |
| `PaginateOptions` | 接口 | paginate() 的选项。 |
| `CuiConfig` | 接口 | 项目配置。 |
| `NeteaseOptions` | 接口 | 网易画布的 Python 包目录、模块名和携带版页面。 |
| `CuiPreviewForm` | 接口 | 预览中某个界面的表单数据：title、text、buttons。 |
| `CuiScreen` | 类型 | 配置中的一个界面：返回根控件的函数，或 { build, routed }。 |
| `ScreenOptions` | 接口 | defineUI() 的选项。 |
| `AnimType` | 类型 | 动画的类型。 |
| `AnimEasing` | 类型 | 动画的缓动方式。 |
| `ScreenManifest` | 接口 | 界面的清单：props 与按钮的名字及其对应的表单按钮序号。 |
| `TextMetrics` | 接口 | measureText() 的结果：lines、width、height。 |
| `LengthLike` | 类型 | 数字（像素）或 Length。 |
| `ExprLike` | 类型 | 表达式，或字符串、数字、布尔等字面值。 |
| `TextAlign` | 类型 | 文字对齐：'left'、'center'、'right'。 |
| `InlineIconSize` | 类型 | 行内图标的尺寸：8 或 16。 |
| `GlyphIconOptions` | 接口 | GlyphSheet.icon() 的选项。 |
