import test from 'node:test'
import assert from 'node:assert/strict'
import { Button, Image, Label, Page, Texture, defineUI } from 'bedrock-cui'
import { CuiApp, useSapdon } from 'bedrock-cui/node'
import { compileNeteaseScreen } from 'bedrock-cui/netease'

function page(id = 'sample', size = 18, slot = 0) {
    return defineUI({
        id: 'cui_ui:' + id, actions: ['pick'],
        page: ({ pick }) => new Page().add(
            new Button().setSize(size, size).onClick(pick, slot)
                .add(new Image(Texture.SOLID).setSize(8, 8))),
    })
}

function fixture() {
    const entries = [{ root: 'resource', path: 'ui/', name: '_ui_defs',
        data: { ui_defs: ['ui/container_screen.json'], mark: 1 } }]
    const hooks = [], resolvers = []
    const api = {
        GRegistry: {
            beforeSubmit: fn => hooks.push(fn),
            register: (name, root, path, data) => entries.push({ name, root, path, data }),
        },
        addPacketResolver: fn => resolvers.push(fn),
    }
    const submit = () => {
        for (const hook of hooks) hook([...entries])
        return resolvers[0]({ entries })
    }
    return { api, entries, submit }
}

test('网易 useSapdon 与独立编译共享双布局、Python 和 PNG，保留外部界面', () => {
    const { api, entries, submit } = fixture()
    const screen = page()
    const config = {
        namespace: 'test', screens: [screen],
        netease: { scriptDir: 'demo/client', moduleName: () => 'Canvas', pocket: [page('sample', 28)] },
    }
    useSapdon(config, api)
    assert.equal(entries.length, 1)
    const standalone = CuiApp.fromConfig(config).compileNetease()
    const { files, consumed } = submit()
    const byPath = Object.fromEntries(files.map(f => [f.root + '/' + f.path + f.name + '.' + f.ext, f.data]))
    assert.equal(consumed.length, 2)
    assert.equal(files.length, 4)
    const ui = JSON.parse(byPath['resource/ui/sample.json'])
    assert.deepEqual(ui, standalone.ui['ui/sample.json'])
    assert.deepEqual(ui.content.controls.map(c => Object.keys(c)[0]), ['classic','pocket'])
    assert.deepEqual(JSON.parse(byPath['resource/ui/_ui_defs.json']), {
        ui_defs: ['ui/container_screen.json', 'ui/sample.json'], mark: 1,
    })
    assert.equal(byPath['behavior/demo/client/Canvas.py'], compileNeteaseScreen(screen).python)
    assert.equal(byPath['behavior/demo/client/Canvas.py'], standalone.python['demo/client/Canvas.py'])
    const png = Texture.SOLID + '.png'
    assert.deepEqual(Buffer.from(byPath['resource/' + png], 'base64'), standalone.textures[png])
})

test('已有 UISystemRegistry 时委托它合并，不接管已有定义', () => {
    const { api, submit } = fixture()
    const defs = []
    api.UISystemRegistry = { addOuterUIdefs: paths => defs.push(...paths) }
    new CuiApp('test').addScreen(page()).useSapdon(api, { netease: { scriptDir: 'demo' } })
    const { files } = submit()
    assert.deepEqual(defs, ['ui/sample.json'])
    assert.ok(files.some(f => f.name === 'sample' && f.ext === 'py'))
    assert.ok(!files.some(f => f.name === '_ui_defs'))
})

test('缺少解析器、槽号不一致、越界或重名均拒绝输出', () => {
    const app = new CuiApp('test').addScreen(page())
    const options = { scriptDir: 'demo' }
    assert.throws(() => app.useSapdon({}, { netease: options }), /addPacketResolver/)
    assert.throws(() => app.compileNetease({ ...options, pocket: [page('sample', 20, 1)] }), /不一致/)
    assert.throws(() => app.compileNetease({ scriptDir: '../outside' }), /scriptDir/)
    assert.throws(() => app.compileNetease({ ...options, moduleName: () => 'a.b' }), /标识符/)
    assert.throws(() => app.compileNetease({ ...options, pocket: [page('extra')] }), /缺少对应/)
    app.addScreen(page('second'))
    assert.throws(() => app.compileNetease({ ...options, moduleName: () => 'same' }), /重名/)
})

test('同页 pocket 共用 props 和动作，独立入口、配置和 Sapdon 输出一致', () => {
    const classic = page(), touch = page('sample', 28)
    const dual = defineUI({ id: classic.id, actions: ['pick'], page: classic.options.page, pocket: touch.options.page })
    const direct = compileNeteaseScreen(dual)
    const options = { scriptDir: 'demo' }
    const config = { namespace: 'demo', screens: [dual], netease: options }
    const paired = new CuiApp('demo').addScreen(classic).compileNetease({ ...options, pocket: [touch] })
    assert.deepEqual(CuiApp.fromConfig(config).compileNetease(), paired)
    assert.deepEqual(direct.json, paired.ui['ui/sample.json'])
    assert.equal(direct.python, paired.python['demo/sample.py'])
    assert.deepEqual(dual.build().manifest, classic.build().manifest)
    const { api, submit } = fixture()
    useSapdon(config, api)
    assert.deepEqual(JSON.parse(submit().files.find(f => f.name === 'sample' && f.ext === 'json').data), direct.json)
    assert.throws(() => compileNeteaseScreen(dual, { pocket: touch }), /重复指定/)
})

