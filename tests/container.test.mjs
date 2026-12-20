import test from 'node:test'
import assert from 'node:assert/strict'
import { Button, ContainerPage, Slot, SlotGrid, compileContainer } from 'bedrock-cui'
import { page } from '../examples/native_container/page.mjs'

const ui = 'ui/cui_container_lab_bench.json'
const route = 'ui/cui_route_lab_bench.json'
function collect(node, key) {
    if (!node || typeof node !== 'object') return []
    return Object.entries(node).flatMap(([k,v]) => [...(key === k ? [v] : []), ...collect(v, key)])
}
test('同一个十五槽页面使用真实容器集合，重复编译不会改写控件树', () => {
    const net = compileContainer(page, 'netease')
    const bed = compileContainer(page, 'bedrock')
    assert.deepEqual(net, compileContainer(page, 'netease'))
    for (const [result, collection] of [[net,'netease_container'],[bed,'container_items']]) {
        const json = result.files[ui]
        assert.deepEqual(result.issues, [])
        assert.deepEqual(collect(json.body,'collection_index'), Array.from({length:15},(_,i)=>i))
        assert.deepEqual(collect(json.body,'collection_name'), Array(15).fill(collection))
        assert.deepEqual(collect(json.body,'$item_collection_name'), Array(15).fill(collection))
        assert.equal(collect(json.body,'item@common.container_item').length,15)
        assert.equal(collect(json.desktop,'hotbar@common.hotbar_grid_template').length,1)
        assert.equal(collect(json.desktop,'inventory@common.inventory_panel_bottom_half_with_label').length,1)
        assert.deepEqual(collect(json.pocket,'$pane_collection'),['combined_hotbar_and_inventory_items'])
        assert.deepEqual(collect(json.pocket,'$container_size'),[36])
        assert.deepEqual(collect(json.pocket,'$scrolling_content'),[json.namespace+'.pocket_body'])
        const pocket = json.pocket_body
        assert.deepEqual(collect(pocket,'text'),['材料','中转','样本'])
        assert.deepEqual(collect(pocket,'collection_index'),collect(json.body,'collection_index'))
        assert.deepEqual(collect(pocket,'$item_collection_name'),Array(15).fill(collection))
        assert.equal(collect(pocket,'item@common.pocket_ui_container_item').length,15)
        const groups = pocket.controls.map(c=>Object.values(c)[0]).filter(c=>c.type==='panel')
        assert.deepEqual(groups.map(g=>collect(g,'collection_index')),[[0,1,2,3,4,5,6,7,8],[9],[10],[11,12,13,14]])
        assert.deepEqual(groups.map(g=>g.offset.map((v,i)=>Math.round(parseFloat(v)*[162,68][i]/100))),
            [[0,13],[70,31],[108,31],[126,22]])
        assert.deepEqual(collect(json.pocket,'$localize_title'), [true])
        assert.doesNotMatch(JSON.stringify(result.files), /form_button|server_form|#form_text/)
    }
    assert.equal(net.block.description.base_block, 'netease_container')
    const config = net.block.components['netease:block_container']
    assert.equal(config.container_size, 15)
    assert.equal(config.screen_name, net.files[ui].namespace+'.screen')
    assert.equal(net.files[ui]['screen@common.inventory_screen_common'].variables.length,2)
    assert.deepEqual(Object.keys(net.files),[ui])
    const host = bed.block.components['minecraft:block_entity'].container
    assert.equal(host.slot_count, 15)
    assert.equal(host.show_ui_on_interaction, true)
    assert.equal(bed.files[route].namespace, 'data_driven_container')
    const [op] = bed.files[route].screen.modifications
    assert.equal(op.array_name,'variables')
    assert.deepEqual(bed.files[route].screen.modifications.map(m => m.operation), ['insert_front', 'insert_back'])
    for (const entry of op.value) {
        assert.ok(entry.requires.includes("($container_title = '"+host.title+"')"))
        assert.ok(entry.requires.includes('($container_size = 15)'))
    }
})

test('拒绝重复、越界、未显示和重叠的槽位', () => {
    const build = (...items) => compileContainer(new ContainerPage('box','箱子',2).add(...items), 'bedrock')
    assert.throws(()=>build(new Slot(0),new Slot(0).setOffset(18,0)),/重复/)
    assert.throws(()=>build(new Slot(2)),/越界/)
    assert.throws(()=>build(new Slot(0)),/未显示/)
    assert.throws(()=>build(new Slot(0),new Slot(1).setOffset(17,0)),/重叠/)
    assert.throws(()=>build(new SlotGrid(0,2,1).setOffset(130,0)),/不能超出/)
    assert.throws(()=>build(new SlotGrid(0,2,1),new Button()),/表单/)
    assert.throws(()=>build(new SlotGrid(0,2,1).setVisible(false)),/隐藏/)
    assert.throws(()=>new Slot(-1),/无效/)
    assert.throws(()=>new SlotGrid(0,1.5,2),/无效/)
    assert.throws(()=>compileContainer(new ContainerPage('../a','标题',1),'netease'),/容器 id/)
})

test('平台容量按目标检查，独立布局支持非顺序槽号', () => {
    const large = new ContainerPage('wide','大柜',108).add(new SlotGrid(0,9,12))
    assert.throws(()=>compileContainer(large,'bedrock'),/54/)
    assert.throws(()=>compileContainer(new ContainerPage('more','大柜',109),'netease'),/108/)
    const wide = compileContainer(large,'netease')
    assert.equal(collect(wide.files,'collection_index').at(-1),107)
    assert.equal(wide.issues.some(i=>i.rule==='container-height'),true)
    const sample = new ContainerPage('two','小柜',2).add(new Slot(1),new Slot(0).setOffset(18,0))
    const result = compileContainer(sample,'bedrock')
    for (const view of ['body','pocket_body'])
        assert.deepEqual(collect(result.files['ui/cui_container_two.json'][view],'collection_index'),[1,0])
})
