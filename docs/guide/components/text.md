# Text 与 InlineIcon

在 `Text` 的模板字符串中用 `icon()` 插入方块、物品或贴图。已有的 `InlineIcon.of()` 仍可用于贴图。用法见[文字中的图标](../text.md#文字中的图标)和[附加包物品](item-renderer.md#显示附加包里的物品)。

```js preview=card 180x70
import { Anchor, Color, Image, InlineIcon, Panel, Size, Text, TextStyle } from 'bedrock-cui'

const DIAMOND = InlineIcon.of('textures/items/diamond')
const SWORD = InlineIcon.of('textures/items/diamond_sword', 16)    // 16 像素：所在行自动加高

const card = new Panel().setSize(150, 50).add(
    new Image('textures/ui/dialog_background_opaque').setSize(Size.full()),
    new Text(`${SWORD} §l钻石剑§r\n需要 ${DIAMOND}×2`, 130, TextStyle.of(Color.hex('#3c2814'))).setAnchor(Anchor.TOP_LEFT).setOffset(8, 6),
)
```

`Text` 在构建时排好文字和图标的位置。图标可以随页面数据变化，见[运行时切换图标](item-renderer.md#运行时切换图标)。国际版在运行时才知道整句话时，可以改用 `RichText`。

两端都可以用 `new RichText({ when: open.value, then: '收起说明', else: '显示说明' }, { width: 80 })` 在客户端切换两段内容。两个分支都可以用 `icon()` 插入图标。预排时每个分支都需要放进 `lines` 和 `icons` 的上限。在[原生容器](../container.md#读取真实槽位)里还可以用 `slot(i).selected` 作为条件。

## 运行时图文

把图标直接写进脚本生成的字符串。下面的 `message` 可以改变字数、图标位置、数量和顺序。换行时会保留颜色和粗体。

```js
import { Page, RichText, defineUI, icon } from 'bedrock-cui'

export const report = defineUI({
    id: 'cui_ui:report',
    props: { message: { type: String, default: '等待合成' } },
    page: ({ message }) => new Page().add(
        new RichText(message, { width: 156, lines: 3, icons: 2, lineGap: 2 }),
    ),
})

export function showResult(player, count) {
    const message = `§a获得 ${icon('minecraft:chest', 16)} × ${count}§r\n材料 ${icon('textures/items/diamond')} × 2`
    report.open(player, { message })
}
```

也可以把 `computed` 返回的字符串交给控件，或用 `report.patch(player, { message })` [更新已打开的页面](../logic.md#更新显示)。请在同一个行为包脚本中生成和使用 `icon()` 记号。跨存档保存或通过网络传送时，保存物品名和数量，显示前再拼接字符串。

`width` 是像素宽度，`lines` 和 `icons` 分别限制整段的行数与图标数，默认各为 1。`lineGap` 是额外行间距，默认 0。图标有 8 和 16 像素两种尺寸。文字使用字号 1，采用较宽的移动端字宽预留位置，PC 上字与图之间可能多出少量空隙。超出上限会截断并提示。

国际版分别传递内容、横坐标和纵坐标，额外使用 `3 × (lines + 2 × icons)` 个表单按钮。同一字段用相同参数排版时共用这些按钮。纵坐标排在动作之后。升级时请一起重新生成资源包界面和行为包清单。固定句式优先用 `Text`。现有字形页仍可配合 [Label](../glyph-icons.md) 使用。网易独立画布用 `Text` 搭配 `icon(属性)`。

在源码仓库的 `examples/live_recipe` 目录运行 `node ../../bin/bedrock-cui.mjs dev`，点击材料可以看到一段说明换成带图标的库存和配方。

<!-- api: RichText -->
**创建**

- `new RichText(content: PropRef | {when: Expr, then: string, else: string}, options: RichTextOptions)`

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->

## API

<!-- api: Text -->
**创建**

- `new Text(content: string, width?: number, style?: TextStyle)`

**属性**

| 属性 | 设置方法 | 类型 | 说明 |
|---|---|---|---|
| `content` | 只读 | `string` |  |
| `width` | 只读 | `number \| undefined` |  |
| `style` | 只读 | `TextStyle \| undefined` |  |
| `lineGap` | `setLineGap()` | `number` | 行间额外的间距 |
| `lines` | 只读 | `TextPiece[][]` | 排好的行（每行一串段） |

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->

<!-- api: InlineIcon -->
**创建**

见下方的静态方法。

**属性**

| 属性 | 设置方法 | 类型 | 说明 |
|---|---|---|---|
| `marker` | 只读 | `string` | 写进文字里的记号字符 |
| `texture` | — | `Texture \| undefined` | 贴图图标的原始材质 |
| `advance` | — | `number` | 占的宽度（界面像素）= 边长 + 间距 |

**方法**

| 方法 | 说明 |
|---|---|
| `InlineIcon.of(texture: Texture \| string, size: InlineIconSize = 8, gap = 1)` | 将贴图放到文字里 |
| `toString()` |  |
| `InlineIcon.lookup(ch: string)` | 某个字符是不是行内图标的记号 |
| `InlineIcon.within(text: string)` | 文字里有没有行内图标 |

另有所有控件共有的属性与方法，见 [Element](element.md)。
<!-- /api -->
