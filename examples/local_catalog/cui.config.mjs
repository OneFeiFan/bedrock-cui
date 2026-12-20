import {
    Anchor, Button, ButtonStyle, Color, Flow, Image, Item, ItemCell, ItemRenderer, Label,
    Page, Panel, Size, Texture, defineConfig, defineUI, local,
} from 'bedrock-cui'
import assets from '../item_icons/cui.config.mjs'

const theme = {
    tile: new ButtonStyle({ default: Color.hex('#314759'), hover: Color.hex('#496379'), pressed: Color.hex('#207864') }),
    action: new ButtonStyle({ default: Color.hex('#196957'), hover: Color.hex('#27826C') }),
}
const rect = (color, w, h) => new Image(Texture.SOLID).setColor(Color.hex(color)).setSize(w, h)
const text = (value, w) => new Label(value).setSize(w, 10).setAlign('center').setLocalize(false)

// 一个普通函数就能封装带独立开关的组件。调用方传入要展开的内容。
function disclosure(content) {
    const open = local(false)
    return new Panel().setSize(94, 44).add(
        new Button().setRect(0, 0, 94, 20).setStyle(theme.tile).onClick(open.toggle).add(
            text('展开说明', 90).setVisible(open.value.not()),
            text('收起说明', 90).setVisible(open.value),
        ),
        new Panel().setRect(0, 24, 94, 20).setVisible(open.value).add(content),
    )
}

export const catalog = defineUI({
    id: 'cui_ui:local_catalog',
    props: {
        parts: { type: Array, of: Item, max: 4, default: [
            { icon: 'demo:core', text: '3' }, { icon: 'demo:spark', text: '8' },
            { icon: 'demo:processor', text: '1' }, { icon: 'demo:chip', text: '2' },
        ] },
        names: { type: Array, max: 4, default: ['能量核心', '电荷', '处理器', '芯片'] },
        note: { type: String, default: '选好后再确认' },
    },
    actions: ['choose'],
    page({ parts, names, note, choose }) {
        const picked = local(0)
        return new Page().setSize(246, 164).add(
            rect('#142838', 246, 164),
            new Label('材料目录').setRect(14, 10, 90, 12),
            new Flow(parts, { columns: 2, gap: 6 }, (part, i) =>
                new ItemCell(part, 36).setStyle(theme.tile).onClick(picked.select(i)),
            ).setAnchor(Anchor.TOP_LEFT).setOffset(20, 26).setLayer(1),
            disclosure(text(note, 94)).setAnchor(Anchor.TOP_LEFT).setOffset(12, 110).setLayer(1),
            rect('#20384A', 116, 140).setRect(118, 12, 116, 140).setLayer(1),
            // 底板、标题和说明共用。只切换选中的槽位和提交按钮。
            new Panel().setRect(118, 12, 116, 140).setLayer(2).add(
                text('已选材料', 110).setOffset(0, -56),
                ...parts.map((part, i) => new Panel().setSize(Size.full()).setVisible(picked.is(i)).add(
                    new Panel().setSize(116, 140).setVisible(part).add(
                        new ItemRenderer(part).setSize(48, 48).setOffset(0, -19),
                        text(names[i], 112).setOffset(0, 20),
                        new Button().setSize(92, 22).setOffset(0, 46).setStyle(theme.action)
                            .onClick(choose, i).add(text('确认选择', 90)),
                    ),
                    text('这个槽位为空', 112).setVisible(part.present.not()),
                )),
            ),
        )
    },
})

export default defineConfig({
    namespace: 'local_catalog', screens: [catalog], compact: true, items: assets.items,
    textures: ['../item_icons/res'], preview: { viewport: [270, 188] },
})
