// 两端普通页面。卡片可跨列，点击时提交物品标识符。
import {
    Align, Button, Color, Column, Grid, ItemRenderer, Justify, Page, Panel, Row, Size, defineConfig, defineUI,
} from 'bedrock-cui'
import { backdrop, buttonStyle, text } from '../vanilla.mjs'

const blocks = [
    ['minecraft:crafting_table', '工作台'],
    ['minecraft:furnace', '熔炉'],
    ['minecraft:chest', '箱子'],
    ['minecraft:stonecutter_block', '切石机'],
    ['minecraft:grass_block', '草方块'],
]

// 每列 58 像素，每行 40 像素。第一张卡片同时占用两列及中间的 5 像素。
export const gallery = defineUI({
    id: 'cui_ui:gallery',
    actions: ['pick'],
    page({ pick }) {
        const grid = new Grid(3).setSize(184, 85).setGap(5)
        grid.add(blocks.map(([id, title], i) => {
            const large = i === 0
            const side = large ? 32 : 22
            const card = new Button().setName('card' + i).setSize(large ? 121 : 58, 40)
                .setStyle(buttonStyle).onClick(pick, id)
            for (const state of [card.default, card.hover, card.pressed]) {
                const content = large ? new Row() : new Column()
                state.add(content.setSize(Size.full()).setJustify(Justify.CENTER).setAlign(Align.CENTER).setGap(2).add(
                    new ItemRenderer(id).setSize(side, side).setLayer(1),
                    state === card.default ? text(title) : text(title).setColor(Color.WHITE),
                ))
            }
            if (large) card.setGridSpan(2)
            return card
        }))

        const tags = new Row().setWidth(184).setWrap().setGap(4).setLineGap(3)
        for (const [title, width] of [['合成', 36], ['冶炼', 36], ['储物', 36], ['石材加工', 58], ['自然方块', 58]]) {
            tags.add(new Panel().setSize(width, 14).add(text(title)))
        }

        return new Page().setSize(204, 158).add(backdrop(),
            new Column().setSize(Size.full()).setPadding(10).setGap(6).add(
                new Row().setSize(184, 10).setJustify(Justify.SPACE_BETWEEN).add(
                    text('方块图鉴'), text(`共 ${blocks.length} 种`)),
                grid, tags,
            ))
    },
})

export default defineConfig({
    namespace: 'demo',
    screens: [gallery],
    netease: { scriptDir: 'demo/client' },
    textures: ['../cui_toggle_test/vanilla'],
})
