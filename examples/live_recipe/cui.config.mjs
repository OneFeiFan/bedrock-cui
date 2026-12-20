import {
    Anchor, Button, ButtonStyle, Color, Flow, Image, Item, ItemCell, Label, Page, RichText, Texture,
    defineConfig, defineUI, icon,
} from 'bedrock-cui'
import assets from '../item_icons/cui.config.mjs'

const slot = new ButtonStyle({ default: Color.hex('#304c60'), hover: Color.hex('#466c7d'), pressed: Color.hex('#244353') })
const filter = new ButtonStyle({ default: Color.hex('#176557'), hover: Color.hex('#248474') })
const parts = [
    { icon: 'demo:core', text: '3' }, null,
    { icon: 'demo:spark', text: '8' }, { icon: 'demo:processor', text: '1' },
    { icon: 'demo:chip', text: '2' }, null,
]

export const recipe = defineUI({
    id: 'cui_ui:live_recipe',
    props: {
        title: { type: String, default: '材料清单' },
        stock: { type: Array, of: Item, max: 6, default: parts },
    },
    state: () => ({ selected: -1, stacked: false }),
    computed: {
        // 过滤时保留原始下标。Flow 会将有值项向前排列。
        shown() {
            return Array.from({length: 6}, (_, i) => {
                const part = this.stock[i]
                return !this.stacked || Number(part?.text) > 1 ? part : null
            })
        },
        notice() {
            const part = this.shown[this.selected]
            if (!part) return '点击左边的材料，查看数量和原来的槽号。'
            return `§b原槽号 ${this.selected}§r\n库存 ${icon(part.icon, 16)} × ${part.text}，合成需 ${icon('demo:spark')} × 2`
        },
        mode() { return this.stacked ? '显示全部' : '仅显示多件' },
    },
    methods: {
        pick(index) { this.selected = index },
        toggle() { this.stacked = !this.stacked },
    },
    page: ({ title, shown, notice, mode, pick, toggle }) => new Page().setSize(272, 134).add(
        new Image(Texture.SOLID).setSize(272, 134).setColor(Color.hex('#142838')),
        new Label(title).setRect(12, 10, 236, 12).setLocalize(false),
        new Flow(shown, { columns: 3, gap: 4 }, (part, index) =>
            new ItemCell(part, 30).setStyle(slot).onClick(pick, index),
        ).setAnchor(Anchor.TOP_LEFT).setOffset(12, 30).setLayer(1),
        new RichText(notice, { width: 132, lines: 4, icons: 2, lineGap: 2 })
            .setAnchor(Anchor.TOP_LEFT).setOffset(124, 32).setLayer(1),
        new Button().setRect(12, 101, 98, 22).setStyle(filter).onClick(toggle)
            .add(new Label(mode).setSize(94, 10).setAlign('center').setLocalize(false)),
    ),
})

export default defineConfig({
    namespace: 'live_recipe', screens: [recipe],
    textures: ['../item_icons/res'], items: assets.items,
    preview: { viewport: [296, 158] },
})
