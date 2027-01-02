import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ContainerPage, SlotGrid, compileContainer, mergeContainerFiles } from 'bedrock-cui'
import { CuiApp, useSapdon } from 'bedrock-cui/node'
import config, { form } from '../examples/native_container/cui.config.mjs'

const box = id => new ContainerPage(id, '箱子', 2).add(new SlotGrid(0, 2, 1))
const project = (...containers) => CuiApp.fromConfig({ namespace: 'lab', containers })

test('同容量方块合并路由，独立容器只在网易生成，纯容器无需表单和画布绑定', () => {
    const a = box('rack'), b = box('bin')
    const app = project(a, b, { page: a, target: 'netease', host: 'standalone' })
    for (const target of ['bedrock', 'netease']) {
        const bundle = app.compileContainers(target)
        const first = compileContainer(a, target), second = compileContainer(b, target)
        const extra = target === 'netease' ? [compileContainer(a, target, 'standalone')] : []
        assert.deepEqual(bundle.files, mergeContainerFiles(first, second, ...extra))
        assert.deepEqual(bundle.blocks.rack, { block:first.block, server:first.server })
        assert.deepEqual(bundle.standalone, extra.length ? { rack: { screenName:extra[0].screenName, slotCount:2 } } : {})
        if (extra.length) {
            const { ui, python } = app.compileNetease()
            assert.deepEqual(ui, bundle.files)
            assert.deepEqual(python, {})
        } else {
            const { files, screens } = app.compile()
            assert.deepEqual(files, { ...bundle.files, 'ui/_ui_defs.json': { ui_defs: Object.keys(bundle.files) } })
            assert.deepEqual(screens, {})
        }
    }
})

test('项目可混合普通页面和容器，两个平台都保留普通页', () => {
    const app = CuiApp.fromConfig(config, fileURLToPath(new URL('../examples/native_container/', import.meta.url)))
    const br = app.compile(), ne = app.compileNetease()
    assert.ok(br.screens[form.id])
    assert.ok(br.files['ui/server_form.json'])
    const defs = br.files['ui/_ui_defs.json'].ui_defs
    assert.equal(new Set(defs).size, defs.length)
    assert.ok(defs.includes('ui/data_driven_container_screen.json'))
    assert.ok(Object.keys(ne.python).some(path => path.endsWith('.py')))
    for (const file of Object.keys(app.compileContainers('netease').files)) assert.ok(ne.ui[file])
})

test('显式目标、重复登记和重名检查都在输出前完成', () => {
    const page = box('rack')
    assert.throws(() => project({ page, target: 'bedrock', host:'standalone' }), /仅支持网易/)
    assert.throws(() => project({ page, target: 'other' }), /target/)
    assert.throws(() => project(page, { page, target:'netease' }).compileNetease(), /重复登记/)
    assert.throws(() => project({ page, target:'netease' }).compile(), /没有国际版/)
    assert.throws(() => project({ page, target:'bedrock' }).compileNetease(), /没有网易/)
    const app = CuiApp.fromConfig({ namespace:'cui_container_rack', screens:[form], containers:[page] })
    assert.throws(() => app.compile(), /重名/)
})

test('Sapdon 登记原生方块文件，保留原有 UI 清单，不生成空表单脚本', t => {
    const root = mkdtempSync(join(tmpdir(), 'cui-native-'))
    t.after(() => rmSync(root, {recursive:true, force:true}))
    const names = [], defs = []
    let submit
    useSapdon({ namespace:'lab', containers:[box('rack')] }, {
        GRegistry:{ beforeSubmit:fn=>{submit=fn}, register:name=>names.push(name) },
        UISystemRegistry:{ addOuterUIdefs:files=>defs.push(...files) },
    }, root)
    submit([{root:'resource', path:'ui/', name:'_ui_defs', data:{ui_defs:['ui/cui_container_rack.json']}}])
    assert.deepEqual(defs, ['ui/data_driven_container_screen.json'])
    assert.deepEqual(names.sort(), ['cui_container_rack','data_driven_container_screen'])
    assert.equal(existsSync(join(root,'scripts')), false)
    assert.throws(() => submit([{root:'resource',path:'ui/',name:'data_driven_container_screen'}]), /已经登记/)
})

test('预览按经典和携带版工作区显示原槽号，保留原声明', async () => {
    const { previewContainer } = await import('bedrock-cui/internal')
    const { wide } = await import('../examples/native_container/wide.mjs')
    const before = compileContainer(wide, 'bedrock')
    for (const profile of ['classic', 'pocket']) {
        const root = previewContainer(wide, profile)
        assert.deepEqual(root.size.toJSON(), profile === 'classic' ? [234, 86] : [184, 140])
        const slots = []
        function walk(node) {
            if (/^slot_\d+$/.test(node.name)) slots.push(Number(node.name.slice(5)))
            node.children.forEach(walk)
        }
        walk(root)
        assert.deepEqual(slots.sort((a,b)=>a-b), Array.from({length:15}, (_, i)=>i))
    }
    assert.deepEqual(compileContainer(wide, 'bedrock'), before)
})
