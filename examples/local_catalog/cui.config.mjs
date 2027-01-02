// 两端普通页面。选中材料留在客户端，确认时提交原槽号。
import {
    Anchor, Grid, Item, ItemCell, ItemRenderer, Page, Panel, Size, defineConfig, defineUI, local,
} from 'bedrock-cui'
import { backdrop, button, switchButton, text } from '../vanilla.mjs'
import { items } from '../item_icons/materials.mjs'

const centered = (value, width) => text(value).setSize(width, 10).setAlign('center')

// 一个普通函数就能封装带独立开关的组件。调用方传入要展开的内容。
function disclosure(content) {
    const open = local(false)
    return new Panel().setSize(94, 44).add(
        switchButton(
            centered('展开说明', 90).setVisible(open.value.not()),
            centered('收起说明', 90).setVisible(open.value),
        ).setRect(0, 0, 94, 20).onClick(open.toggle),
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
        note: { type: String, default: '点击图标，再确认' },
    },
    actions: ['choose'],
    page({ parts, names, note, choose }) {
        const picked = local(0)
        return new Page().setSize(246, 164).add(
            backdrop(),
            centered('点选一种材料', 96).setRect(11, 11, 96, 12),
            // 目录位置固定。切换选择时，四个格子保持原位。
            new Grid(2).setGap(6).setRect(20, 26, 78, 78).setLayer(1).add(parts.map((part, i) =>
                new ItemCell(part, 36).setName('part' + i).setSlotStyle(picked.is(i)).onClick(picked.select(i)),
            )),
            disclosure(centered(note, 94)).setAnchor(Anchor.TOP_LEFT).setOffset(12, 110).setLayer(1),
            // 底板、标题和说明共用。只切换选中的槽位和提交按钮。
            new Panel().setRect(118, 12, 116, 140).setLayer(2).add(
                backdrop(),
                centered('已选材料', 110).setOffset(0, -54).setLayer(1),
                parts.map((part, i) => new Panel().setSize(Size.full()).setVisible(picked.is(i)).setLayer(1).add(
                    new Panel().setSize(116, 140).setVisible(part).add(
                        new ItemRenderer(part).setSize(48, 48).setOffset(0, -19),
                        centered(names[i], 112).setOffset(0, 20),
                        button('确认选择').setSize(92, 22).setOffset(0, 46).onClick(choose, i),
                    ),
                    centered('这个槽位为空', 112).setVisible(part.present.not()),
                )),
            ),
        )
    },
})

export default defineConfig({
    namespace: 'local_catalog',
    screens: [catalog],
    netease: { scriptDir: 'demo/client' },
    compact: true,
    items,
    textures: ['../item_icons/res', '../cui_toggle_test/vanilla'],
    preview: { viewport: [270, 188] },
})
