import test from 'node:test'
import assert from 'node:assert/strict'
import { Button, ContainerPage, Item, ItemCell, Label, Page, Slot, compileContainer, defineUI } from 'bedrock-cui'
import { drawOrder, layout } from '../dist/layout/engine.js'
import { finalize } from '../dist/core/element.js'
import { CuiApp } from 'bedrock-cui/node'
import { compileNeteaseScreen } from 'bedrock-cui/netease'
import { page } from '../examples/native_container/page.mjs'
import { wide } from '../examples/native_container/wide.mjs'
import { picker } from '../examples/native_container/picker.mjs'
import config, { form } from '../examples/native_container/cui.config.mjs'
import gallery, { form as bench } from '../examples/slot_gallery/cui.config.mjs'

test('同一份十五格布局复用分组和原槽号，普通页面不改写原生容器', () => {
    const native = compileContainer(page, 'netease', 'standalone')
    const { root, manifest } = form.build()
    const { buttons, icons } = form.previewForm(manifest)
    const boxes = drawOrder(layout(finalize(root), {
        viewport: [320, 212],
        data: (name, src, scope) => (name === '#form_button_text' ? buttons : icons)[scope.collection?.index] ?? '',
    }))
    const origin = boxes[0].rect
    const at = name => {
        const r = boxes.find(b => b.node.name === name).rect
        return [r.x - origin.x, r.y - origin.y, r.w, r.h]
    }
    assert.deepEqual(at('slot_0'), [7,33,18,18])
    assert.deepEqual(at('slot_9'), [77,51,18,18])
    assert.deepEqual(at('slot_14'), [151,60,18,18])
    assert.deepEqual(compileContainer(page, 'netease', 'standalone'), native)
    assert.deepEqual(form.build().manifest, manifest)
})

test('普通页面投影沿用宽版原生布局的槽位尺寸、位置与分组', () => {
    for (const profile of ['classic','pocket']) {
        const form = picker(wide, [], wide.title, profile)
        const {root, manifest} = form.build()
        assert.deepEqual(manifest.buttons.map(b=>b.method),['__close'])
        assert.deepEqual(compileNeteaseScreen(form).issues,[])
        const boxes = drawOrder(layout(finalize(root), {viewport:root.size.toJSON()}))
        const at = i => {
            const {x,y,w,h} = boxes.find(b=>b.node.name === 'slot_' + i).rect
            return [x-7,y-20,w,h]
        }
        assert.deepEqual(at(0),profile==='classic' ? [4,22,18,18] : [0,15,26,26])
        assert.deepEqual(at(9),profile==='classic' ? [92,37,26,26] : [131,15,26,26])
        assert.deepEqual(at(14),profile==='classic' ? [208,51,22,22] : [162,99,22,22])
    }
})

test('非顺序槽号直接交给普通页面动作，两个平台收到相同下标', () => {
    const reversed = new ContainerPage('reversed', '小盒', 2).add(new Slot(1), new Slot(0).setOffset(18,0))
    const screen = defineUI({
        id:'cui_ui:reversed',
        props:{ cells:{ type:Array, of:Item, max:2 } },
        actions:['pick'],
        page:({cells,pick}) => new Page().add(reversed.renderSlots(i => new ItemCell(cells[i]).onClick(pick,i))),
    })
    const { manifest } = screen.build()
    assert.deepEqual(manifest.buttons.map(b => [b.method, b.args]), [['pick',[1]],['pick',[0]]])
    const ne = compileNeteaseScreen(screen)
    assert.deepEqual(ne.issues, [])
    assert.match(ne.python, /OnAction\('pick', json.loads\("\[1\]"\)\)[\s\S]*OnAction\('pick', json.loads\("\[0\]"\)\)/)
    const shared = new Label('同一对象')
    assert.throws(() => reversed.renderSlots(() => shared), /独立的控件/)
    assert.throws(() => reversed.renderSlots(() => null), /独立的控件/)
    assert.throws(() => compileContainer(reversed, 'bedrock', 'form'), /defineUI.*renderSlots/)
    assert.throws(() => compileContainer(reversed, 'netease', 'form'), /defineUI/)
    assert.throws(() => compileContainer(reversed, 'bedrock', 'block', {inventory:true}), /表单选项/)
    assert.throws(() => compileContainer(reversed.add(new Button()), 'bedrock'), /表单/)
})

test('15 格和 27 格示例均在客户端切换，表单只提交关闭动作', () => {
    for (const [cfg, screen, count] of [[config, form, 15], [gallery, bench, 27]]) {
        const result = CuiApp.fromConfig(cfg).compile()
        assert.deepEqual(result.issues, [])
        const manifest = result.screens[screen.id]
        assert.equal(manifest.local, true)
        assert.deepEqual(manifest.buttons.map(b => b.method), ['__close'])
        assert.deepEqual(manifest.data.map(d => [d.name,d.slots.length]), [['cells',count]])
        const panel = result.files['ui/' + cfg.namespace + '.json']
        assert.ok(panel)
        assert.doesNotMatch(JSON.stringify([panel, result.files['ui/server_form.json']]), /cui_moves_|common\.container_item|netease_ui_container|container_items/)
        const { buttons, icons } = screen.previewForm(manifest)
        assert.equal(buttons.length, 2 * count + 1)
        const nodes = finalize(screen.build().root)
        const draw = selected => drawOrder(layout(nodes, {
            viewport:[320,212], toggleChecked:n => n.name === selected,
            data(name, src, scope) {
                if (src.kind === 'control') return src.control === selected
                return (name === '#form_button_text' ? buttons : icons)[scope.collection?.index] ?? ''
            },
        }))
        const toggles = draw().filter(b => b.node.type === 'toggle')
        assert.equal(toggles.length, count)
        for (const k of [0, count - 1]) {
            const boxes = draw(toggles[k].node.name)
            const lit = boxes.filter(b => b.texture === 'textures/ui/highlight_slot')
            assert.ok(lit.length && lit.every(b => b.node.path.includes('/slot_' + k + '/')))
        }
        assert.deepEqual(compileNeteaseScreen(screen).issues, [])
    }
})

test('桌面木桶有完整的根面板、CUI 工作区和单个原版网格', async () => {
    const { barrelFiles } = await import('../examples/slot_gallery/barrel.mjs')
    const output = barrelFiles()
    const patch = output['ui/cui_sorting_barrel.json']
    const body = output['ui/cui_sorting_body.json']
    assert.equal(patch.namespace, 'chest')
    assert.equal(patch.barrel_panel.type, 'panel')
    const tree = JSON.stringify(patch.barrel_panel)
    assert.ok(tree.includes('body@' + body.namespace + '.body'))
    assert.match(tree, /整理台 · 原生木桶/)
    assert.match(tree, /inventory_panel_bottom_half_with_label/)
    assert.match(tree, /hotbar_grid_template/)
    const grids = body.body.controls.flatMap(c => c['storage@chest.small_chest_grid'] ?? [])
    assert.deepEqual(grids, [{ offset:[0,16], size:[162,54] }])
    assert.doesNotMatch(JSON.stringify(output), /collection_index|barrel_screen|modifications|form_buttons/)
})
