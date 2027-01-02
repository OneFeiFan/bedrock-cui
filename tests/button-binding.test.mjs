import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Button, Panel } from 'bedrock-cui'
import { ScreenButton } from 'bedrock-cui/internal'
import { compileNamespace } from '../dist/mc/compile.js'

test('国际版两种按钮的参数检查一致，允许重复引用，拒绝循环引用', () => {
    const method = { __method:'pick' }
    const shared = {values:[null, 1, true, 'text']}
    const cycle = {items:[]}
    cycle.items.push(cycle)
    for (const b of [new Button(), new ScreenButton(0,'one','focus')]) {
        assert.equal(b.onClick(method,shared,shared), b)
        assert.deepEqual(b.binding, {method:'pick',args:[shared,shared]})
        for (const arg of [Infinity,NaN,undefined,()=>{},cycle]) {
            assert.throws(() => b.onClick(method,arg), /JSON/)
        }
        assert.equal(b.binding.args.length, 2)
    }
})

test('顶层控件名只影响编译结果，即使展开失败也不改变原对象', () => {
    class Broken extends Panel {
        beforeFinalize() { throw new Error('bad layout') }
    }
    const el = new Broken().setName('before')
    assert.throws(() => compileNamespace('foo',{demo:el}),/bad layout/)
    assert.equal(el.name,'before')
    const panel = Object.freeze(new Panel().setName('frozen'))
    assert.equal(compileNamespace('foo',{demo:panel}).json.demo.type,'panel')
    assert.equal(panel.name,'frozen')
})
