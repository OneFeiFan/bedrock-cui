import { Image, Label, Panel } from '../core/element.js'
import { Color, Texture } from '../core/values.js'
import type { ContainerPage } from '../mc/container.js'

/** 只预览工作区几何和槽号，不创建库存或表单动作。 */
export function previewContainer(page: ContainerPage, profile: 'classic' | 'pocket') {
    return page.renderFormSlots((i, side, background) => {
        const cell = new Panel()
        if (background) cell.add(new Image(background).setSize(side, side))
        else cell.add(new Image(Texture.SOLID).setColor(Color.hex('#565656')).setSize(side - 1, side - 1))
        return cell.add(new Label(String(i)).setSize(side, side).setAlign('center').setShadow().setLayer(1))
    }, profile)
}
