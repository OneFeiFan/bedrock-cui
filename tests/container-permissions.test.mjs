import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { compileContainer, ContainerPage, defineContainer, Panel, SlotGrid } from 'bedrock-cui'
import { CuiApp } from 'bedrock-cui/node'

const box = () => new ContainerPage('box', '样本盒', 3).add(new SlotGrid(0, 3, 1))
const config = result => result.block.components['netease:block_container']

test('漏斗规则按方块编译，未设置的旧页面和独立容器保持原样', () => {
    assert.ok(!('hopper' in config(compileContainer(box(), 'netease'))))
    assert.ok(!('server' in compileContainer(box(), 'netease', 'standalone')))
    const slots = [0, 2]
    const page = defineContainer({
        id: 'machine', title: '样本盒', slotCount: 3,
        hopper: {input: [{face: 1, slots}], output: false},
        page: () => new Panel().setSize(54, 18).add(new SlotGrid(0, 3, 1)),
    })
    slots.length = 0
    const first = new CuiApp('demo').compileContainer(page, 'netease')
    const expected = {input: true, input_slot: [{face: 1, slot: [0, 2]}], output: false}
    assert.deepEqual(config(first).hopper, expected)
    config(first).hopper.input_slot[0].slot.pop()
    assert.deepEqual(config(compileContainer(page, 'netease')).hopper, expected)
    assert.throws(() => compileContainer(page, 'bedrock'), /bedrock\/block machine\.hopper.*漏斗权限/)
    assert.throws(() => compileContainer(page, 'netease', 'standalone'), /netease\/standalone machine\.hopper.*漏斗权限/)
    for (const input of [true, false]) {
        const hopper = {input, output: !input}
        assert.deepEqual(config(compileContainer(box().setHopper(hopper), 'netease')).hopper, hopper)
    }
})

test('拒绝会被引擎解释为全部放行的空列表及不合法的槽号和输入面', () => {
    const rule = {face: 1, slots: [0]}
    for (const input of [[], Array(1), [rule, rule], [{face: 6, slots: [0]}], null,
        ...[[], [3], [-1], [0, 0], [1.5], Array(1)].map(slots => [{face: 1, slots}])]) {
        assert.throws(() => box().setHopper({input, output: false}), /漏斗/)
    }
    assert.throws(() => box().setHopper({input: false, output: [1]}), /漏斗/)
    assert.throws(() => box().setHopper({input: true, input_slot: [rule], output: false}), /漏斗/)
})

test('国际版模块只改原槽 lockMode，拒绝错位、空槽和已有的背包锁', async () => {
    const src = compileContainer(box(), 'bedrock').server
    const js = src.replace("import { ItemLockMode } from '@minecraft/server'",
        "const ItemLockMode = {none:'none', slot:'slot', inventory:'inventory'}")
    const {BlockSlots} = await import('data:text/javascript,' + encodeURIComponent(js))
    let writes = 0, mode = 'none'
    const slot = {hasItem: () => true, get lockMode() {return mode}, set lockMode(v) {writes++; mode = v}}
    const container = {size: 3, getSlot(i) {assert.equal(i, 2); return slot}}
    const slots = new BlockSlots(container)
    for (const locked of [true, false]) {
        assert.equal(slots.setItemLocked(2, locked), true)
        assert.equal(mode, locked ? 'slot' : 'none')
        assert.equal(slots.setItemLocked(2, locked), false)
    }
    for (const i of [-1, 3, 1.1, true]) assert.throws(() => slots.setItemLocked(i, true), /Invalid/)
    assert.throws(() => slots.setItemLocked(2, 1), /Invalid/)
    mode = 'inventory'
    assert.throws(() => slots.setItemLocked(2, false), /another lock/)
    slot.hasItem = () => false
    assert.throws(() => slots.setItemLocked(2, true), /Empty/)
    container.size = 4
    assert.throws(() => slots.setItemLocked(2, true), /size/)
    assert.equal(writes, 2)
})

test('网易模块保留来源、耐久等物品信息，拒绝静默写入失败', () => {
    const input = compileContainer(box(), 'netease').server
    execFileSync(process.platform === 'win32' ? 'python' : 'python3',
        ['-B', 'tests/netease_item_lock.py'], {input})
})
