import test from 'node:test'
import assert from 'node:assert/strict'
import { Button, Flow, Item, ItemCell, ItemRenderer, Label, Page, RichText, defineUI, icon, signal } from 'bedrock-cui'
import { finalize } from '../dist/core/element.js'
import { layout } from '../dist/layout/engine.js'
import { CuiApp } from 'bedrock-cui/node'
import { compileNeteaseScreen } from 'bedrock-cui/netease'
import { runScreenInBrowser } from 'bedrock-cui/web'
import { ScreenRuntime } from '../dist/runtime/screenRuntime.js'
import config, { recipe } from '../examples/live_recipe/cui.config.mjs'

const tick = () => new Promise(resolve => setImmediate(resolve))
const player = { id: 'demo' }
function run(t, screen, settings = {}) {
    const result = CuiApp.fromConfig({namespace:'live', ...settings, screens:[screen]}, 'examples/live_recipe').compile()
    assert.deepEqual(result.issues.filter(i => i.level === 'error'), [])
    const manifest = result.screens[screen.id], root = finalize(screen.build().root)
    const formButtons = signal([]), formButtonIcons = signal([])
    const patches = [], logs = [], shows = []
    const runner = runScreenInBrowser(screen, {
        title:signal(''), manifest, formButtons, formButtonIcons, log:m => logs.push(m),
        onPatch:indices => patches.push(indices), onShow:()=>shows.push(formButtons.value),
    })
    t.after(() => runner.stop())
    function boxes() {
        const result = []
        function add(box) { result.push(box); box.children.forEach(add) }
        layout(root, {
            viewport:[272,134],
            data(name, _, scope) {
                const field = name === '#form_button_texture' ? formButtonIcons : formButtons
                return field.value[scope.collection?.index] ?? ''
            },
        }).forEach(add)
        return result
    }
    const patch = async props => { assert.equal(runner.patch(props), true); await tick() }
    const click = async (name, index = 0) => {
        assert.equal(runner.click(manifest.buttons.filter(b => b.method === name)[index].index), true)
        await tick()
    }
    const form = () => ({buttons:formButtons.value, icons:formButtonIcons.value})
    return {manifest, boxes, form, patch, click, runner, patches, logs, shows}
}

test('Flow 自动补位换行，保留源下标，网易两套布局共用数据和动作', async t => {
    const cells = columns => ({items,pick}) => new Page().add(new Flow(items, {columns,gap:4,lineGap:2}, (item,i) =>
        new ItemCell(item, 20).setName('material' + i).onClick(pick, i)).setOffset(0,0))
    const screen = defineUI({id:'cui_ui:grid_test', props:{
        items:{type:Array,of:Item,max:4,default:['minecraft:chest',null,'minecraft:furnace','minecraft:crafting_table']},
    },actions:['pick'], page:cells(2),pocket:cells(3)})
    const net = compileNeteaseScreen(screen)
    assert.deepEqual(net.issues.filter(i => i.level === 'error'), [])
    assert.match(net.python, /def PatchCuiData/)
    assert.match(net.python, /_cui_prop\('items', 2, 'rank'\)/)
    assert.doesNotMatch(JSON.stringify(net.json), /form_buttons/)
    const h = run(t,screen)
    const coords = () => h.boxes().filter(b=>/^material\d+$/.test(b.node.name)).map(b=>[b.node.name,b.rect.x,b.rect.y])
    assert.deepEqual(h.form(),screen.previewForm(h.manifest))
    assert.deepEqual(coords(),[['material0',114,46],['material2',138,46],['material3',114,68]])
    await h.patch({items:[null,null,'minecraft:furnace','minecraft:chest']})
    assert.deepEqual(coords(),[['material2',114,46],['material3',138,46]])
    assert.deepEqual(h.manifest.buttons.map(b=>b.args),[[0],[1],[2],[3]])
    await h.click('pick',2)
    assert.ok(h.logs.some(m=>m.includes('pick(2)')))
    await h.patch({items:[]})
    assert.deepEqual(coords(),[])
})

