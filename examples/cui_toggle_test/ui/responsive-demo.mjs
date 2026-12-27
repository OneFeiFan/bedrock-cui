// 拉伸窗口，观察占满剩余高度的正文、可滚动说明和固定底栏。
import {
    Align, Anchor, Button, ButtonStyle, Close, Color, Column, Image, ItemRenderer,
    Justify, Label, Length, Page, Panel, Row, Scroll, Size, Texture, TextStyle, defineUI,
} from 'bedrock-cui'

export const Textures = {
    FRAME: Texture.of('textures/ui/purpleBorder').withSize(16, 16).withBaseSize(16, 16).withNineslice(4),
    CELL: Texture.of('textures/ui/cell_image').withSize(10, 10).withBaseSize(5, 5).withNineslice(1),
    LINE: Texture.of('textures/cui_test/line').withSize(1, 1),
    SWORD: 'textures/items/diamond_sword',
    DIAMOND: 'textures/items/diamond',
    STICK: 'textures/items/stick',
}

export const Styles = {
    TITLE: TextStyle.of(Color.WHITE).withShadow(),
    BODY: TextStyle.of(Color.hex('#d4d4d4')).withShadow(),
    MUTED: TextStyle.of(Color.hex('#9a9a9a')).withShadow(),
    VALUE: TextStyle.of(Color.hex('#7ee08a')).withShadow(),
    BUTTON: TextStyle.of(Color.WHITE).withShadow(),
}


const slot = icon => new Panel().setSize(22, 22).add(
    new Image(Textures.CELL).setSize(Size.full()),
    new ItemRenderer(icon).setSize(16, 16).setLayer(2),
)
const divider = () => new Image(Textures.LINE).setKeepRatio(false).setHeight(1).setAlpha(0.6)
const stat = (name, value) => new Row().setHeight(10).setAlign(Align.CENTER).add(
    new Label(name, Styles.MUTED).setGrow(), new Label(value, Styles.VALUE),
)
const style = new ButtonStyle({ default: Textures.CELL, hover: Color.hex('#346e37'), pressed: Color.hex('#235228') })

const DESCRIPTION = '钻石剑是钻石制成的近战武器，攻击伤害与耐久都很高。可以附魔锋利、抢夺、火焰附加等；在铁砧上用钻石修复。'
    + '这段文字没有预先折行：它拉满正文的宽度，屏幕变窄时由引擎重新折行。'

function recipePage({ recipe: showRecipe }) {

    // 卡片宽 92%、高 88%，上下限 220×128 ～ 560×320，居中。
    const card = new Panel().setName('card')
        .setSize(Length.pct(92), Length.pct(88))
        .setMinSize(220, 128).setMaxSize(560, 320)
        .setAnchor(Anchor.CENTER)
    card.add(new Image(Textures.FRAME).setSize(Size.full()))

    const content = new Column().setName('content').setSize(Size.full()).setPadding(7).setGap(4)

    // 标题栏：图标 | 名字（伸展）| 稀有度
    const header = new Row().setName('header').setHeight(22).setGap(6).setAlign(Align.CENTER)
    header.add(slot(Textures.SWORD), new Label('钻石剑', Styles.TITLE).setGrow(), new Label('§7稀有度 §b稀有', Styles.MUTED))

    // 正文：左栏属性（定宽 84）| 右栏说明 + 合成材料（伸展）。右栏是 Scroll：屏幕小、文字折成很多行时可以滚动，
    // 而不是溢出去压住底栏。
    const body = new Row().setName('body').setGap(8).setGrow()
    const stats = new Column().setName('stats').setWidth(84).setGap(2)
    stats.add(stat('攻击伤害', '7'), stat('耐久', '1561'), stat('材料', '钻石'))
    const detail = new Scroll().setName('detail').setGap(4).setGrow()
    const recipe = new Row().setName('recipe').setHeight(22).setGap(2)
    recipe.add(slot(Textures.DIAMOND), slot(Textures.DIAMOND), slot(Textures.STICK))
    detail.add(new Label(DESCRIPTION, Styles.BODY).setName('desc'), new Label('合成材料', Styles.MUTED), recipe)
    body.add(stats, detail)

    // 底栏：按钮靠右
    const footer = new Row().setName('footer').setHeight(15).setGap(4).setJustify(Justify.END)
    footer.add(
        new Close().setSize(42, 15).setStyle(style).add(new Label('取消', Styles.BUTTON)),
        new Button().setSize(56, 15).setStyle(style).onClick(showRecipe).add(new Label('查看配方', Styles.BUTTON)),
    )

    content.add(header, divider(), body, divider(), footer)
    card.add(content)
    return new Page().add(card, new ScreenRuler())
}

/**
 * 屏幕标尺：沿上边、左边每 50 界面像素一个刻度，每 100 标数字。屏幕边缘露出的最后一个数字 ≈ 屏幕的界面像素尺寸——
 * 基岩版按窗口大小自动选界面缩放，拖窗口时界面像素数大致不变；调「界面缩放」或改长宽比时它才变，看这里就知道变了多少。
 */
class ScreenRuler extends Panel {
    constructor() {
        super()
        this.setName('ruler').setSize(Size.full()).setLayer(60)
        for (let x = 50; x <= 1200; x += 50) {
            this.add(new Image(Textures.LINE).setKeepRatio(false).setSize(1, x % 100 ? 3 : 6).setAnchor(Anchor.TOP_LEFT).setOffset(x, 0))
            if (x % 100 === 0) this.add(new Label(`${x}`, Styles.MUTED).setAnchor(Anchor.TOP_LEFT).setOffset(x + 2, 1))
        }
        for (let y = 50; y <= 800; y += 50) {
            this.add(new Image(Textures.LINE).setKeepRatio(false).setSize(y % 100 ? 3 : 6, 1).setAnchor(Anchor.TOP_LEFT).setOffset(0, y))
            if (y % 100 === 0) this.add(new Label(`${y}`, Styles.MUTED).setAnchor(Anchor.TOP_LEFT).setOffset(2, y + 1))
        }
    }
}

export default defineUI({
    id: 'cui_ui:responsive',
    actions: ['recipe'],
    page: recipePage,
})
