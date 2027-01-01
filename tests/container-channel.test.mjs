import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'

test('方块通信示例共用 15 格，两端都不加载表单或独立容器', t => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cui-channel-'))
    t.after(() => fs.rmSync(tmp, {recursive:true, force:true}))
    const out = path.join(tmp, 'packs')
    execFileSync(process.execPath, ['examples/native_container/build.mjs', out, '--channel'])
    const read = name => fs.readFileSync(path.join(out, name), 'utf8')
    for (const target of ['bedrock', 'netease']) {
        const ui = JSON.parse(read(target + '/resource_pack/ui/cui_container_lab_bench.json'))
        const collection = target === 'bedrock' ? 'container_items' : 'netease_container'
        for (const body of [ui.body, ui.pocket_body]) {
            const json = JSON.stringify(body)
            const slots = []
            JSON.parse(json, (_, node) => {
                if (node?.$item_collection_name === collection) slots.push(node.collection_index)
                return node
            })
            assert.deepEqual(slots, Array.from({length:15}, (_, i) => i))
            assert.doesNotMatch(json, /form_buttons|netease_ui_container/)
            assert.match(json, /E Craft/)
            assert.match(json, /F Rail/)
            if (target === 'netease') {
                for (const id of ['craft','start_rail','reply','progress']) assert.ok(json.includes('#cui_link_' + id))
            } else assert.match(json, /#hud_title_text_string/)
        }
    }
    const result = execFileSync(process.platform === 'win32' ? 'python' : 'python3',
        ['-B','tests/netease_slots_mock.py',path.join(out,'netease/behavior_pack'),'--channel'], {encoding:'utf8'})
    assert.match(result, /channel ok/)
})

test('国际版测试脚本分开记录玩家，只向还在查看该方块的玩家发送测试数据', () => {
    const signals = {}
    const afterEvents = new Proxy({}, {get: (_, name) => ({subscribe(fn) { signals[name] = fn }})})
    let step
    const system = {afterEvents, runInterval(fn) { step = fn }}
    const source = fs.readFileSync('examples/native_container/channel/server.js', 'utf8')
    vm.runInNewContext(source.replace("import { system, world } from '@minecraft/server'", ''),
        {system, world:{afterEvents}, console:{warn(){}}})
    const block = {typeId:'cui_demo:lab_bench', dimension:{id:'d'}, location:{x:2,y:3,z:4}}
    function visitor(id) {
        const titles = [], log = []
        const entity = {id, typeId:'minecraft:player', isValid:true, dimension:block.dimension,
            sendMessage(message) { log.push(message) },
            onScreenDisplay:{setTitle(value) { titles.push(value) }, setActionBar(){}}}
        signals.blockContainerOpened({block,openSource:{entity}})
        return {titles,log,entity}
    }
    const a = visitor('a'), b = visitor('b')
    signals.playerButtonInput({player:a.entity})
    signals.blockContainerClosed({block:{...block,location:{x:1,y:3,z:4}},closeSource:{entity:a.entity}})
    step()
    signals.blockContainerClosed({block,closeSource:{entity:a.entity}})
    step()
    signals.playerLeave({playerId:'b'})
    step()
    assert.deepEqual(a.titles, ['T5','T25'])
    assert.deepEqual(b.titles, ['T5','T25','T50'])
    assert.match(a.log.at(-1), /CLOSE tx=2 input=1 bar=0 evt=0/)
})
