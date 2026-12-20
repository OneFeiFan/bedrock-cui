import { Button, Image, Label } from '../core/element.js'
import type { PropRef } from '../core/expr.js'
import { ItemRenderer } from './itemRenderer.js'
import { Anchor } from '../core/values.js'

/** 物品按钮。空位保留点击区域，物品图标和右下角文字随数据更新。 */
export class ItemCell extends Button {
    readonly icon: Image
    readonly caption: Label

    constructor(item: PropRef, side = 18) {
        super()
        if (!Number.isInteger(side) || side < 12) throw new Error('ItemCell 的边长应为至少 12 的整数')
        this.setSize(side, side)
        this.icon = new Image(item.icon).setSize(side - 2, side - 2).setVisible(item.icon.ne('')).setLayer(1)
        this.caption = new Label(item).setSize(side - 2, 10).setAlign('right').setLocalize(false)
            .setAnchor(Anchor.BOTTOM_RIGHT).setOffset(-1, -1).setShadow().setLayer(2)
        const { id } = item._itemBinding
        const native = ItemRenderer._bound({ id }).setSize(side - 2, side - 2).setVisible(id.ne(0)).setLayer(1)
        this.add(this.icon, native, this.caption)
    }
}
