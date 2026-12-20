import {
    Anchor, Color, Image, ItemRenderer, Page, Text, Texture, defineConfig, defineUI, icon,
} from 'bedrock-cui'

// 国际版和网页预览共用外观。网易客户端从已注册的同名物品读取外观。
const items = {
    'demo:core': { block: 'textures/demo/core' },
    'demo:spark': 'textures/demo/spark',
    'demo:processor': { block: 'textures/demo/processor' },
    'demo:chip': 'textures/demo/chip',
}

export const recipe = defineUI({
    id: 'cui_ui:recipe',
    page() {
        const page = new Page().setSize(218, 112)
        page.add(new Image(Texture.SOLID).setSize(218, 112).setColor(Color.hex('#132432')))
        Object.keys(items).forEach((name, i) => {
            page.add(new ItemRenderer(name).setRect(16 + 50 * i, 10, 36, 36).setLayer(1))
        })
        page.add(
            new Text(
                `合成   ${icon('demo:core', 16)} × 1   +   ${icon('demo:spark', 16)} × 2\n` +
                `产出   ${icon('demo:processor', 16)} × 1   +   ${icon('demo:chip')} × 3`,
                176,
            ).setLineGap(4).setAnchor(Anchor.TOP_LEFT).setOffset(30, 59).setLayer(1),
        )
        return page
    },
})

export default defineConfig({ namespace: 'recipes', screens: [recipe], items })
