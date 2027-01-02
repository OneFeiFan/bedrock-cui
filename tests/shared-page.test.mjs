import test from 'node:test'
import assert from 'node:assert/strict'
import { Button, Close, Image, Item, Label, Link, Next, Page, Prev, ProgressBar, Router, Tabs, defineUI, local } from 'bedrock-cui'
import { drawOrder, layout } from '../dist/layout/engine.js'
import { finalize } from '../dist/core/element.js'
import { walk } from '../dist/core/node.js'
import { CuiApp } from 'bedrock-cui/node'
import { compileNeteaseScreen } from 'bedrock-cui/netease'

test('两端都支持转交剩余参数、简写属性和直接加入多组子控件', () => {
    const props = Object.freeze({ title: String, ready: Boolean, total: Number, badge: Item })
    const cards = ({ ready, total, badge, open }) => [
        new Label(total).setRect(0, 16, 42, 12).setVisible(ready),
        [false, null, undefined, new Button().setRect(0, 34, 60, 20).onClick(open, 0).add(['详情'])],
        new Image(badge).setRect(76, 34, 16, 16),
    ]
    function page(data) {
        assert.deepEqual(Object.keys(data), [...Object.keys(props), 'open'])
        assert.ok('ready' in data && !('missing' in data))
        const { title, ...rest } = data
        return new Page().setSize(100, 60).add(new Label(title).setRect(0, 0, 80, 10), cards({ ...rest }))
    }
    const options = { id: 'cui_ui:cards', props, actions: ['open'], page, pocket: page }
    const screen = defineUI(options)
    const full = defineUI({ ...options, props: Object.fromEntries(Object.entries(props).map(([key,type]) => [key,{type}])) })
    const compile = s => new CuiApp('cards').addScreen(s).compile()
    const result = compile(screen), original = compile(full)
    assert.deepEqual(result.files, original.files)
    assert.deepEqual(result.screens, original.screens)
    assert.deepEqual(result.issues.filter(i => i.level === 'error'), [])
    assert.deepEqual(result.screens[screen.id].buttons.map(b => b.args), [[0]])
    const netease = compileNeteaseScreen(screen)
    assert.deepEqual(netease, compileNeteaseScreen(full))
    assert.match(netease.python, /OnAction\('open'/)
    assert.deepEqual(netease.issues.filter(i => i.level === 'error'), [])
    const one = new Label('只加一次')
    const list = new Page().add([one, ['A', one]], 'B')
    assert.deepEqual(list.children.map(c => c.text), ['只加一次', 'A', 'B'])
    assert.throws(() => new Page().add([[one]]), /clone/)
    assert.throws(() => new Page().add([{}]), /add\(\)/)
})

test('独立的显示条件自动包裹文字，保持位置和数据槽，枚举字段不分配未读属性', () => {
    const screen = defineUI({
        id: 'cui_ui:visibility',
        props: { title: String, ready: Boolean, unused: Number },
        page(data) {
            assert.equal(Object.keys(data).length, 3)
            return new Page().add(new Label(data.title).setRect(12, 9, 96, 12).setVisible(data.ready))
        },
    })
    const { root, manifest } = screen.build()
    assert.deepEqual(manifest.data.map(d => d.name), ['title','ready'])
    const nodes = finalize(root)
    const labels = ready => drawOrder(layout(nodes, {
        viewport: [180, 96],
        data: (name, source, scope) => name === '#form_button_text'
            ? ['@p0|公告', ready ? '@p1|' : ''][scope.collection.index] : '',
    })).filter(b => b.node.type === 'label')
    assert.deepEqual(labels(false), [])
    const [label] = labels(true)
    assert.deepEqual(label.lines, ['公告'])
    assert.deepEqual([label.rect.x, label.rect.y, label.rect.w, label.rect.h], [12, 9, 96, 12])
})

test('同一页面以相同槽号生成两端动作，一个数据模型供两端读取', () => {
    const screen = defineUI({
        id: 'cui_ui:sample',
        props: {
            selected: {type:Number}, enabled: {type:Boolean}, title: {type:String, default:"沉淀 'A'"},
            cells: {type:Array, of:Item, max:2},
        },
        actions:['pick'],
        page:({title, selected, enabled, cells, pick}) => new Page().add(
            new Label(title).setSize(80,12).setOffset(0,-48),
            ...cells.map((cell, i) => new Button().onClick(pick,i).setSize(24,24).setOffset(i*26,0)
                .add(new Image(cell).setVisible(cell).setSize(16,16),new Label('•').setVisible(selected.number.eq(i)).setSize(8,8),new Label(cell).setSize(18,10))),
            new Close().setVisible(enabled).setSize(16,16).setOffset(0,52)),
    })
    const first = compileNeteaseScreen(screen)
    const bedrock = new CuiApp('sample').addScreen(screen).compile()
    const second = compileNeteaseScreen(screen)
    assert.deepEqual(first,second)
    for (const result of [first, bedrock]) assert.deepEqual(result.issues.filter(i => i.level === 'error'),[])
    const manifest = bedrock.screens[screen.id]
    assert.deepEqual(manifest.buttons.map(b=>[b.method,b.args]),[['pick',[0]],['pick',[1]],['__close',[]]])
    assert.equal(manifest.data.find(d => d.name==='cells').slots.length,2)
    assert.equal(screen.options.methods, undefined)
    const reused = defineUI({ ...screen.options, id: 'cui_ui:other' })
    assert.deepEqual(reused.build().manifest.buttons, manifest.buttons)
    assert.match(compileNeteaseScreen(reused).python, /OnAction\('pick'/)
    assert.match(first.python,/OnAction\('pick', json.loads\("\[0\]"\)\)/)
    assert.match(first.python,/OnAction\('pick', json.loads\("\[1\]"\)\)/)
    assert.match(first.python,/_cui_prop\('cells', 1, 'icon'\)/)
    assert.match(first.python,/_cui_prop\('cells', 1, 'present'\)/)
    assert.match(first.python,/BF_BindFloat, '#sample_prop_number_single_selected'/)
    assert.match(JSON.stringify(first.json), /#sample_prop_number_single_selected = 1/)
    assert.doesNotMatch(JSON.stringify(first.json),/form_button|#form_text/)
    assert.ok(bedrock.files['ui/server_form.json'])
})

test('拒绝重名、缺少动作、不能跨端执行的 JS 方法', () => {
    const base = {id:'cui_ui:test',page:()=>new Page()}
    assert.throws(()=>defineUI({...base,actions:['slot','slot']}), /冲突/)
    assert.throws(()=>defineUI({...base,actions:['close']}), /冲突/)
    assert.throws(()=>compileNeteaseScreen(defineUI({...base, methods:{ok(){}}})), /JS/)
    assert.throws(()=>compileNeteaseScreen(defineUI({...base,page:({missing})=>new Label(missing)})),/未定义/)
})

test('同页物品格的空位也占一个槽，数值进度在两端都用整数千分比', async () => {
    const { default: config, materials } = await import('../examples/shared_page/cui.config.mjs')
    const app = CuiApp.fromConfig(config)
    const classic = app.compile()
    assert.deepEqual(classic.issues, [])
    const manifest = classic.screens[materials.id]
    assert.deepEqual(manifest.buttons.map(b => b.args), [[0], [1], [2], [3]])
    assert.equal(manifest.progress[0].default, 375)
    const { json, python, issues } = compileNeteaseScreen(materials)
    assert.deepEqual(issues, [])
    assert.deepEqual(app.compileNetease().ui['ui/materials.json'], json)
    assert.match(python, /BF_BindInt, '#materials_progress_0'/)
    assert.match(python, /icon\.encode\('utf-8'\) if isinstance\(icon, unicode\)/)
    assert.match(python, /self\._cui_progress\(self\._cui_prop\('amount', None, 'number'\), self\._cui_prop\('capacity', None, 'number'\)\)/)
    for (const layout of json.content.controls) {
        const text = JSON.stringify(layout)
        assert.match(text, /#materials_progress_0/)
        const page = Object.values(layout)[0].controls[0].panel0
        const layer = page.controls.find(c => c.panel0).panel0.controls.find(c => c.layer0).layer0
        const parent = layer.controls[0].panel0
        assert.equal(parent.size[0], 1, '网易动态偏移以父控件宽度为单位')
        assert.equal(parent.controls[0].panel0.use_anchored_offset, true)
        assert.doesNotMatch(text, /form_buttons|#form_text/)
        for (let i = 0; i < 4; i++) assert.ok(text.includes('#materials_press_' + i))
    }
})

test('进度条的常量与页面数据可组合，拒绝无效上限和两种布局的不同计算', () => {
    const options = {
        id: 'cui_ui:progress', props: { n: { type: Number, default: 8 } },
        page: ({ n }) => new Page().add(new ProgressBar(2.5, n).setSize(100, 6)),
    }
    const { python } = compileNeteaseScreen(defineUI(options))
    assert.match(python, /_cui_progress\(2.5, self\._cui_prop\('n', None, 'number'\)\)/)
    const bar = max => ({ n }) => new Page().add(new ProgressBar(n, max).setSize(100, 6))
    assert.throws(() => compileNeteaseScreen(defineUI({ ...options, page: bar(0) })), /max/)
    assert.throws(() => compileNeteaseScreen(defineUI({ ...options, page: bar(10), pocket: bar(20) })), /progress_0.*不一致/)
})

test('共用 Tabs 和页内跳转，网易只给业务和关闭按钮登记事件', () => {
    const options = {
        id: 'cui_ui:book', props: { title: { type: String } }, actions: ['pick'],
        page: () => new Page().add(
            new Link('info').setSize(40, 16), new Link('order').setSize(40, 16),
            new Tabs({
                info: ({ title }) => new Page().add(new Label(title).setSize(48, 16),
                    new Prev().setSize(16, 16), new Next().setSize(16, 16)),
                order: ({ pick }) => new Page().add(new Button().setSize(24, 16).onClick(pick, 1),
                    new Prev().setSize(16, 16), new Next().setSize(16, 16)),
            }).startAt('order'), new Close().setSize(16, 16)),
    }
    const screen = defineUI(options)
    const net = compileNeteaseScreen(screen)
    const app = new CuiApp('book').addScreen(screen).compile()
    for (const result of [net, app]) assert.deepEqual(result.issues.filter(i => i.level === 'error'), [])
    assert.deepEqual(app.screens[screen.id].buttons.map(b => b.method), ['pick', '__close'])
    const json = JSON.stringify(net.json)
    assert.match(json, /"source_control_name":"tabs0_order/)
    assert.match(json, /"\$toggle_group_default_selected":1/)
    assert.doesNotMatch(json, /form_button|#form_text/)
    assert.match(net.python, /def _press_0/)
    assert.doesNotMatch(net.python, /def _press_1/)
    assert.throws(() => compileNeteaseScreen(defineUI({ ...options,
        page: () => new Router({ info: () => new Page() }) })), /Router.*Tabs/)
})

test('携带版调整槽位和进度条的排列顺序，回调编号仍沿用经典版', () => {
    const layout = order => ({ pick, n }) => new Page().add(
        ...order.map(i => new Button().setName('cell' + i).setSize(20, 20).onClick(pick, i)),
        ...order.map(i => new ProgressBar(n, 10 + i).setSize(90, 6)))
    const { json, python, issues } = compileNeteaseScreen(defineUI({
        id: 'cui_ui:sort', props: { n: { type: Number } }, actions: ['pick'],
        page: layout([0, 1]), pocket: layout([1, 0]),
    }))
    assert.deepEqual(issues.filter(i => i.level === 'error'), [])
    const [classic, pocket] = json.content.controls.map(c => JSON.stringify(c))
    for (const prefix of ['#sort_press_', '#sort_progress_']) {
        assert.match(classic, new RegExp(prefix + '0.*' + prefix + '1'))
        assert.match(pocket, new RegExp(prefix + '1.*' + prefix + '0'))
    }
    assert.match(python, /def _press_1[^]*?OnAction\('pick', json.loads\("\[1\]"\)\)/)
    assert.match(python, /def _progress_1[^]*?'number'\), 11\)/)
})

test('禁用条件作用到表单和本地控件，数据槽不占用动作槽或开关名', () => {
    const screen = defineUI({
        id: 'cui_ui:locked', props: { ready: { type: Boolean } }, actions: ['pick'],
        page: ({ ready, pick }) => {
            const flag = local(false)
            return new Page().add(
                new Button().setEnabled(false).setSize(30, 16).onClick(pick, 0),
                new Button().setEnabled(ready).setSize(30, 16).onClick(pick, 1).add(new Label('OK')),
                new Button().setEnabled(ready).setSize(30, 16).onClick(flag.toggle),
                new Label('yes').setVisible(flag.value))
        },
    })
    const { root, manifest } = screen.build()
    const nodes = []
    walk(finalize(root), n => nodes.push(n))
    assert.deepEqual(manifest.buttons.map(b => b.index), [1, 2])
    assert.deepEqual(nodes.filter(n => n.type === 'button').map(n => n.props.enabled), [false, false, undefined, undefined])
    assert.equal(nodes.find(n => n.type === 'toggle').name, 'cui_local_0_0_0')
    const { buttons } = screen.previewForm(manifest)
    function enabledControls(ready) {
        buttons[0] = ready ? manifest.data[0].slots[0].tag : ''
        const boxes = layout(finalize(root), {
            viewport: [240, 160],
            data: (name, source, scope) => name === '#form_button_text' ? buttons[scope.collection.index] : '',
        })
        return drawOrder(boxes).filter(b => b.enabled).map(b => b.node.type)
    }
    assert.deepEqual(enabledControls(false), [])
    assert.deepEqual(enabledControls(true), ['button', 'toggle'])
    const net = compileNeteaseScreen(screen)
    const app = new CuiApp('locked').addScreen(screen).compile()
    for (const result of [net, app]) assert.deepEqual(result.issues.filter(i => i.level === 'error'), [])
    assert.match(JSON.stringify(net.json), /#locked_prop_present_single_ready/)
    assert.match(JSON.stringify(net.json), /"target_property_name":"#enabled"/)
    const direct = defineUI({ id: 'cui_ui:direct', actions: ['pick'], page: ({pick}) => new Button().onClick(pick).setSize(20, 16) })
    assert.equal(direct.build().manifest.buttons[0].method, 'pick')
})

test('共用页面两端拒绝相同的非法属性和未声明的按钮动作', () => {
    const make = options => defineUI({ id: 'cui_ui:bench', page: () => new Page(), ...options })
    for (const compile of [screen => screen.build(), compileNeteaseScreen]) {
        assert.throws(() => compile(make({ props: { parts: { type: Array } } })), /bench.*props.parts.*max/)
        assert.throws(() => compile(make({ props: { refresh: String } })), /bench.*refresh.*保留名/)
        const button = () => new Button().setName('rail').onClick({ __method: 'startRail' })
        assert.throws(() => compile(make({ page: button })), /bench.*rail.*未声明动作.*startRail.*actions/)
    }
})
