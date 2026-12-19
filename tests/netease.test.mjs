import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Button, Label, Panel } from 'bedrock-cui'
import { form } from 'bedrock-cui/internal'
import { compileNeteaseScreen } from 'bedrock-cui/netease'

test('独立画布复用 CUI 控件，按钮和 ESC 只调用网易绑定', () => {
    const { json, python, issues, resourcePath, screenDef } = compileNeteaseScreen('lab', ({field,button}) =>
        new Panel().add(new Label(field('title')), new Label(field('title')),
            button('refresh').add(new Label('刷新')), button('close')))
    assert.equal(resourcePath, 'ui/lab.json')
    assert.equal(screenDef, 'lab.main')
    assert.equal(json['main@common.base_screen'].$screen_content, 'lab.content')
    assert.deepEqual(json['main@common.base_screen'].button_mappings.map(m => m.to_button_id),
        ['#lab_action_close', '#lab_action_close'])
    assert.equal(issues.filter(i => i.level === 'error').length, 0)
    assert.doesNotMatch(JSON.stringify(json), /form_buttons|form_button_click|#form_text/)
    assert.equal((python.match(/BF_BindString, '#lab_value_title'/g) ?? []).length, 1)
    assert.equal((python.match(/BF_ButtonClickUp, '#lab_action_close'/g) ?? []).length, 1)
    assert.match(python, /self\.OnAction\('refresh', args\)/)
    assert.match(python, /SCREEN_DEF = 'lab.main'/)
    assert.match(python, /clientApi.PopScreen\(\)/)
})

test('不同集合的同名字段独立编译，网格按实际行数隐藏多余控件', () => {
    const {json, python, issues} = compileNeteaseScreen('lab', ({grid}) => new Panel().add(
        grid('queue',3,2,row => new Label(row('label'))),
        grid('done',1,1,row => new Label(row('label')))))
    assert.deepEqual(issues.filter(i => i.level === 'error'), [])
    const [a,b] = json.content.controls[0].panel0.controls
    assert.equal(a.queue.grid_item_template, 'lab.cell_queue')
    assert.deepEqual(a.queue.grid_dimensions, [3,2])
    assert.equal(b.done.collection_name, 'lab_done')
    assert.ok(json.cell_queue.bindings.some(binding => binding.target_property_name === '#visible'))
    assert.match(python, /BF_BindBool, 'lab_queue', '#lab_has_queue'/)
    assert.match(python, /BF_BindString, 'lab_queue', '#lab_row_5_queue_label'/)
    assert.match(python, /BF_BindString, 'lab_done', '#lab_row_4_done_label'/)
    assert.match(python, /0 <= index < len\(rows\)/)
})

test('不把缺少接收者的表单、跨集合引用或拼写错误静默编译成网易界面', () => {
    const {issues} = compileNeteaseScreen('lab', () => new Panel().add(new Button(), new Label(form.text)))
    assert.ok(issues.some(i => i.rule === 'netease-action'))
    assert.ok(issues.some(i => i.rule === 'netease-form'))
    assert.throws(() => compileNeteaseScreen("bad-name", () => new Panel()),/标识符/)
    assert.throws(() => compileNeteaseScreen('lab', ({button}) => button("x'")), /标识符/)
    assert.throws(() => compileNeteaseScreen('lab', ({field}) => {
        field('x', 'int')
        return new Label(field('x'))
    }), /不同类型/)
    assert.throws(() => compileNeteaseScreen('lab', ({grid}) =>
        grid('slots',0,1,() => new Panel())), /正整数/)
    let first
    const mixed = compileNeteaseScreen('lab', ({grid}) => new Panel().add(
        grid('left',1,1,row => new Label(first = row('title'))),
        grid('right',1,1,() => new Label(first))))
    assert.ok(mixed.issues.some(i => i.rule === 'collection-mismatch'))
})
