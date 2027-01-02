import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import * as cui from 'bedrock-cui'

test('页面入口只提供一种行内图标写法，不泄露编译器和预览钩子', () => {
    for (const name of ['InlineIcon', 'screenOf', 'compileNamespace', 'finalize', 'drawOrder', 'activeEffect']) {
        assert.equal(Object.hasOwn(cui, name), false, name)
    }
    assert.deepEqual(Object.keys(cui).filter(name => name.startsWith('_')), [])
    const texture = cui.Texture.of('textures/items/diamond')
    assert.equal(cui.icon(texture), cui.icon(texture.path))
    assert.notEqual(cui.icon(texture, 16), cui.icon(texture))
})

const examples = new URL('../examples/', import.meta.url)
test('示例命令、手册和示例索引覆盖仓库里的项目', () => {
    const names = readdirSync(examples).filter(name => existsSync(new URL(name + '/cui.config.mjs', examples)))
    const output = execFileSync(process.execPath, ['scripts/example.mjs'], { encoding: 'utf8' })
    assert.deepEqual(output.trim().split(/\r?\n/).slice(1).sort(), names.sort())
    for (const file of ['README.md', '../docs/guide/examples/choose.md']) {
        const md = readFileSync(new URL(file, examples), 'utf8')
        for (const name of names) assert.ok(md.includes('[' + name + ']('), file + ' 缺少 ' + name)
    }
})

for (const dir of readdirSync(examples, { withFileTypes: true })) {
    // 旧日成就有独立的 package.json。在它自己的 tests/ui.test.mjs 中检查页面入口。
    if (!dir.isDirectory() || dir.name === 'legacy_achievements') continue
    const url = new URL(dir.name + '/cui.config.mjs', examples)
    if (!existsSync(url)) continue
    test('示例按公开入口加载页面 · ' + dir.name, async () => {
        const { default: config } = await import(url.href)
        assert.ok(config.screens.length > 0)
        for (const screen of config.screens) {
            assert.ok(screen instanceof cui.Screen, screen.id)
            assert.ok(screen.build().root instanceof cui.Element, screen.id)
        }
    })
}
