import test from 'node:test'
import assert from 'node:assert/strict'
import {
    Anim, Button, ContainerPage, Draggable, Image, Label, Panel, ProgressBar, Router, Row, Scroll, Slot, Tabs,
    Toggle, compileContainer, defineContainer, defineUI, local, ref,
} from 'bedrock-cui'
import { drawOrder, layout } from '../dist/layout/engine.js'
import { finalize } from '../dist/core/element.js'
import { CuiApp } from 'bedrock-cui/node'
import { compileNeteaseScreen } from 'bedrock-cui/netease'
import { checklist } from '../examples/native_container/local.mjs'

function collect(node, key) {
    if (!node || typeof node !== 'object') return []
    return Object.entries(node).flatMap(([k,v]) => [...(key === k ? [v] : []), ...collect(v, key)])
}

test('清单两种布局和三个宿主都保留 15 个真槽，本地分页、勾选与进度不占表单按钮', () => {
    for (const [target, host, collection] of [
        ['bedrock','block','container_items'], ['netease','block','netease_container'],
        ['netease','standalone','netease_ui_container'],
    ]) {
        const result = compileContainer(checklist, target, host)
        assert.deepEqual(result.issues, [])
        const file = Object.values(result.files).find(json => json.body)
        assert.ok(Object.values(file).some(v => v.anim_type === 'alpha'))
        assert.deepEqual([...result.textures['textures/bedrock_cui/solid.png'].slice(0, 4)], [137,80,78,71])
        for (const body of [file.body, file.pocket_body]) {
            assert.deepEqual(collect(body, 'collection_index'), Array.from({length:15}, (_, i) => i))
            assert.deepEqual(collect(body, 'collection_name'), Array(15).fill(collection))
            assert.equal(collect(body, '$radio_toggle_group').filter(v => !v).length, 3)
            assert.equal(collect(body, '$toggle_default_state').filter(Boolean).length, 2, '清单锚点和入口都有显式初值')
            assert.ok(collect(body, 'source_property_name').some(s => /^\(not .*__help_toggle_state or .*_help_l1_toggle_state\)\)$/.test(s)),
                '重开单选组没有选中项时显示清单，选中说明时隐藏清单')
            const [progress] = collect(body, 'progress')
            assert.equal(new Set(collect(progress, 'source_control_name')).size, 3)
            // 26.71 会把同一条绑定里的 (a+b+c)*34 算成 a+b+c*34。
            // 每层先读齐三个开关，把合计独立绑定，再判断满格或换算像素。
            const views = collect(progress, 'bindings').flat()
            const sums = views.filter(b => b.target_property_name?.startsWith('#cui_sum_'))
            assert.ok(sums.length > 0)
            for (const sum of sums) {
                assert.equal(sum.source_property_name.match(/_toggle_state/g)?.length, 3)
                assert.ok(views[views.indexOf(sum) + 1].source_property_name.includes(sum.target_property_name))
            }
            for (const b of views.filter(b => ['#visible','#anchored_offset_value_x'].includes(b.target_property_name))) {
                assert.match(b.source_property_name, /#cui_sum_/)
                assert.doesNotMatch(b.source_property_name, /not \(not|_toggle_state/)
            }
            assert.ok(collect(progress, 'target_property_name').includes('#anchored_offset_value_x'))
            assert.deepEqual(collect(progress, '#anchored_offset_value_y'), [0,0])
            assert.ok(collect(body, 'renderer').includes('inventory_item_renderer'))
            assert.doesNotMatch(JSON.stringify(body), /form_button|#form_text|#title_text/)
        }
    }
})

const make = page => defineContainer({id: 'box', title: '箱', slotCount: 1, page})
test('同一个单选进度组件在两端普通页面和原生方块中都只读本地状态', () => {
    const choice = () => {
        const step = local('first')
        return new Panel().setSize(96,32).add(
            new Button().setRect(0,0,40,18).onClick(step.select('first')),
            new Button().setRect(48,0,40,18).onClick(step.select('last')),
            new ProgressBar(step.is('last').times(3).plus(1),4).setRect(0,22,88,6),
        )
    }
    const ui = defineUI({id:'cui_ui:steps', page: choice})
    const bed = CuiApp.fromConfig({namespace:'steps',screens:[ui]}).compile()
    const net = compileNeteaseScreen(ui)
    const box = make(() => new Panel().setSize(128,36).add(new Slot(0),choice().setOffset(12,0)))
    for (const root of [bed.files['ui/steps.json'], net.json,
        ...['bedrock','netease'].map(t => compileContainer(box,t).files['ui/cui_container_box.json'].body)]) {
        assert.ok(collect(root,'source_property_name').includes('#toggle_state'))
        assert.ok(collect(root,'target_property_name').includes('#anchored_offset_value_x'))
    }
    assert.deepEqual(bed.screens[ui.id].buttons, [])
})

test('直接使用 local 的页面可重复展开，勾选和取消只改变进度，不改变槽位', () => {
    const box = make(() => {
        const a = local(false), b = local(false)
        return new Panel().setSize(120, 40).add(
            new Slot(0), new Button().setRect(24,0,40,18).onClick(a.toggle),
            new Button().setRect(70,0,40,18).onClick(b.toggle),
            new ProgressBar(a.value.times(1).plus(b.value.times(1)), 2).setRect(0,24,100,6),
        )
    })
    const first = compileContainer(box, 'bedrock')
    for (const profile of ['classic', 'pocket']) {
        const tree = finalize(box.renderSlots(() => new Panel(), profile))
        for (const [a,b,width] of [[false,false,0],[true,false,50],[true,true,100],[false,true,50]]) {
            const boxes = drawOrder(layout(tree, {viewport:[120,40], data: (_,s) => s.control.endsWith('_0_0') ? a : b}))
            const fill = boxes.find(x => x.node.type === 'image' && x.node.path.includes('/layer0/'))
            assert.equal(fill.rect.x + fill.rect.w - fill.clip.x, width)
            assert.deepEqual(boxes.find(x => x.node.name === 'slot_0').rect, {x:0,y:0,w:18,h:18})
        }
    }
    assert.deepEqual(compileContainer(box, 'bedrock'), first)
    assert.throws(() => new ProgressBar(ref('#x'), 0), /正整数/)
})

test('Pocket 换算所有开关状态、常量进度和循环动画，说明区可滚动或拖动', () => {
    const t = new Toggle('mode',0).setName('mode').setRect(24,0,40,20)
    for (const state of Object.values(t.slots())) state.add(new Label('x').setName('mark').setRect(2,2,20,10))
    const anim = Anim.offset([0,0],[10,5],1).loop()
    const box = new ContainerPage('box','箱',1).setSize(100,80).add(
        new Slot(0), t, new ProgressBar(1,4).setRect(0,24,80,4),
        new Image('textures/ui/arrow_inactive').setRect(72,0,10,10).setAnims(anim),
        new Scroll().setRect(0,34,44,30).add(new Label('备注').setSize(25,12)),
        new Draggable().setRect(50,34,36,20).add(new Label('便签')),
    )
    const json = compileContainer(box, 'netease').files['ui/cui_container_box.json']
    const marks = collect(json.pocket_body,'mark')
    assert.equal(marks.length,8)
    for (const mark of marks) assert.deepEqual(mark.size,['50%','50%'])
    assert.ok(collect(json.pocket_body,'offset').some(([x]) => x === '-75%'))
    assert.deepEqual(collect(json.pocket_body,'draggable'),['both'])
    assert.equal(collect(json.pocket_body,'$scrolling_content').length,1)
    assert.deepEqual(json.anim0.to,[10,5])
    assert.deepEqual(json.anim1.to,['10%','6.25%'])
    assert.equal(json.anim1.next,'@cui_container_box.anim1')
})

test('阻止用状态、重排、动画和分页藏槽，拒绝服务端路由及表单绑定', () => {
    const compile = (...controls) => compileContainer(new ContainerPage('box','箱',1).add(...controls), 'bedrock')
    const t = new Toggle('bad',0)
    t.checked.add(new Slot(0))
    assert.throws(() => compile(t), /状态/)
    assert.throws(() => compile(new Tabs({a: () => new Panel().add(new Slot(0))})), /Tabs/)
    assert.throws(() => compile(new Row().add(new Label('A').setVisible(ref('#x')),new Slot(0))), /重排/)
    assert.throws(() => compile(new Slot(0).setAnims(Anim.alpha(1,0,1))), /隐藏/)
    assert.throws(() => compile(new Slot(0), new Router({a: () => new Panel()})), /原生容器.*Router/)
    assert.throws(() => compile(new Slot(0), new Label(ref('#form_text'))), /表单数据/)
    assert.throws(() => make(() => { local(true); return new Panel().setSize(30,20) }), /绑定按钮/)
})
