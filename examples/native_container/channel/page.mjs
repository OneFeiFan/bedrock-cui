import { defineContainer, local, Panel, ProgressBar, Raw, ref, SlotGrid } from 'bedrock-cui'
import { switchButton, text } from '../../vanilla.mjs'

// 仅用于核对原生画布的控制器。Raw 写入按钮标识无法为游戏注册事件。
function probe(id, caption, x, y) {
    const controls = ['default', 'hover', 'pressed'].map((name, i) => ({
        [name]: {
            type: 'image', size: ['100%', '100%'], keep_ratio: false,
            texture: 'textures/ui/button_borderless_light' + (i ? name : ''),
            controls: [{label: {type: 'label', layer: 2, text: caption,
                localize: false, color: i ? [1,1,1] : [0.2,0.2,0.2]}}],
        },
    }))
    return new Raw({$pressed_button_name: id, controls}, 'common.button').setRect(x, y, 61, 20)
}

function reading(binding_name, x, y, width = 72) {
    return new Raw({
        type: 'label', text: '---', color: [0.1,0.25,0.6], localize: false,
        bindings: [{binding_name, binding_name_override: '#text', binding_type: 'global'}],
    }).setRect(x, y, width, 12)
}

export function channelPage(target) {
    const netease = target === 'netease'
    const actions = netease
        ? {craft: '#cui_link_craft', startRail: '#cui_link_start_rail'}
        : {craft: 'button.cui_craft', startRail: 'button.cui_start_rail'}
    return defineContainer({
        id: 'lab_bench', title: 'CUI / Channel probe', slotCount: 15,
        hopper: netease ? {input: false, output: false} : undefined,
        page() {
            const flag = local(false)
            const body = new Panel().setSize(256, 112)
            if (netease) {
                body.add(text('Server').setRect(3, 2, 40, 12), reading('#cui_link_reply', 48, 2, 195),
                    new ProgressBar(ref('#cui_link_progress'), 100).setRect(3, 24, 250, 8),
                    text('5% / step').setRect(3, 36, 90, 12))
            } else {
                body.add(
                    text('TITLE').setRect(3, 1, 36, 12), reading('#hud_title_text_string', 43, 1),
                    text('SUB').setRect(124, 1, 25, 12), reading('#hud_subtitle_text_string', 152, 1),
                    text('BAR').setRect(3, 15, 30, 12), reading('#hud_actionbar_text_string', 43, 15),
                    probe('button.jump', 'A Jump', 0, 32), probe('button.sneak', 'B Sneak', 65, 32),
                    probe('button.hotbar_inventory_right', 'C Next', 130, 32),
                    probe('button.form_button_click', 'D Form', 195, 32))
            }
            return body.add(
                probe(actions.craft, 'E Craft', 0, 56), probe(actions.startRail, 'F Rail', 65, 56),
                switchButton(text('Local 0').setVisible(flag.value.not()), text('Local 1').setVisible(flag.value))
                    .onClick(flag.toggle).setRect(130, 56, 61, 20),
                probe('button.menu_exit', 'Exit', 195, 56),
                new SlotGrid(0, 15, 1).setCellSize(16).setOffset(8, 87))
        },
    })
}
