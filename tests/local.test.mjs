import test from 'node:test'
import assert from 'node:assert/strict'
import { Button, Item, ItemRenderer, Label, Page, Panel, RichText, batch, computed, defineUI, icon, local, reactive, signal } from 'bedrock-cui'
import { effect } from '../dist/core/reactivity.js'
import { finalize } from '../dist/core/element.js'
import { walk } from '../dist/core/node.js'
import { drawOrder, layout } from '../dist/layout/engine.js'
import { CuiApp } from 'bedrock-cui/node'
import { compileNeteaseScreen } from 'bedrock-cui/netease'
import { ScreenRuntime } from 'bedrock-cui/runtime/core'
import { runScreenInBrowser } from 'bedrock-cui/web'
import cfg, { catalog } from '../examples/local_catalog/cui.config.mjs'
import { notice } from '../examples/notice_board/cui.config.mjs'
import progressLab from '../examples/cui_toggle_test/ui/progress-lab.screen.mjs'

const tick = () => new Promise(resolve => setImmediate(resolve))
const player = {id:'one'}

test('收集示例在本地递增，满额后只能重置，两种操作都不提交表单', () => {
    const {root, manifest} = progressLab.build()
    assert.equal(manifest.local, true)
    assert.deepEqual(manifest.buttons.map(b => b.method), ['__close'])
    const nodes = finalize(root)
    let selected
    walk(nodes, n => {
        if (n.type === 'toggle' && n.props.index === n.props.defaultSelected) selected = n.name
    })
    for (const i of [3,4,5,6,7,8,0,1,2,3]) {
        const boxes = drawOrder(layout(nodes, {
            viewport:[220,110], toggleChecked:n => n.name === selected,
            data:(key, source) => key === '#toggle_state' && source.control === selected,
        }))
        assert.deepEqual(boxes.flatMap(b => b.lines ?? []),
            [`已收集 ${i} / 8`, i === 8 ? '已集满' : '收集一个', '重置'])
        const toggles = boxes.filter(b => b.node.type === 'toggle')
        assert.equal(toggles.length, i === 8 ? 1 : 2)
        selected = toggles[0].node.name
    }
})

