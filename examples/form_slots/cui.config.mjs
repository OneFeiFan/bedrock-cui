// 两端普通页面。只提交槽号，脚本确认后再更新演示数据。
import { Color, Grid, Image, Item, ItemCell, Page, Texture, defineConfig, defineUI } from 'bedrock-cui'
import { backdrop, closeButton, text } from '../vanilla.mjs'

export function initialTray() {
    return {
        cells: [{ icon: 'textures/items/diamond', text: '3' }, null, null, { icon: 'minecraft:chest', text: '1' }],
        selected: -1, hint: '点选物品，再点空位',
    }
}
const initial = initialTray()

// 一份页面、四个固定槽号。第 3 格只读，空位仍保留点击区域。
export const createTray = () => defineUI({
    id: 'cui_ui:tray',
    props: {
        cells: { type: Array, of: Item, max: 4, default: initial.cells },
        selected: { type: Number, default: initial.selected },
        hint: { type: String, default: initial.hint },
    },
    actions: ['tap'],
    page({ cells, selected, hint, tap }) {
        return new Page().setSize(168, 90).add(
            backdrop(), closeButton(),
            text('点选物品 · 演示').setRect(12, 8, 128, 12),
            new Grid(4).setGap(4).setRect(14, 24, 140, 32).add(cells.map((item, i) => {
                const cell = new ItemCell(item, 32).setSlotStyle(selected.number.eq(i))
                    .setEnabled(i !== 3).onClick(tap, i)
                if (i === 3) cell.add(new Image(Texture.SOLID).setSize(30, 30).setAlpha(0.45)
                    .setLayer(4).setColor(Color.hex('#141414')))
                return cell
            })),
            text('只读').setRect(122, 58, 32, 10).setAlign('center'),
            text(hint).setRect(10, 72, 148, 10).setAlign('center'),
        )
    },
})

export const tray = createTray()

export default defineConfig({
    namespace: 'tray',
    screens: [tray],
    netease: { scriptDir: 'demo/client' },
    textures: ['../cui_toggle_test/vanilla'],
})