test('运行时图文重新排列，样式和原生物品可混排，空值清除旧内容，越界提示', async t => {
    const message = `§a合成${icon('demo:spark',8)}×2\n获得${icon('minecraft:chest',16)}`
    const options = {width:120,lines:2,icons:2,lineGap:2}
    const screen=defineUI({id:'cui_ui:rich', props:{message:{type:String,default:message}},
        page:({message})=>new Page().add(new RichText(message,options).setRect(0,0,120,34))})
    const h = run(t,screen,{items:config.items,textures:config.textures})
    const displayed = () => h.boxes().filter(b=>b.itemIdAux || b.texture)
        .map(b=>[b.texture??b.itemIdAux,b.rect.w,b.rect.x,b.rect.y])
    assert.deepEqual(h.form(),screen.previewForm(h.manifest))
    assert.deepEqual(displayed(),[['textures/demo/spark',8,18,1],[3538944,16,18,12]])
    assert.ok(h.form().buttons.some(b=>b.endsWith('§a×2')))
    assert.doesNotMatch(h.form().buttons.join(''),/[\u{f0000}-\u{ffffd}]/u)
    await h.patch({message:`${icon('demo:core',16)} 动态`})
    assert.deepEqual(displayed(),[[h.manifest.items['demo:core'],16,0,0]])
    assert.equal(h.shows.length,1)
    await h.patch({message:'A\nB\nC'})
    assert.deepEqual(displayed(),[])
    assert.ok(h.logs.some(m=>m.includes('lines')))
    await h.patch({message:''})
    assert.equal(h.boxes().filter(b=>b.node.type==='label').length,0)
    assert.throws(()=>compileNeteaseScreen(screen), /RichText.*国际版/)
    assert.throws(()=>defineUI({...screen.options,page:({message})=>new RichText(message,{width:-1})}).build(),/RichText/)
})

test('配方示例原位更新不重置选中项，不重播动画，关闭后 patch 不重开', async t => {
    const h=run(t,recipe,config)
    await h.click('pick',2)
    assert.ok(h.form().buttons.some(s=>s.includes('原槽号 2')))
    await h.patch({title:'更新后'})
    assert.ok(h.form().buttons.some(s=>s.includes('原槽号 2')))
    assert.deepEqual(h.patches,[[h.manifest.data.find(d=>d.name==='title').slots[0].index]])
    assert.equal(h.shows.length,2)
    await h.patch({title:'更新后'})
    assert.equal(h.patches.length,1)
    await h.patch({stock:[null,null,{icon:'demo:spark',text:'17'}]})
    assert.ok(h.form().buttons.some(s=>s.includes('× 17')))
    await h.click('toggle')
    assert.ok(h.form().buttons.some(s=>s.includes('显示全部')))
    h.runner.stop()
    assert.equal(h.runner.patch({title:'过期数据'}),false)
})

test('原生表单只在输出变化时替换，defer 随下一次点击显示，显式刷新仍生效', async t => {
    let ctx
    const screen=defineUI({id:'cui_ui:patch',props:{title:{type:String,default:'A'},other:{type:String}},
        onOpen(){ctx=this}, methods:{next(){}},
        page:({title,next})=>new Page().add(new Label(title).setSize(40,10),new Button().setSize(40,20).onClick(next))})
    const shown=[], closed=[]
    const runtime=new ScreenRuntime({
        show(_,form){return new Promise(resolve=>shown.push({form,resolve}))},
        close(){closed.push(1);shown.at(-1).resolve({canceled:true})},
    })
    runtime.register({[screen.id]:screen.build().manifest})
    t.after(()=>runtime.close(screen,player))
    assert.equal(runtime.patch(screen,player,{title:'过期'}),false)
    runtime.open(screen,player)
    runtime.patch(screen,player,{title:'A',other:'unused'})
    await tick()
    assert.equal(shown.length,1)
    runtime.patch(screen,player,{title:'B'},{defer:true})
    await tick()
    assert.equal(shown.length,1)
    shown.at(-1).resolve({canceled:false,selection:1})
    await tick()
    assert.equal(shown.at(-1).form.buttons[0].text,'@p0|B')
    assert.equal(closed.length,0)
    runtime.patch(screen,player,{title:'C'})
    runtime.patch(screen,player,{title:'D'})
    await tick()
    assert.equal(shown.at(-1).form.buttons[0].text,'@p0|D')
    assert.equal(closed.length,1)
    ctx.refresh()
    await tick()
    assert.equal(closed.length,2)
})

