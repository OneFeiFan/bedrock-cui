import test from 'node:test'
import assert from 'node:assert/strict'
import { Button, ContainerPage, Label, Page, Panel, Slot, SlotGrid, compileContainer, defineUI } from 'bedrock-cui'
import { CuiApp, useSapdon } from 'bedrock-cui/node'
import { compileNeteaseScreen } from 'bedrock-cui/netease'
import { channelPage } from '../examples/native_container/channel/page.mjs'

const inventory = 'demo:rack'
const box = () => new ContainerPage('rack', '材料架', 1).add(new Slot(0))
const rack = box()
const picker = defineUI({
    id: 'cui_ui:rack',
    actions: ['pick'],
    page: ({pick}) => new Page().add(rack.renderFormSlots(i => new Button().onClick(pick, i).add(new Label(String(i))))),
})
const project = { namespace: 'lab', screens: [picker], netease: { scriptDir: 'demo/client' } }
const native = { inventory, native: rack, target: 'netease' }
const form = { inventory, form: picker }
const config = { ...project, containers: [{ page: rack, target: 'netease' }] }

test('要求原生拖拽时，漏登记、错平台、错宿主和同名替身均在执行页面或挂接 Sapdon 之前失败', () => {
    const missing = { ...project, inventoryRoutes: [native] }
    const error = /netease\/demo:rack.*native rack.*原生.*screens.*containers.*netease\/block/
    assert.throws(() => CuiApp.fromConfig(missing), error)
    assert.throws(() => useSapdon(missing, {}), error)
    assert.throws(() => useSapdon({ ...missing, netease: undefined, inventoryRoutes: [{ inventory, native: rack }] }, {}),
        /bedrock.*rack.*containers/)
    for (const entry of [box(), { page: rack, target: 'bedrock' }, { page: rack, target: 'netease', host: 'standalone' }])
        assert.throws(() => CuiApp.fromConfig({ ...missing, containers: [entry] }), error)
    assert.throws(() => CuiApp.fromConfig({ ...config, inventoryRoutes: [{ ...native, native: picker }] }),
        /cui_ui:rack.*原生.*containers/)
    assert.throws(() => CuiApp.fromConfig({ ...config, screens: [], inventoryRoutes: [form] }), /cui_ui:rack.*screens/)
})

test('同一库存按平台互斥，旧档和新方块可以分别交给普通页面和原生容器', () => {
    for (const routes of [[native, form], [form, native]]) {
        assert.throws(() => CuiApp.fromConfig({ ...config, inventoryRoutes: routes }),
            /netease\/demo:rack.*冲突.*(rack.*cui_ui:rack|cui_ui:rack.*rack)/)
    }
    for (const route of [{ ...form, inventory: 'demo:rack_old' }, { ...form, target: 'bedrock' }]) {
        const app = CuiApp.fromConfig({ ...config, inventoryRoutes: [native, route] })
        assert.ok(app.compile().screens[picker.id])
        const {ui, python} = app.compileNetease()
        assert.ok(Object.keys(python).length)
        assert.ok(ui['ui/cui_container_rack.json'])
        assert.doesNotMatch(JSON.stringify(ui), /cuiSlotKind/)
    }
    const standalone = { ...native, host: 'standalone' }
    const app = CuiApp.fromConfig({ ...config, containers: [{ page: rack, target: 'netease', host: 'standalone' }],
        inventoryRoutes: [standalone] })
    assert.ok(app.compileContainers('netease').standalone.rack)
})

test('真实槽位不能直接挂到普通页，两端独立编译均给出修复方法', () => {
    for (const screens of [[rack], { rack }])
        assert.throws(() => CuiApp.fromConfig({ ...project, screens }), /rack.*containers.*screens/)
    assert.throws(() => CuiApp.fromConfig({ ...project, containers: [picker] }), /cui_ui:rack.*ContainerPage/)
    assert.throws(() => compileNeteaseScreen(rack), /rack.*compileContainer/)
    assert.throws(() => compileContainer(picker, 'bedrock'), /cui_ui:rack.*ContainerPage/)
    const invalid = defineUI({ id: 'cui_ui:wrong', page: () => new Page().add(new Panel().add(new SlotGrid(0, 2, 1))) })
    const error = /cui_ui:wrong.*原生槽位.*containers.*renderFormSlots/
    assert.throws(() => invalid.build(), error)
    assert.throws(() => compileNeteaseScreen(invalid), error)
    assert.throws(() => compileNeteaseScreen('canvas', () => new Panel().add(new Slot(0))), /canvas.*原生槽位.*compileContainer/)
})

test('新旧布局副本都不能编译成原生库存，真实槽旁允许按钮和进度条', () => {
    const cell = () => new Button()
    for (const target of ['bedrock', 'netease']) {
        for (const method of ['renderSlots', 'renderFormSlots']) {
            const copy = rack[method](cell)
            assert.throws(() => compileContainer(copy, target), /rack.*renderFormSlots.*拖拽.*SlotGrid/)
            const pocket = box().setPocketLayout(new Panel().setSize(162,18).add(copy))
            assert.throws(() => compileContainer(pocket, target), /rack_pocket.*renderFormSlots.*SlotGrid/)
        }
        const simulated = new ContainerPage('simulated', '模拟', 1).add(cell())
        assert.throws(() => compileContainer(simulated, target), /simulated.*未显示.*SlotGrid/)
        const { files } = compileContainer(channelPage(target), target)
        if (target === 'netease') assert.match(JSON.stringify(files), /#cui_link_progress/)
        assert.match(JSON.stringify(files), /common\.container_item/)
    }
})
