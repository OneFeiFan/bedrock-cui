import test from 'node:test'
import assert from 'node:assert/strict'
import { Button, ContainerPage, Grid, Panel, Row, Slot, SlotGrid, compileContainer, mergeContainerFiles } from 'bedrock-cui'
import { page } from '../examples/native_container/page.mjs'
import { wide } from '../examples/native_container/wide.mjs'

const ui = 'ui/cui_container_lab_bench.json'
const route = 'ui/data_driven_container_screen.json'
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
    for (const layout of ['desktop', 'pocket']) {
        const id = 'cui_' + layout + '_15'
        assert.ok(op.value.some(v => v.requires === '($'+layout+'_screen and ($container_size = 15))'
            && v.$screen_content === 'data_driven_container.'+id))
        const [fallback, custom] = bed.files[route][id].controls
        const original = fallback['vanilla@data_driven_container.'+layout+'_panel']
        const panel = custom['custom_lab_bench@cui_container_lab_bench.'+layout]
        const match = "(#cui_title = '"+host.title+"')"
        assert.equal(original.visible,true)
        assert.equal(panel.visible,false)
        for (const [node, expr] of [[original,'(not '+match+')'], [panel,match]]) {
            assert.equal(node.property_bag['#cui_title'], '$container_title')
            assert.deepEqual(node.bindings,[{binding_type:'view',source_property_name:expr,target_property_name:'#visible'}])
        }
    }
})

test('同包多页按容量分组，同容量只保留一份原版面板，标题精确匹配', () => {
    const lab = compileContainer(page, 'bedrock')
    const box = n => compileContainer(new ContainerPage('box'+n,'柜子',n)
        .setSize(162, n/3*18).add(new SlotGrid(0, 3, n/3)), 'bedrock')
    const files = mergeContainerFiles(lab, box(15), box(3))
    assert.equal(Object.keys(files).length, 4)
    assert.equal(files[route].screen.modifications[0].value.length, 4)
    const panels = files[route].cui_desktop_15.controls
    assert.equal(panels.length, 3)
    assert.deepEqual(collect(panels,'source_property_name'), [
        "(not ((#cui_title = 'cui.container.lab_bench') or (#cui_title = 'cui.container.box15')))",
        "(#cui_title = 'cui.container.lab_bench')", "(#cui_title = 'cui.container.box15')",
    ])
    assert.doesNotMatch(JSON.stringify(files[route].cui_pocket_3), /box15|lab_bench/)
    assert.deepEqual(mergeContainerFiles(lab),lab.files)
    assert.throws(() => mergeContainerFiles(lab,lab),/重复注册/)
})

