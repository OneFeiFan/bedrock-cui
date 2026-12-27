# ProgressBar

`ProgressBar` 可以显示数值比例、跟随本地开关更新，也可以在国际版表单中随计时器匀速前进。见[容器清单](../container.md#容器里的本地开关和进度条)和[计时显示](../timers.md)。

```js preview=cooldown 240x70
import { Anchor, Color, Image, Label, Page, ProgressBar, Size, Timer, defineUI } from 'bedrock-cui'

const cooldown = defineUI({
    id: 'cui_ui:cooldown',
    state() { return { time: Timer.idle(10).start() } },          // 打开时开始计时，10 秒走满
    page: ({ time }) => new Page().setSize(200, 44).add(
        new Image('textures/ui/dialog_background_opaque').setSize(Size.full()),
        new Label('冷却').setColor(Color.hex('#3c2814')).setAnchor(Anchor.TOP_LEFT).setOffset(10, 8),
        new ProgressBar(time).setHead(Color.WHITE).setSize(180, 8).setAnchor(Anchor.BOTTOM_CENTER).setOffset(0, -10),
    ),
})
```

| 写法 | 作用 |
|---|---|
| `new ProgressBar(计时器)` | 随计时器前进；参数是页面函数参数中值为计时器的数据 |
| `new ProgressBar(数值, 上限)` | 数值占上限的比例，数据变化后在下一次显示界面时更新 |
| `new ProgressBar(checked.value.times(75).plus(25), 100)` | `checked = local(false)` 时显示 25%，勾选后显示 100%。本地表达式使用整数运算 |
| `new ProgressBar(wear.value, wear.max).setVisible(wear.visible)` | 用[真实槽位](../container.md#读取真实槽位)的当前值和动态上限显示耐久。上限为零时隐藏填充 |
| `ProgressBar.timed(5).setSize(120, 6)` | 从控件创建时开始播放一次五秒动画。重建控件会重新开始，动画结束不会触发服务端动作 |
| `进度条.setFill(颜色)`、`进度条.setTrack(颜色)` | 已完成部分的颜色、底色（`undefined` 表示不画底色） |
| `进度条.setHead(颜色, 宽度, 条数, 间隔)` | 前进末端的竖条，到达右端后停在那里 |

进度条需要像素尺寸。国际版表单和[网易共用页面](../netease.md#两种布局共用数据和动作)都支持数值模式。脚本传值时用有限正数作上限，两端先将进度限制在 0 到上限之间，再换算成整数千分比。本地表达式可用正整数常量或本地读数作上限。带开始时间、暂停和恢复状态的脚本 `Timer` 只用于国际版表单。客户端计时动画不读取机器的实际任务。

<!-- api: ProgressBar -->
**创建**

- `new ProgressBar(readonly value: T, max?: number | Expr)`

**属性**

| 属性 | 设置方法 | 类型 | 说明 |
|---|---|---|---|
| `seconds` | — | `number` | 动画总时长（秒，取自计时器的初始值） |

**方法**

| 方法 | 说明 |
|---|---|
| `ProgressBar.timed(seconds: number)` | 由客户端从打开时开始播放一次，不写入机器状态 |
| `setFill(color: Color)` | 已完成部分的颜色 |
| `setTrack(color: Color \| undefined)` | 底色 |
| `setHead(color: Color, width = 2, count = 1, gap = 3)` | 末端的竖条（「头」）：count 条，宽 width、间隔 gap 像素 |

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->
