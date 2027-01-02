// 两端普通页面。方块大图和行内图标读取同一份物品外观。
import { Color, ItemRenderer, Page, Row, Text, TextStyle, defineConfig, defineUI, icon } from 'bedrock-cui'
import { backdrop, closeButton } from '../vanilla.mjs'
import { items } from './materials.mjs'

export const recipe = defineUI({
    id: 'cui_ui:recipe',
    page() {
        const formula = [
            `合成   ${icon('demo:core', 16)} × 1   +   ${icon('demo:spark', 16)} × 2`,
            `产出   ${icon('demo:processor', 16)} × 1   +   ${icon('demo:chip')} × 3`,
        ]
        return new Page().setSize(228, 112).add(
            backdrop(), closeButton(),
            new Row().setRect(16, 12, 186, 36).setGap(14).add(
                Object.keys(items).map(id => new ItemRenderer(id).setSize(36, 36).setLayer(1))),
            new Text(formula.join('\n'), 176, TextStyle.of(Color.hex('#404040')))
                .setRect(26, 58, 176, 44).setLineGap(4).setLayer(1),
        )
    },
})

export default defineConfig({
    namespace: 'recipes',
    screens: [recipe],
    netease: { scriptDir: 'demo/client' },
    items,
    textures: ['res', '../cui_toggle_test/vanilla'],
})