test('独立原生容器保留两套布局与槽号，和同页方块容器可以共存', () => {
    const standalone = compileContainer(page, 'netease', 'standalone')
    const block = compileContainer(page, 'netease', 'block')
    assert.deepEqual(block, compileContainer(page, 'netease'))
    assert.equal(standalone.slotCount, 15)
    assert.equal('block' in standalone, false)
    assert.deepEqual(standalone.issues, [])
    const [path] = Object.keys(standalone.files)
    assert.ok(!(path in block.files))
    const json = standalone.files[path]
    assert.equal(standalone.screenName, json.namespace + '.screen')
    assert.deepEqual(json['screen@common.inventory_screen_common'].variables.map(v => v.$screen_content),
        [json.namespace + '.desktop', json.namespace + '.pocket'])
    for (const view of ['body', 'pocket_body']) {
        assert.deepEqual(collect(json[view], 'collection_index'), collect(block.files[ui][view], 'collection_index'))
        for (const key of ['collection_name', '$item_collection_name'])
            assert.deepEqual(collect(json[view], key), Array(15).fill('netease_ui_container'))
    }
    assert.doesNotMatch(JSON.stringify(json), /netease_container|form_button|server_form|#form_text/)
    assert.throws(() => compileContainer(page, 'bedrock', 'standalone'), /正式版.*不支持.*block/)
    assert.throws(() => compileContainer(page, 'netease', 'typo'), /宿主/)
    assert.throws(() => compileContainer(new ContainerPage('more', '满', 109), 'netease', 'standalone'), /108/)
    const max = new ContainerPage('all', '满', 108).add(new SlotGrid(0, 9, 12))
    assert.equal(collect(compileContainer(max, 'netease', 'standalone').files, 'collection_index').at(-1), 107)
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

test('宽版工作区两端共用，携带版按自己的宽高重排，原生集合和下标不变', () => {
    for (const [target, collection] of [['bedrock','container_items'], ['netease','netease_container']]) {
        const { files, issues } = compileContainer(wide, target)
        const { desktop, body, pocket_body: touch } = files[ui]
        assert.deepEqual(issues, [])
        assert.deepEqual(collect(desktop,'root@common.root_panel')[0].size, [248,202])
        assert.deepEqual(collect(desktop,'inventory@common.inventory_panel_bottom_half_with_label')[0].size, [176,93])
        assert.deepEqual(body.size, [234,86])
        assert.deepEqual(touch.size, ['100%','76.08696%x'])
        assert.equal(collect(body,'texture').filter(t=>t==='textures/ui/arrow_inactive').length,2)
        assert.ok(collect(touch,'text').includes('可自由存取'))
        for (const root of [body,touch]) {
            assert.deepEqual(collect(root,'collection_index'),Array.from({length:15},(_,i)=>i))
            assert.deepEqual(collect(root,'collection_name'),Array(15).fill(collection))
            assert.doesNotMatch(JSON.stringify(root), /form_button|cuiSlotGroup/)
        }
        const items = collect(body,'item@common.container_item')
        assert.deepEqual([0,9,10,14].map(i=>items[i].size[0]),[18,26,28,22])
        assert.deepEqual(items[9].$item_renderer_size,[24,24])
        assert.deepEqual(collect(touch,'slot_8')[0].offset,['67.5%','67.5%'])
        assert.deepEqual(collect(touch,'slot_8')[0].size,['32.5%','32.5%'])
        assert.equal(collect(touch,'item@common.pocket_ui_container_item').length,15)
    }
})

test('Grid 间距按父级换算，重复使用的格底只生成一次', () => {
    const panel = new ContainerPage('skin','分组',2).setSize(90,40).add(
        new Grid(2,1).setRect(0,0,90,40).setGap(8).add(
            new Slot(1).setCellSize(26).setBackground('textures/ui/cell_image'),
            new Slot(0).setBackground('textures/ui/cell_image')))
    const json = compileContainer(panel,'bedrock').files['ui/cui_container_skin.json']
    assert.equal(json.skin_0.texture,'textures/ui/cell_image')
    assert.equal(json.skin_1,undefined)
    assert.deepEqual(collect(json,'$background_images'), Array(4).fill('cui_container_skin.skin_0'))
    assert.deepEqual(collect(json.pocket_body,'cell1')[0].offset,['54.44444%','0%'])
    assert.deepEqual(collect(json.pocket_body,'collection_index'),[1,0])
    assert.deepEqual(json.body.offset,[43,20])
})

test('嵌套和携带版布局同样拒绝错号、重叠、隐藏、越界和表单按钮', () => {
    const two = () => new ContainerPage('test','分组',2).setSize(100,42)
    const build = (...children) => compileContainer(two().add(...children),'bedrock')
    assert.throws(()=>build(new Panel().setRect(10,0,50,40).add(new Slot(0).setCellSize(28)),
        new Slot(1).setOffset(37,1)), /重叠/)
    assert.throws(()=>build(new Row().setRect(60,0,40,42).setGap(5).add(new Slot(0),new Slot(1))), /不能超出/)
    assert.throws(()=>build(new Panel().setVisible(false).add(new SlotGrid(0,2,1))), /隐藏/)
    assert.throws(()=>build(new SlotGrid(0,2,1).setSize(45,18)), /正方形/)
    assert.throws(()=>new Slot(0).setCellSize(-1), /正整数/)
    assert.throws(()=>new SlotGrid(0,1,2).setGap(1,-1), /间距/)
    const pocket = (...controls) => compileContainer(two().add(new SlotGrid(0,2,1))
        .setPocketLayout(new Panel().setSize(48,48).add(...controls)), 'netease')
    assert.throws(()=>pocket(new Slot(1)), /未显示/)
    assert.throws(()=>pocket(new Slot(0),new Slot(0).setOffset(20,0)), /重复/)
    assert.throws(()=>pocket(new SlotGrid(0,2,1),new Button()), /表单/)
})
