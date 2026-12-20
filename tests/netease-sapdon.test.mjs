import test from 'node:test'
import assert from 'node:assert/strict'
import { Button, Image, Page, Texture, defineUI } from 'bedrock-cui'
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
