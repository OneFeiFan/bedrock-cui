import { Button, ButtonStyle, Image, Label } from '../core/element.js'
import type { Expr, PropRef } from '../core/expr.js'
import { ItemRenderer } from './itemRenderer.js'
import { Anchor, Color, Texture } from '../core/values.js'

/** 物品按钮。空位保留点击区域，物品图标和右下角文字随数据更新。 */
export class ItemCell extends Button {
    readonly icon: Image
    readonly caption: Label

    private selection?: Image
    private readonly innerSide: number

    /** 原版格底与高亮。选中条件由页面提供，不改变物品或点击动作。 */
    setSlotStyle(selected: boolean | Expr = false): this {
        const side = this.innerSide
        if (!this.selection) {
            const highlight = (alpha: number) => new Image('textures/ui/highlight_slot')
                .setSize(side, side).setKeepRatio(false).setLayer(3).setAlpha(alpha)
            this.setStyle(new ButtonStyle({
                default: Texture.of('textures/ui/cell_image').withSize(10, 10).withBaseSize(5, 5).withNineslice(1),
            }))
            this.hover.add(highlight(0.24))
            this.pressed.add(highlight(0.38))
            this.selection = highlight(0.26).setColor(Color.hex('#69ff98'))
            this.add(this.selection)
            this.caption.setLayer(5)
        }
        this.selection.setVisible(selected)
        return this
    }

    constructor(item: PropRef, side = 18) {
        super()
        if (!Number.isInteger(side) || side < 12) throw new Error('ItemCell 的边长应为至少 12 的整数')
        this.innerSide = side - 2
        this.setSize(side, side)
        this.icon = new Image(item.icon).setSize(side - 2, side - 2).setVisible(item.icon.ne('')).setLayer(1)
        this.caption = new Label(item).setSize(side - 2, 10).setAlign('right').setLocalize(false)
            .setAnchor(Anchor.BOTTOM_RIGHT).setOffset(-1, -1).setShadow().setLayer(2)
        const { id } = item._itemBinding
        const native = ItemRenderer._bound({ id }).setSize(side - 2, side - 2).setVisible(id.ne(0)).setLayer(1)
        this.add(this.icon, native, this.caption)
    }
}
