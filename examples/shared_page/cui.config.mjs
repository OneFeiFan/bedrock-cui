import {
    ButtonStyle, Color, Grid, Image, Item, ItemCell, Label, Page, ProgressBar, Size, Texture, defineConfig, defineUI,
} from 'bedrock-cui'

const tile = new ButtonStyle({ default: Color.hex('#405468'), hover: Color.hex('#6489ac') })

function layout(side) {
    return ({ title, cells, amount, capacity, pick }) => {
        const gap = 4
        const width = cells.length * side + (cells.length - 1) * gap
        const grid = new Grid(cells.length).setGap(gap).setRect(10, 22, width, side)
        // 空格也有自己的动作，布局变化不会改变传给脚本的槽号。
        grid.add(...cells.map((item, i) =>
            new ItemCell(item, side).setName('cell' + i).setStyle(tile).onClick(pick, i)))
        return new Page().setSize(width + 20, side + 50).add(
            new Image(Texture.SOLID).setColor(Color.hex('#203044')).setSize(Size.full()),
            new Label(title).setRect(10, 8, width, 10),
            new ProgressBar(amount, capacity).setRect(10, side + 33, width, 6),
            grid,
        )
    }
}

export const materials = defineUI({
    id: 'cui_ui:materials',
    props: {
        title: { type: String, default: '材料' },
        cells: { type: Array, of: Item, max: 4, default: [
            { text: '3', icon: 'minecraft:chest' }, null, { text: '8', icon: 'textures/items/apple' },
        ] },
        amount: { type: Number, default: 3 },
        capacity: { type: Number, default: 8 },
    },
    actions: ['pick'],
    page: layout(22),
    pocket: layout(34),
})

export default defineConfig({ namespace: 'demo', screens: [materials], netease: { scriptDir: 'demo/client' } })