test('图文和独立图标共用字符串，切换来源后清除原生编号和旧贴图', async t => {
    const screen = defineUI({
        id: 'cui_ui:shared_message',
        props: { name: { type: String, default: 'minecraft:chest' }, title: { type: String } },
        page: ({ name, title }) => new Page().add(
            new Label(title).setSize(60, 10),
            new RichText(name, { width: 130 }),
            new ItemRenderer(name).setSize(16, 16),
        ),
    })
    const h = run(t, screen, config)
    const slot = h.manifest.data.find(d => d.name === 'name').slots[0]
    const displayed = () => h.boxes().filter(b => b.itemIdAux || b.texture).map(b => b.texture ?? b.itemIdAux)
    assert.deepEqual(h.form(), screen.previewForm(h.manifest))
    assert.deepEqual(displayed(), [3538944])
    await h.patch({name:'demo:core'})
    assert.deepEqual(displayed(), [h.manifest.items['demo:core']])
    assert.equal(h.form().buttons[slot.native.index], slot.native.tag + '0')
    const before = h.form().buttons[slot.rich[0].start + 1]
    assert.ok(before.endsWith('demo:core'))
    await h.patch({title:'已更新'})
    assert.equal(h.form().buttons[slot.rich[0].start + 1], before)
    assert.deepEqual(displayed(), [h.manifest.items['demo:core']])
    await h.patch({name:''})
    assert.deepEqual(displayed(), [])
})

test('配方把行列拆开传给国际版，筛选后仍点击原材料', async t => {
    const h = run(t, recipe, config)
    const positions = () => h.boxes().filter(b => /^material\d+$/.test(b.node.name))
        .map(b => [b.node.name, b.rect.x, b.rect.y])
    assert.deepEqual(positions(), [['material0',12,30], ['material2',46,30], ['material3',80,30], ['material4',12,64]])
    const slots = h.manifest.data.find(d => d.name === 'shown').slots
    const axes = () => slots.map(({ flow: [{column,row}] }) =>
        [column,row].map(i => Number(h.form().buttons[i].split('|')[1])))
    assert.deepEqual(axes(), [[0,0],[-1,-1],[1,0],[2,0],[0,1],[-1,-1]])
    await h.click('toggle')
    assert.deepEqual(positions(), [['material0',12,30], ['material2',46,30], ['material4',80,30]])
    await h.click('pick', 4)
    assert.ok(h.form().buttons.some(s => s.includes('原槽号 4')))
})

test('富文本纵坐标追加在动作之后，同布局复用，兼容旧位置数据', () => {
    const make = () => defineUI({ id:'cui_ui:rich_ids', props:{message:{type:String,default:'A\nB'}},
        actions:['submit'], page:({message,submit}) => new Page().setSize(120,80).add(
            new RichText(message,{width:100,lines:2,icons:0}).setRect(0,0,100,20),
            new RichText(message,{width:100,lines:2,icons:0}).setRect(0,20,100,20),
            new Button().setRect(0,44,60,24).onClick(submit),
        ) })
    const screen = make()
    const {manifest} = screen.build()
    const plans = manifest.data[0].slots[0].rich
    assert.equal(plans.length, 1)
    assert.equal(manifest.buttons[0].index, 5)
    assert.equal(plans[0].yStart, 6)
    const {buttons} = screen.previewForm(manifest)
    assert.equal(buttons[3], '@r3|0')
    assert.equal(buttons[4], '@r4|B')
    assert.equal(buttons[7], '@r7|10')
    const legacy = structuredClone(manifest)
    delete legacy.data[0].slots[0].rich[0].yStart
    const old = screen.previewForm(legacy).buttons
    assert.equal(old[3], '@r3|1000')
    assert.equal(old[5],buttons[5])
})
