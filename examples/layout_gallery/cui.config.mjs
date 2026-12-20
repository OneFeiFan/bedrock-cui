import {
    Align, Button, ButtonStyle, Color, Column, Grid, Image, ItemRenderer, Justify,
    Label, Page, Panel, Row, Size, Texture, defineConfig, defineUI,
} from 'bedrock-cui'

const blocks = [
    ['minecraft:crafting_table', '工作台'],
    ['minecraft:furnace', '熔炉'],
    ['minecraft:chest', '箱子'],
    ['minecraft:stonecutter_block', '切石机'],
    ['minecraft:grass_block', '草方块'],
]
const background = color => new Image(Texture.SOLID).setColor(Color.hex(color)).setKeepRatio(false).setSize(Size.full())
const tile = new ButtonStyle({ default: Color.hex('#284658'), hover: Color.hex('#34667a'), pressed: Color.hex('#1d3743') })
const featured = new ButtonStyle({ default: Color.hex('#256456'), hover: Color.hex('#328573'), pressed: Color.hex('#194a40') })

// 每列 58 像素，每行 40 像素。第一张卡片同时占用两列及中间的 5 像素。
export const gallery = defineUI({
    id: 'cui_ui:gallery',
    actions: ['pick'],
    page({ pick }) {
        const grid = new Grid(3).setSize(184, 85).setGap(5)
        for (const [i, [id, title]] of blocks.entries()) {
            const side = i === 0 ? 32 : 22
            const content = i === 0 ? new Row() : new Column()
            const card = new Button().setName('card' + i).setSize(i === 0 ? 121 : 58, 40)
                .setStyle(i === 0 ? featured : tile).onClick(pick, id)
                .add(content.setSize(Size.full()).setJustify(Justify.CENTER).setAlign(Align.CENTER).setGap(2).add(
                    new ItemRenderer(id).setSize(side, side).setLayer(1),
                    new Label(title),
                ))
            if (i === 0) card.setGridSpan(2)
            grid.add(card)
        }

        const tags = new Row().setWidth(184).setWrap().setGap(4).setLineGap(3)
        for (const [title, width] of [['合成', 36], ['冶炼', 36], ['储物', 36], ['石材加工', 58], ['自然方块', 58]]) {
            tags.add(new Panel().setSize(width, 14).add(background('#243641'), new Label(title).setColor(Color.hex('#a4d5ca'))))
        }

        return new Page().setSize(204, 158).add(background('#14232e'),
            new Column().setSize(Size.full()).setPadding(10).setGap(6).add(
                new Row().setSize(184, 10).setJustify(Justify.SPACE_BETWEEN).add(
                    new Label('方块图鉴'), new Label('共 5 种').setColor(Color.hex('#a4d5ca'))),
                grid, tags,
            ))
    },
})

export default defineConfig({ namespace: 'demo', screens: [gallery], netease: { scriptDir: 'demo/client' } })
