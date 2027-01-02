import { ButtonStyle, Item, ItemCell, Page, defineUI, local } from 'bedrock-cui'
import { backdrop, closeButton, text } from '../vanilla.mjs'

// 同一份工作区在普通页面中只提供显示位置。点格子切换本地高亮，不提交表单。
export function picker(layout, items, title = layout.title, profile = 'classic') {
    return defineUI({
        id: 'cui_ui:picker_' + layout.id,
        props: { cells: { type: Array, of: Item, max: layout.slotCount, default: items } },
        page({ cells }) {
            const selected = local(0)
            const body = layout.renderFormSlots((i, side, background) => {
                const cell = new ItemCell(cells[i], side).setSlotStyle(selected.is(i))
                if (background) cell.setStyle(new ButtonStyle({ default: background }))
                return cell.onClick(selected.select(i))
            }, profile)
            const [width, height] = body.size.toJSON()
            const inner = Math.max(width, 162)
            return new Page().setSize(inner + 14, height + 42).add(
                backdrop(), closeButton(),
                text(title).setRect(7, 6, inner - 18, 12),
                body.setRect(7 + (inner - width) / 2, 20, width, height),
                text('点选格子查看高亮，物品留在原位').setRect(7, height + 25, inner, 12)
                    .setAlign('center'),
            )
        },
    })
}
