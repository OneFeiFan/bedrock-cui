import test from 'node:test'
import assert from 'node:assert/strict'
import { Button, Item, ItemRenderer, Label, Page, Panel, RichText, batch, computed, defineUI, finalize, icon, local, signal, walk } from 'bedrock-cui'
import { CuiApp } from 'bedrock-cui/node'
import { compileNeteaseScreen } from 'bedrock-cui/netease'
import { ScreenRuntime } from 'bedrock-cui/runtime/core'
import { runScreenInBrowser } from 'bedrock-cui/web'
import cfg, { catalog } from '../examples/local_catalog/cui.config.mjs'

const tick = () => new Promise(resolve => setImmediate(resolve))
const player = {id:'one'}

test('本地开关和选择只生成客户端绑定，独立组件各有一份状态', () => {
    const build = () => CuiApp.fromConfig(cfg, 'examples/local_catalog').compile()
    const result = build()
    assert.deepEqual(result.issues, [])
    assert.deepEqual(result.files, build().files)
    const m = result.screens[catalog.id]
    assert.equal(m.local, true)
    assert.deepEqual(m.buttons.map(b=>[b.method,...b.args]), [0,1,2,3].map(i=>['choose',i]))
    const nodes = []
    walk(finalize(catalog.build().root), n=>{ if(n.type==='toggle') nodes.push(n) })
    assert.equal(nodes.length,5)
    assert.equal(new Set(nodes.map(n=>n.name)).size,5)
    const net = compileNeteaseScreen(catalog)
    assert.deepEqual(net.issues, [])
    for (const json of [net.json, result.files['ui/local_catalog.json']]) {
        const dump = JSON.stringify(json)
        for (const n of nodes) {
            assert.ok(dump.includes(n.name+'@common.toggle'))
            assert.ok(dump.includes('"source_control_name":"'+n.name+'"'))
        }
    }
    const component = () => {
        const a = local(true)
        return new Panel().add(new Button().onClick(a.toggle), new Label('on').setVisible(a.value))
    }
    const ui = defineUI({id:'cui_ui:slots', page:()=>new Page().add(component(),component())})
    assert.deepEqual(ui.build().manifest.buttons,[])
    assert.equal(compileNeteaseScreen(ui).issues.filter(i=>i.rule==='toggle-name-unique').length,0)
    assert.throws(()=>local(true),/页面函数/)
    const invalid = page=>()=>defineUI({id:'cui_ui:invalid',page}).build()
    assert.throws(invalid(()=>{local(false);return new Page()}),/绑定按钮/)
    assert.throws(invalid(()=>{
        const a = local('a')
        return new Page().add(new Button().onClick(a.select('a')),new Button().onClick(a.select('a')))
    }),/一个按钮/)
})

test('国际版共享重复控件模板，展开后逐项等于原定义', () => {
    const get = compact => CuiApp.fromConfig({...cfg,compact},'examples/local_catalog').compile().files['ui/local_catalog.json']
    const a = get(false), b = get(true)
    assert.ok(JSON.stringify(b).length < JSON.stringify(a).length)
    const marker = '@' + cfg.namespace + '.cui_part_'
    function expand(v) {
        if (Array.isArray(v)) return v.map(expand)
        if (!v || typeof v!=='object') return v
        return Object.fromEntries(Object.entries(v).map(([key,value])=>{
            const [name,num] = key.split(marker)
            return num===undefined ? [key,expand(value)] : [name,expand(b['cui_part_'+num])]
        }))
    }
    assert.deepEqual(expand(Object.fromEntries(Object.keys(a).map(k=>[k,b[k]]))),a)
})

test('信号自动订阅、按分支换源、合并局部更新，联动图标随数据变化，关闭后释放', async t=>{
    const a = signal('A'), b = signal('B'), pick = signal(true)
    const title = signal('T'), external = signal('textures/other/spark')
    let reads = 0
    const screen = defineUI({
        id:'cui_ui:signals',
        props:{title:{type:String}, part:{type:Item,default:'other:gear'}},
        resolveItem(name){ if(name==='other:gear') return external.value },
        computed:{
            current(){ reads++; return pick.value ? a.value : b.value },
            note(){return String(icon('other:gear'))},
        },
        page:({title,part,current,note})=>new Page().add(
            new Label(title).setSize(60,10), new ItemRenderer(part).setSize(16,16),
            new Label(current).setSize(30,10), new RichText(note,{width:60})),
    })
    const manifest = screen.build().manifest
    const buttons=signal([]), icons=signal([]), changes=[]
    const runner=runScreenInBrowser(screen,{manifest,props:{title:computed(()=>title.value+'!')},
        title:signal(''),formButtons:buttons,formButtonIcons:icons,log(){},onPatch:indices=>changes.push(indices)})
    t.after(()=>runner.stop())
    assert.equal(icons.value.filter(x=>x==='textures/other/spark').length,2)
    batch(()=>{pick.value=false;title.value='Z';external.value=3538944})
    await tick()
    assert.equal(changes.length,1)
    assert.ok(buttons.value.some(b=>b.endsWith('|Z!')))
    assert.ok(buttons.value.some(b=>b.endsWith('|B')))
    assert.equal(buttons.value.filter(b=>b.endsWith('|3538944')).length,2)
    assert.ok(!icons.value.some(Boolean))
    const n=reads
    a.value='unused'
    await tick()
    assert.equal(reads,n)
    b.value='changed'
    await tick()
    assert.equal(changes.length,2)
    assert.equal(changes[1].length,1)
    runner.stop()
    b.value='stale'
    await tick()
    assert.equal(reads,n+1)
    assert.equal(changes.length,2)
})

test('原生表单优先保留本地状态，下一次确认带入最新值，明确选择 auto 时仍自动替换', async t=>{
    for (const updates of [undefined, 'auto']) {
        const note = signal('before'), forms=[], chosen=[]
        let closes = 0
        const screen = defineUI({...catalog.options, methods:undefined, updates})
        screen.on('choose', (_,i)=>chosen.push(i))
        const m=CuiApp.fromConfig({...cfg,screens:[screen]},'examples/local_catalog').compile().screens[screen.id]
        const rt=new ScreenRuntime({
            show(_,spec){return new Promise(resolve=>forms.push({spec,resolve}))},
            close(){closes++; forms.at(-1).resolve({canceled:true})},
        })
        rt.register({[screen.id]:m})
        t.after(()=>rt.close(screen,player))
        rt.open(screen,player,{note})
        note.value='mid'
        note.value='after'
        await tick()
        assert.equal(closes, updates ? 1 : 0)
        assert.equal(forms.length,closes+1)
        forms.at(-1).resolve({canceled:false,selection:m.buttons[2].index})
        await tick()
        assert.deepEqual(chosen,[2])
        assert.ok(forms.at(-1).spec.buttons.some(b=>b.text.endsWith('|after')))
    }
})
