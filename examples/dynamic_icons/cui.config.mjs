import {
    Button, ButtonStyle, Color, Image, Item, ItemCell, ItemRenderer, Label, Page, Text, Texture, defineConfig, defineUI, icon,
} from 'bedrock-cui'
import recipeConfig from '../item_icons/cui.config.mjs'

// 国际版点击切换。大图、行内图标、物品格共用一个计算属性。
const choices = [
    { icon: 'demo:core', text: '3' },
    { icon: 'demo:spark', text: '8' },
    { icon: 'minecraft:chest', text: '1' },
    { icon: 'textures/demo/chip', text: '2' },
    null,
]

const slot = new ButtonStyle({ default: Color.hex('#2c485c'), hover: Color.hex('#45687e') })
const next = new ButtonStyle({ default: Color.hex('#1a685f'), hover: Color.hex('#25877b'), pressed: Color.hex('#155550') })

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
        new Image(Texture.SOLID).setSize(210, 88).setColor(Color.hex('#132432')),
        new ItemRenderer(material).setRect(16, 18, 48, 48).setLayer(1),
        new Text(`材料 ${icon(material, 16)}`, 78).setRect(84, 14, 78, 16).setLayer(1),
        new ItemCell(material, 26).setStyle(slot).setRect(168, 10, 26, 26).onClick(change),
        new Button().setStyle(next).setRect(84, 48, 110, 24).onClick(change).add(new Label('切换材料')),
    ),
})

export default defineConfig({
    namespace: 'dynamic_icons',
    screens: [switcher],
    preview: { viewport: [236, 116] },
    textures: ['../item_icons/res'],
    items: recipeConfig.items,
})
