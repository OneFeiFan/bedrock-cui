// 国际版表单。切换材料时由一个计算属性同步更新三处图标。
import {
    Color, Item, ItemCell, ItemRenderer, Page, Text, TextStyle, defineConfig, defineUI, icon,
} from 'bedrock-cui'
import { backdrop, button } from '../vanilla.mjs'
import { items } from '../item_icons/materials.mjs'

// 国际版点击切换。大图、行内图标、物品格共用一个计算属性。
const choices = [
    { icon: 'demo:core', text: '3' },
    { icon: 'demo:spark', text: '8' },
    { icon: 'minecraft:chest', text: '1' },
    { icon: 'textures/demo/chip', text: '2' },
    null,
]

const ink = TextStyle.of(Color.hex('#404040'))

export const switcher = defineUI({
    id: 'cui_ui:switcher',
    props: { initial: { type: Item, default: choices[0] } },
    state: () => ({ selected: 0 }),
    computed: {
        material() { return this.selected === 0 ? this.initial : choices[this.selected] },
    },
    methods: {
        change() { this.selected = (this.selected + 1) % choices.length },
    },
    page: ({ material, change }) => new Page().setSize(210, 88).add(
        backdrop(),
        new ItemRenderer(material).setRect(16, 18, 48, 48).setLayer(1),
        new Text(`材料 ${icon(material, 16)}`, 78, ink).setRect(84, 14, 78, 16).setLayer(1),
        new ItemCell(material, 26).setSlotStyle().setRect(168, 10, 26, 26).onClick(change),
        button('切换材料').setRect(84, 48, 110, 24).onClick(change),
    ),
})

export default defineConfig({
    namespace: 'dynamic_icons',
    screens: [switcher],
    items,
    textures: ['../item_icons/res', '../cui_toggle_test/vanilla'],
    preview: { viewport: [236, 116] },
})
