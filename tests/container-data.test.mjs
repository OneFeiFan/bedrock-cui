import test from 'node:test'
import assert from 'node:assert/strict'
import {
    Anim, Button, Close, Color, Flow, ItemRenderer, Label, Length, Panel, ProgressBar, RichText, Slot,
    compileContainer, defineContainer, icon, local, ref,
} from 'bedrock-cui'
import { compileNamespace } from '../dist/mc/compile.js'
import { drawOrder, layout } from '../dist/layout/engine.js'
import { finalize } from '../dist/core/element.js'
import { CuiApp } from 'bedrock-cui/node'
import { inspector } from '../examples/native_container/inspect.mjs'
import { items } from '../examples/item_icons/materials.mjs'

const box = build => defineContainer({
    id:'box', title:'读数', slotCount:1,
    page: (profile, slot) => new Panel().setSize(164,72).add(new Slot(0),build(slot, profile)),
})
function values(obj, key) {
    return obj && typeof obj === 'object'
        ? Object.entries(obj).flatMap(([k,v]) => [...(k === key ? [v] : []), ...values(v,key)]) : []
}
const read = result => Object.values(result.files).find(file => file.body)

test('工具检查台只给工具格加一个只读数据源，三个宿主使用各自的真实集合', () => {
    for (const [target, host, collection] of [
        ['bedrock','block','container_items'], ['netease','block','netease_container'],
        ['netease','standalone','netease_ui_container'],
    ]) {
        const result = compileContainer(inspector, target, host)
        const file = read(result)
        assert.deepEqual(result.issues, [])
        assert.doesNotMatch(JSON.stringify(file), /form_button|#form_text|:null/)
        for (const name of ['body','pocket_body']) {
            const body = file[name]
            const path = name + '_read_9'
            assert.deepEqual(values(body,'$cell_overlay_ref'),[file.namespace + '.' + path])
            const [source, node] = Object.entries(file[path].controls[0])[0]
            const slots = values(body, name === 'body' ? 'item@common.container_item' : 'item@common.pocket_ui_container_item')
            assert.deepEqual(slots.map(slot=>slot.collection_index),Array.from({length:15},(_,i)=>i))
            assert.ok(slots.every(slot=>slot.$item_collection_name === collection))
            assert.ok(node.bindings.every(b => b.binding_collection_name === collection && b.binding_condition === 'always'))
            assert.equal(new Set(node.bindings.map(b=>b.binding_name)).size,8)
            assert.equal(node.bindings.length,8)
            const refs = values(body,'bindings').flat().filter(b => b.source_control_name === source)
            assert.deepEqual(new Set(refs.map(b=>b.source_property_name)),new Set(node.bindings.map(b=>b.binding_name)))
            assert.doesNotMatch(JSON.stringify(file), /#item_renderer_data/)
            const mirrors = values(body,'cui_mirror')
            assert.equal(mirrors.length,2)
            for (const mirror of mirrors) {
                assert.equal(mirror.type, 'stack_panel')
                assert.equal(mirror.collection_name, collection)
                const item = mirror.controls[0]['item@common.item_renderer']
                assert.equal(item.collection_index, 9)
                assert.equal(item.$item_collection_name, collection)
                assert.equal(item.$item_renderer_binding_condition, 'always')
                assert.deepEqual(item.size, ['100%', '100%'])
            }
            assert.deepEqual(values(body,'$pressed_button_name'),['button.menu_exit'])
        }
    }
})

test('Pocket 图文混排不让行高和图标占位宽度反过来依赖内容尺寸', () => {
    for (const [target, host] of [['bedrock','block'], ['netease','block'], ['netease','standalone']]) {
        const file = read(compileContainer(inspector, target, host))
        for (const body of [file.body, file.pocket_body]) {
            const rows = values(body, 'lines').flatMap(lines => values(lines, 'stack0'))
            assert.deepEqual(rows.map(row => row.size), [['100%c',10], ['100%c',16]])
            assert.deepEqual(rows.map(row => row.controls[1].panel1.size[0]), [9,17])
        }
    }
})

test('Pocket 只在按内容布局的轴保留像素，含最大子项、混合尺寸和动画', () => {
    const page = box(() => new Panel().setName('wrap')
        .setSize(Length.largestChild().plus(Length.px(2)), 40)
        .add(new Panel().setName('leaf').setSize(24,10)
            .setAnims(Anim.size([12,10],[24,20],1))))
    const file = read(compileContainer(page, 'bedrock'))
    const [wrap] = values(file.pocket_body, 'wrap')
    assert.deepEqual(wrap.size, ['100%cm + 2px','55.55556%'])
    assert.deepEqual(values(wrap, 'leaf')[0].size, [24,'25%'])
    const anims = Object.values(file).filter(v => v.anim_type === 'size')
    assert.deepEqual(anims.map(a => a.to), [[24,20],[24,'50%']])
})

test('纯外观预览按槽号直接读取，允许先声明预览，不增加装饰层或交互格', () => {
    const page = defineContainer({
        id:'mirrors', title:'镜像', slotCount:2,
        page: (_, slot) => new Panel().setSize(120,50).add(
            new ItemRenderer(slot(1).item).setRect(0,0,30,30).setLayer(3).setVisible(false),
            new ItemRenderer(slot(0).item).setRect(32,0,24,24),
            new Slot(0).setOffset(60,0), new Slot(1).setOffset(80,0)),
    })
    const file = read(compileContainer(page,'bedrock'))
    for (const body of [file.body,file.pocket_body]) {
        assert.deepEqual(values(body,'$cell_overlay_ref'),[])
        assert.deepEqual(values(body,'item@common.item_renderer').map(item=>item.collection_index),[1,0])
        assert.equal(values(body,'item@common.container_item').length + values(body,'item@common.pocket_ui_container_item').length,2)
        const [first] = values(body,'item_renderer0')
        assert.equal(first.layer,3)
        assert.equal(first.visible,false)
    }
    assert.throws(()=>compileNamespace('test',{root:page.renderSlots(()=>new Panel())}),/原生槽位/)
    let cached
    const cross = box(slot => new ItemRenderer((cached ??= slot(0)).item))
    assert.throws(()=>compileContainer(cross,'bedrock'),/当前容器布局/)
})

test('槽位数据按需分配，禁止越界、跨布局引用或投影到表单', () => {
    assert.throws(()=>box(slot=>new Label(slot(1).countText)),/越界/)
    const selected = box(slot => new Label('已选').setVisible(slot(0).selected))
    const file = read(compileContainer(selected,'bedrock'))
    assert.deepEqual(values(file.body_read_0,'binding_name'),['#is_selected_slot'])
    assert.throws(()=>compileNamespace('test',{root:selected.renderSlots(()=>new Panel())}),/原生槽位/)
    let cached
    const cross = box(slot => new Label((cached ??= slot(0)).countText))
    assert.throws(()=>compileContainer(cross,'netease'),/当前容器布局/)
    const unused = read(compileContainer(box(slot=>{ slot(0); return new Label('A') }),'bedrock'))
    assert.deepEqual(values(unused,'$cell_overlay_ref'),[])
    assert.throws(()=>compileContainer(box(()=>new Close().onClick({__method:'craft'})),'bedrock'),/表单/)
    assert.throws(()=>compileContainer(box(()=>new Button().setName('rail').setPressedName('button.menu_exit')),'netease'),/网易方块容器 box.*rail.*表单.*local/)
})

test('输入读数变化时耐久条更新，零上限不显示，图文只显示对应分支', () => {
    const page = box(slot=>{
        const {value,max} = slot(0).durability
        return new Panel().setRect(20,0,130,60).add(
            new ProgressBar(value,max).setRect(0,0,100,6),
            new RichText({when:slot(0).selected,then:'yes',else:'no'}, {width:80,icons:0}).setRect(0,12,80,15))
    })
    const nodes = finalize(page.renderSlots(()=>new Panel()))
    for (const [value,max,selected,expected] of [[0,0,false,null],[1,4,true,25],[3,4,false,75],[5,4,true,100],[2,8,false,25]]) {
        const boxes = drawOrder(layout(nodes, {viewport:[164,72], data: key =>
            key === '#is_selected_slot' ? selected : key.endsWith('_total_amount') ? max : value}))
        const fill = boxes.find(b=>b.node.path.includes('/layer0/') && b.node.type === 'image')
        assert.equal(fill ? fill.rect.x+fill.rect.w-fill.clip.x : null, expected)
        assert.deepEqual(boxes.filter(b=>b.node.type==='label').map(b=>b.node.props.text),[selected?'yes':'no'])
    }
})

test('本地 Flow 在同一行和换行时都去掉隐藏项，保留原回调编号', () => {
    for (const columns of [2,4]) {
        const nodes = finalize(new Flow([0,1,2,3].map(i=>ref('#flag'+i)),{columns,gap:2},
            (_,i)=>new Label('v'+i).setSize(18,10)))
        const render = hide => drawOrder(layout(nodes,{viewport:[columns*20-2,columns===4?10:22],
            data:key=>key !== '#flag'+hide})).filter(b=>b.node.type==='label').map(b=>[b.node.props.text,b.rect.x,b.rect.y])
        assert.deepEqual(render(1),[['v0',0,0],['v2',20,0],['v3',columns===4?40:0,columns===4?0:12]])
        assert.deepEqual(render(0)[0],['v1',0,0])
    }
})

test('单列原生读数按实际显示项向上收起，不生成逐项动态偏移', () => {
    const nodes = finalize(new Flow([ref('#tool'), ref('#bag')], {columns:1,lineGap:3},
        (_,i)=>new Label('m'+i).setSize(60,16)))
    const render = flag => drawOrder(layout(nodes, {viewport:[60,35],data:key => key === '#bag' || flag}))
        .filter(b=>b.node.type==='label').map(b=>[b.node.props.text,b.rect.y])
    assert.deepEqual(render(true),[['m0',0],['m1',19]])
    assert.deepEqual(render(false),[['m1',0]])
    assert.equal(values(nodes,'offsetY').length,0)
})

test('客户端计时在两种布局保留时长与头部，不生成服务端动作', () => {
    const page = box(()=>ProgressBar.timed(7).setHead(Color.WHITE).setRect(30,0,100,6))
    const json = read(compileContainer(page,'bedrock'))
    const anims = Object.values(json).filter(a=>a.anim_type==='size')
    assert.equal(anims.length,4)
    assert.ok(anims.every(a=>a.duration===7))
    assert.deepEqual(anims[0].to,[100,6])
    assert.deepEqual(anims[2].to,['100%','100%'])
    assert.deepEqual(values(json,'$pressed_button_name'),[])
    assert.throws(()=>ProgressBar.timed(0),/正数/)
})

test('两端复用 items 和方块材质，静态图标与本地图文复用同一张 PNG', () => {
    const app = CuiApp.fromConfig({namespace:'pack',screens:[],items,textures:['res']},'examples/item_icons')
    const page = box(()=>{
        const on = local(false)
        return new Panel().setSize(130,60).add(
            new Button().setSize(24,14).onClick(on.toggle),new ItemRenderer('demo:core'),
            new RichText({when:on.value, then:`${icon('demo:core')}`,else:`${icon('demo:chip')}`},{width:36}))
    })
    const direct = read(compileContainer(page,'bedrock','block',{items:{'demo:core':42,'demo:chip':'textures/demo/chip'}}))
    assert.ok(values(direct,'#item_id_aux').includes(42))
    for (const pack of [app.compileContainer(page,'bedrock'),app.compileContainer(page,'netease'),
        app.compileContainer(page,'netease','standalone')]) {
        const [path] = Object.keys(pack.textures)
        assert.equal(Object.keys(pack.textures).length,1)
        assert.match(path,/block_.*\.png$/)
        assert.equal(values(read(pack),'texture').filter(t=>t+'.png'===path).length,4)
        assert.ok(values(read(pack),'texture').includes('textures/demo/chip'))
    }
    assert.throws(()=>app.compileContainer(page,'bedrock','standalone'),/不支持/)
})
