// 国际版表单。过滤列表后的位置会变，提交给脚本的槽号保持不变。
import {
    Anchor, Color, Flow, Image, Item, ItemCell, Page, RichText, Texture,
    defineConfig, defineUI, icon,
} from 'bedrock-cui'
import { backdrop, button, text } from '../vanilla.mjs'
import { items } from '../item_icons/materials.mjs'

const parts = [
    { icon: 'demo:core', text: '3' }, null,
    { icon: 'demo:spark', text: '8' }, { icon: 'demo:processor', text: '1' },
    { icon: 'demo:chip', text: '2' }, null,
]

export const recipe = defineUI({
    id: 'cui_ui:live_recipe',
    props: {
        title: { type: String, default: '材料清单' },
        stock: { type: Array, of: Item, max: parts.length, default: parts },
    },
    state: () => ({ selected: -1, stacked: false }),
    computed: {
        // 过滤时保留原始下标。Flow 会将有值项向前排列。
        shown() {
            return Array.from({ length: parts.length }, (_, i) => {
                const part = this.stock[i]
                return !this.stacked || Number(part?.text) > 1 ? part : null
            })
        },
        notice() {
            const part = this.shown[this.selected]
            if (!part) return '点击左侧材料\n查看库存和合成用量'
            return `§b原槽号 ${this.selected}§r\n库存 ${icon(part.icon, 16)} × ${part.text}\n合成需 ${icon('demo:spark')} × 2`
        },
        mode() { return this.stacked ? '显示全部' : '仅显示多件' },
    },
    methods: {
        pick(index) { this.selected = index },
        toggle() { this.stacked = !this.stacked },
    },
    page: ({ title, shown, selected, notice, mode, pick, toggle }) => new Page().setSize(272, 134).add(
        backdrop(),
        text(title).setRect(12, 10, 236, 12),
        new Image(Texture.SOLID).setRect(116, 26, 150, 98).setKeepRatio(false).setColor(Color.hex('#353535')),
        new Flow(shown, { columns: 3, gap: 4 }, (part, index) =>
            new ItemCell(part, 30).setName('material' + index).setSlotStyle(selected.number.eq(index)).onClick(pick, index),
        ).setAnchor(Anchor.TOP_LEFT).setOffset(12, 30).setLayer(1),
        new RichText(notice, { width: 132, lines: 4, icons: 2, lineGap: 2 })
            .setAnchor(Anchor.TOP_LEFT).setOffset(124, 32).setLayer(1),
        button(text(mode).setSize(94, 10).setAlign('center')).setRect(12, 101, 98, 22).onClick(toggle),
    ),
})

export default defineConfig({
    namespace: 'live_recipe',
    screens: [recipe],
    compact: true,
    items,
    textures: ['../item_icons/res', '../cui_toggle_test/vanilla'],
    preview: { viewport: [296, 158] },
})
