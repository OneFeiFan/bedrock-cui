import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { CuiApp } from 'bedrock-cui/node'
import config from '../examples/form_slots/cui.config.mjs'
import shared from '../examples/shared_page/cui.config.mjs'

test('构建示例包，离线执行网易独立容器与表单的客户端和服务端调用', t => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cui-slots-'))
    t.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
    const out = path.join(tmp, 'packs')
    execFileSync(process.execPath, ['examples/native_container/build.mjs', out])
    const read = file => JSON.parse(fs.readFileSync(path.join(out, file), 'utf8'))
    for (const pack of ['behavior_pack', 'resource_pack']) {
        assert.deepEqual(read('bedrock/' + pack + '/manifest.json').header.min_engine_version, [1, 26, 70])
        assert.deepEqual(read('netease/' + pack + '/manifest.json').header.min_engine_version, [1, 21, 0])
    }
    assert.deepEqual(read('netease/resource_pack/ui/_ui_defs.json').ui_defs,
        ['ui/cui_container_lab_bench.json', 'ui/cui_ui_container_lab_bench.json'])
    assert.deepEqual(read('bedrock/resource_pack/ui/_ui_defs.json').ui_defs,
        ['ui/cui_container_lab_bench.json', 'ui/data_driven_container_screen.json'])
    assert.ok(read('bedrock/resource_pack/ui/data_driven_container_screen.json').cui_desktop_15)
    assert.ok(read('bedrock/resource_pack/ui/cui_container_lab_bench.json').desktop)
    const block = read('bedrock/behavior_pack/blocks/lab_bench.json')
    assert.equal(block.format_version, '1.26.70')
    const container = block['minecraft:block'].components['minecraft:block_entity'].container
    assert.equal(container.slot_count, 15)
    assert.equal(container.show_ui_on_interaction, true)
    for (const lang of ['zh_CN', 'en_US']) {
        const file = path.join(out, 'bedrock/resource_pack/texts', lang + '.lang')
        const title = fs.readFileSync(file, 'utf8').split(/\r?\n/).find(line => line.startsWith(container.title + '='))
        assert.match(title, /=.*9\D+1\D+5/)
    }
    const bp = path.join(out, 'netease/behavior_pack')
    const { python } = CuiApp.fromConfig(config, 'examples/form_slots').compileNetease()
    fs.mkdirSync(path.join(bp, 'demo/client'), { recursive: true })
    fs.writeFileSync(path.join(bp, 'demo/client/tray.py'), python['demo/client/tray.py'])
    fs.copyFileSync('examples/form_slots/netease.py', path.join(bp, 'demo/client/netease.py'))
    fs.copyFileSync('examples/form_slots/transfer.py', path.join(bp, 'transfer.py'))
    const materials = CuiApp.fromConfig(shared, 'examples/shared_page').compileNetease()
    fs.writeFileSync(path.join(bp, 'demo/client/materials.py'), materials.python['demo/client/materials.py'])
    fs.copyFileSync('examples/shared_page/MaterialPanel.py', path.join(bp, 'demo/client/MaterialPanel.py'))
    const result = execFileSync(process.platform === 'win32' ? 'python' : 'python3',
        ['-B', 'tests/netease_slots_mock.py', bp], { encoding:'utf8' })
    assert.match(result, /slots ok/)
})