test('双布局绑定诊断指出按钮路径、槽号和不同的属性', () => {
    const draw = n => ({ pick }) => new Page().setName('tray').add(
        new Button().setName('cell').onClick(pick, n).setSize(20, 20))
    const dual = defineUI({ id: 'cui_ui:tray', actions: ['pick'], page: draw(12), pocket: draw(13) })
    assert.throws(() => compileNeteaseScreen(dual), /不一致.*pick\(12\).*tray\/cell.*pick\(13\)/)
    const field = type => defineUI({ id: 'cui_ui:tray', props: { count: { type } }, page: () => new Page() })
    assert.throws(() => compileNeteaseScreen(field(Number), { pocket: field(Boolean) }), /count.*Number.*Boolean/)
})

test('按属性名匹配绑定，允许声明顺序不同，拒绝缺少的图标通道', () => {
    const props = { title: { type: String }, count: { type: Number } }
    const view = ({ title }) => new Page().add(new Label(title).setSize(60, 12))
    const screen = (fields, page) => defineUI({ id: 'cui_ui:fields', props: fields, page })
    const classic = screen(props, view)
    const reversed = screen({ count: props.count, title: props.title }, view)
    assert.equal(compileNeteaseScreen(classic, { pocket: reversed }).python, compileNeteaseScreen(classic).python)
    const withIcon = screen(props, ({ title }) => new Page().add(new Image(title.icon).setSize(12, 12)))
    assert.throws(() => compileNeteaseScreen(withIcon, { pocket: reversed }), /字段绑定不一致.*prop_icon_single_title.*携带版 缺少/)
})

test('登记和网易提交不经过国际版构建，编译次序不改变两端文件', () => {
    const calls = []
    const layout = profile => ({ pick }) => {
        calls.push(profile)
        return new Page().add(new Button().onClick(pick, 2).setSize(16, 16))
    }
    const sample = defineUI({ id: 'cui_ui:only', actions: ['pick'], page: layout('classic'), pocket: layout('pocket') })
    const config = { namespace: 'only', screens: [sample], netease: { scriptDir: 'demo' } }
    const app = CuiApp.fromConfig(config)
    const { api, submit } = fixture()
    useSapdon(config, api)
    assert.deepEqual(calls, [])
    submit()
    assert.deepEqual(calls.splice(0), ['classic', 'pocket'])
    const canvas = app.compileNetease()
    assert.deepEqual(calls.splice(0), ['classic', 'pocket'])
    const form = app.compile()
    assert.deepEqual(calls.splice(0), ['classic'])
    assert.deepEqual(app.compileNetease(), canvas)
    assert.deepEqual(app.compile(), form)
    assert.deepEqual(calls, ['classic', 'pocket', 'classic'])
})

test('网易检查 JS 字段时不运行 state、computed 或页面函数', () => {
    const fail = () => assert.fail('不应执行国际版代码')
    for (const [field, extra] of [['state', { state: fail }], ['computed.total', { computed: { total: fail } }],
        ['methods.run', { methods: { run: fail } }], ['onOpen', { onOpen: fail }]]) {
        const sample = defineUI({ id: 'cui_ui:machine', page: fail, ...extra })
        const app = new CuiApp('demo').addScreen(sample)
        assert.throws(() => app.compileNetease({ scriptDir: 'demo' }), error =>
            ['cui_ui:machine', '网易', field, 'props', 'actions'].every(word => error.message.includes(word)))
    }
    const app = CuiApp.fromConfig({ namespace: 'demo', screens: { 'cui_ui:raw': fail } })
    assert.throws(() => app.compileNetease({ scriptDir: 'demo' }), /defineUI/)
})

test('网易纯容器项目可省略 Python 目录，遇到已登记的独立界面时不部分写入', async () => {
    const { page } = await import('../examples/native_container/page.mjs')
    const config = { namespace:'lab', containers:[page, { page, target:'netease', host:'standalone' }], netease:{} }
    const { api, submit } = fixture()
    useSapdon(config, api)
    const { files } = submit()
    assert.ok(files.some(f => f.name === 'cui_container_' + page.id))
    assert.ok(files.some(f => f.name === 'cui_ui_container_' + page.id))
    assert.ok(!files.some(f => f.ext === 'py'))
    const collision = fixture()
    collision.entries.push({root:'resource', path:'ui/', name:'cui_ui_container_' + page.id})
    useSapdon(config, collision.api)
    assert.throws(collision.submit, /已经登记/)
    assert.equal(collision.entries.length, 2)
})