test('公告在本地切换行程，确认报名后隐藏原按钮，两端对布尔字段取反都用布尔绑定', async t => {
    const {root, manifest} = notice.build()
    const nodes = finalize(root)
    assert.equal(manifest.local, true)
    assert.deepEqual(manifest.buttons.map(b => b.method), ['__close','join'])
    const target = compileNeteaseScreen(notice)
    assert.deepEqual(target.issues, [])
    assert.match(JSON.stringify(target.json), /not #notice_prop_present_single_joined/)
    const formButtons = signal([])
    const labels = expanded => drawOrder(layout(nodes, {
        viewport:[280,160], toggleChecked:() => expanded,
        data: (key, source, scope) => key === '#form_button_text' ? formButtons.value[scope.collection.index]
            : key === '#toggle_state' ? expanded : '',
    })).flatMap(b => b.lines ?? [])
    let calls = 0
    function accept(player) {
        calls++
        notice.patch(player, {joined:true})
    }
    notice.on('join', accept)
    const runner = runScreenInBrowser(notice, { manifest, title:signal(''), formButtons, formButtonIcons:signal([]), log(){} })
    t.after(() => { runner.stop(); notice.off('join',accept) })
    assert.ok(labels(false).includes('查看行程'))
    assert.ok(labels(true).includes('雨天改在图书馆集合'))
    const status = () => labels(false).filter(s => s.endsWith('报名'))
    assert.deepEqual(status(), ['报名'])
    assert.equal(runner.click(manifest.buttons.find(b => b.method === 'join').index), true)
    await tick()
    assert.equal(calls, 1)
    assert.deepEqual(status(), ['已报名'])
})

test('批量写入和单次写入都先计算派生值，页面只收到最终结果', () => {
    const a = signal(1), b = signal(2), rows = []
    const sum = computed(() => a.value + b.value)
    const total = computed(() => sum.value * 2)
    const observer = effect(() => rows.push([a.value, sum.value, total.value]))
    batch(() => { a.value = 2; batch(() => { b.value = 5 }) })
    a.value = 4
    observer.stop()
    b.value = 9
    assert.deepEqual(rows, [[1,3,6],[2,7,14],[4,9,18]])
    const bad = computed(() => { if (!a.value) throw Error('bad input'); return a.value })
    assert.throws(() => { a.value = 0 }, /bad input/)
    a.value = 1
    assert.equal(bad.value, 1)
})

test('网页第一次显示时，标题、文字和图标一起交给预览', t => {
    const screen = defineUI({ id:'cui_ui:first', props:{ item: Item },
        page: ({item}) => new Page().add(new Label(item).setSize(80, 10)) })
    const title = signal(''), formButtons = signal([]), formButtonIcons = signal([]), frames = []
    const observer = effect(() => frames.push([title.value, formButtons.value[0], formButtonIcons.value[0]]))
    t.after(() => observer.stop())
    const runner = runScreenInBrowser(screen, { manifest:screen.build().manifest, title, formButtons, formButtonIcons,
        props:{item:{text:'A', icon:'textures/items/apple'}}, log(){} })
    t.after(() => runner.stop())
    assert.deepEqual(frames, [['', undefined, undefined], [screen.id, '@p0|A', 'textures/items/apple']])
})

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
    assert.match(JSON.stringify(b), /grid@local_catalog\.cui_part_/)
    const marker = '@' + cfg.namespace + '.cui_part_'
    function expand(v) {
        if (Array.isArray(v)) return v.map(expand)
        if (!v || typeof v!=='object') return v
        return Object.fromEntries(Object.entries(v).map(([key,value])=>{
            const [name,num] = key.split(marker)
            return num===undefined ? [key,expand(value)] : [name,expand({...b['cui_part_'+num], ...value})]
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
        const screen = defineUI({...catalog.options, updates})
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

test('材料目录的四个图标固定在面板内，公告开关切换后松开恢复浅底', () => {
    const grid = layout(finalize(catalog.build().root), {
        viewport: [246,164], toggleChecked: () => false, data: () => '',
    })
    assert.deepEqual(drawOrder(grid).filter(b => /^part\d$/.test(b.node.name))
        .map(({rect}) => [rect.x,rect.y,rect.w,rect.h]),
        [[20,26,36,36],[62,26,36,36],[20,68,36,36],[62,68,36,36]])
    let toggle
    walk(finalize(notice.build().root), node => { if (node.type === 'toggle') toggle = node })
    const {checked, checked_hover: hover} = toggle.slots
    assert.equal(checked[0].props.texture, 'textures/ui/button_borderless_light')
    assert.equal(hover[0].props.texture, 'textures/ui/button_borderless_lighthover')
    assert.deepEqual(hover[1].props.color, [1,1,1])
})

test('异常只影响自己的计算和监听，同一批次的其他更新仍然可用', () => {
    const x = signal(1), y = signal(10), seen = []
    const first = computed(() => { if (x.value < 0) throw Error('bad x'); return x.value })
    const other = computed(() => y.value * 2)
    const watch = effect(() => { if (y.value === 12) throw Error('bad listener') })
    const normal = effect(() => seen.push([y.value, other.value]))
    assert.throws(() => batch(() => { x.value = -1; y.value = 11 }), /bad x/)
    assert.equal(other.value, 22)
    assert.throws(() => { y.value = 12 }, /bad listener/)
    x.value = 2
    assert.equal(first.value, 2)
    assert.deepEqual(seen, [[10,20],[11,22],[12,24]])
    watch.stop()
    normal.stop()
    assert.throws(() => computed(() => { if (x.value) throw Error('init') }), /init/)
    assert.doesNotThrow(() => { x.value = 3 })
})

test('两端编译均会指出与内置成员冲突的页面名和字段', () => {
    for (const opts of [{props:{nextTick:String}}, {actions:['refresh']}, {props:{then:String}}]) {
        const screen = defineUI({id:'cui_ui:reserved', ...opts, page:()=>new Page().setSize(20,20)})
        const error = /cui_ui:reserved.*(nextTick|refresh|then).*保留/
        assert.throws(() => screen.build(), error)
        assert.throws(() => compileNeteaseScreen(screen), error)
    }
})

test('reactive 跟踪读过的字段、键和数组下标，替换对象后解除旧订阅', () => {
    const timer = new Date()
    const data = reactive({ rows: [{ n: 1 }], timer, get total() { return this.rows.reduce((n, row) => n + row.n, 0) } })
    assert.equal(data.timer, timer)
    assert.equal(reactive(data), data)
    assert.throws(() => reactive(timer), /普通对象/)
    const old = data.rows[0], seen = []
    const watch = effect(() => seen.push([data.total, Object.keys(data.rows).length, data.rows[1]?.n]))
    data.unused = 10
    data.rows[0] = old
    batch(() => { old.n = 2; data.rows.push({ n: 3 }) })
    data.rows.length = 1
    data.rows = []
    old.n = 99
    assert.deepEqual(seen, [[1,1,undefined], [5,2,3], [2,1,undefined], [0,0,undefined]])
    watch.stop()
})

test('响应式字段在预览中只更新受影响的按钮，删除后恢复默认值', async t => {
    const data = reactive({ other: '' }), buttons = signal([]), patches = []
    const screen = defineUI({
        id: 'cui_ui:live',
        props: { note: { type: String, default: '空' } },
        page: ({ note }) => new Page().add(new Label(note).setSize(60, 12)),
    })
    const runner = runScreenInBrowser(screen, { manifest:screen.build().manifest, props:data,
        title:signal(''), formButtons:buttons, formButtonIcons:signal([]), log(){}, onPatch:xs=>patches.push(xs) })
    t.after(() => runner.stop())
    data.other = '未读'
    await tick()
    assert.equal(patches.length, 0)
    data.note = '已填'
    await tick()
    assert.ok(buttons.value.some(b => b.endsWith('|已填')))
    delete data.note
    await tick()
    assert.ok(buttons.value.some(b => b.endsWith('|空')))
    assert.deepEqual(patches.map(xs => xs.length), [1, 1])
})
