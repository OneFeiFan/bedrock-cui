import {
    Close, Color, Flow, Image, ItemRenderer, Panel, ProgressBar, RichText,
    Slot, SlotGrid, Texture, defineContainer, icon, local,
} from 'bedrock-cui'
import { buttonStyle, switchButton, text } from '../vanilla.mjs'

// 工具格是普通的第 9 格。右边只看它的外观和原生状态，不能在放大图上存取。
export const inspector = defineContainer({
    id: 'lab_bench', title: '工具检查台', slotCount: 15,
    page(profile, slot) {
        const tool = slot(9)
        const tips = local(false)
        const meters = [tool.durability, tool.storage]
        const side = profile === 'pocket' ? 20 : 18
        const exit = new Close().setStyle(buttonStyle).setRect(181, 94, 43, 18)
        exit.default.add(text('关闭'))
        exit.hover.add(text('关闭').setColor(Color.WHITE))
        exit.pressed.add(text('关闭').setColor(Color.WHITE))
        return new Panel().setSize(226, 114).add(
            text('材料').setRect(2, 1, 54, 12),
            new SlotGrid(0, 3, 3).setCellSize(side).setOffset(2, 14),
            text('工具').setRect(69, 1, 32, 12),
            new Slot(9).setCellSize(28).setOffset(69, 14),
            text('样本').setRect(2, 78, 48, 12),
            new SlotGrid(10, 5, 1).setCellSize(side).setOffset(2, 91),

            new Image(Texture.SOLID).setColor(Color.hex('#383838')).setRect(109, 0, 115, 89),
            new Panel().setRect(114, 5, 105, 79).setLayer(2).add(
                new RichText({
                    when: tool.selected, then: '§a已选中工具格', else: '§f工具格预览',
                }, {width: 104, icons: 0}).setRect(0, 0, 104, 12),
                new ItemRenderer(tool.item).setRect(0, 17, 32, 32),
                text(tool.countText).setColor(Color.WHITE).setRect(18, 40, 18, 11).setLayer(3),
                new Flow(meters.map(m => m.visible), {columns: 1, lineGap: 3}, (_, i) => {
                    const m = meters[i]
                    return new Panel().setSize(66, 16).add(
                        text(i ? '§f储量' : '§f耐久').setRect(0, 0, 66, 10),
                        new ProgressBar(m.value, m.max).setRect(0, 11, 66, 5)
                            .setFill(Color.hex(i ? '#5db7ea' : '#82ce49')),
                    )
                }).setRect(38, 15, 66, 35),
                new RichText({
                    when: tips.value, then: `§f试放 ${icon('textures/items/iron_pickaxe')} §f旧镐`,
                    else: `§f来自工具格 ${icon(tool.item, 16)}`,
                }, {width: 105}).setRect(0, 60, 105, 17),
            ),
            switchButton(text('显示提示').setVisible(tips.value.not()), text('返回预览').setVisible(tips.value))
                .onClick(tips.toggle).setRect(109, 94, 68, 18),
            exit,
        )
    },
})
