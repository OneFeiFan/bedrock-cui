import test from 'node:test'
import assert from 'node:assert/strict'
import { Button, Close, Image, Label, Page, Item, defineUI } from 'bedrock-cui'
import { CuiApp } from 'bedrock-cui/node'
import { compileNeteaseScreen } from 'bedrock-cui/netease'

test('同一页面以相同槽号生成两端动作，一个数据模型供两端读取', () => {
    const screen = defineUI({
        id: 'cui_ui:sample',
        props: {
            selected: {type:Number}, enabled: {type:Boolean}, title: {type:String, default:"沉淀 'A'"},
            cells: {type:Array, of:Item, max:2},
        },
        actions:['pick'],
        page:({title, selected, enabled, cells, pick}) => new Page().add(
            new Label(title).setSize(80,12).setOffset(0,-48),
            ...cells.map((cell, i) => new Button().onClick(pick,i).setSize(24,24).setOffset(i*26,0)
                .add(new Image(cell).setVisible(cell).setSize(16,16),new Label('•').setVisible(selected.number.eq(i)).setSize(8,8),new Label(cell).setSize(18,10))),
            new Close().setVisible(enabled).setSize(16,16).setOffset(0,52)),
    })
    const first = compileNeteaseScreen(screen)
    const bedrock = new CuiApp('sample').addScreen(screen).compile()
    const second = compileNeteaseScreen(screen)
    assert.deepEqual(first,second)
    for (const result of [first, bedrock]) assert.deepEqual(result.issues.filter(i => i.level === 'error'),[])
    const manifest = bedrock.screens[screen.id]
    assert.deepEqual(manifest.buttons.map(b=>[b.method,b.args]),[['pick',[0]],['pick',[1]],['__close',[]]])
    assert.equal(manifest.data.find(d => d.name==='cells').slots.length,2)
    const emitted = []
    screen.options.methods.pick.call({emit:(...args)=>emitted.push(args)},1)
    assert.deepEqual(emitted,[['pick',1]])
    assert.match(first.python,/OnAction\('pick', json.loads\("\[0\]"\)\)/)
    assert.match(first.python,/OnAction\('pick', json.loads\("\[1\]"\)\)/)
    assert.match(first.python,/_cui_prop\('cells', 1, 'icon'\)/)
    assert.match(first.python,/_cui_prop\('cells', 1, 'present'\)/)
    assert.match(first.python,/BF_BindFloat, '#sample_prop_number_single_selected'/)
    assert.match(JSON.stringify(first.json), /#sample_prop_number_single_selected = 1/)
    assert.doesNotMatch(JSON.stringify(first.json),/form_button|#form_text/)
    assert.ok(bedrock.files['ui/server_form.json'])
})

test('拒绝重名、缺少动作、不能跨端执行的 JS 方法', () => {
    const base = {id:'cui_ui:test',page:()=>new Page()}
    assert.throws(()=>defineUI({...base,actions:['slot','slot']}), /冲突/)
    assert.throws(()=>defineUI({...base,actions:['close']}), /冲突/)
    assert.throws(()=>compileNeteaseScreen(defineUI({...base, methods:{ok(){}}})), /JS/)
    assert.throws(()=>compileNeteaseScreen(defineUI({...base,page:({missing})=>new Label(missing)})),/未定义/)
})
