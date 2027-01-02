// 原生拖动：输出 input_panel；累计位移与 offset 独立，预览按同一方向和父尺寸约束排版。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Anchor, Draggable, Grid, Panel, Stack, defineUI } from 'bedrock-cui'
import { compileNamespace } from '../dist/mc/compile.js'
import { finalize } from '../dist/core/element.js'
import { findBox, layout } from '../dist/layout/engine.js'

const run = (root, env = {}) => layout(finalize(root), { viewport: [200, 100], ...env })
const R = box => [box.rect.x, box.rect.y, box.rect.w, box.rect.h]
const top = (element, name, w, h, x = 0, y = 0) => element.setName(name).setSize(w, h).setAnchor(Anchor.TOP_LEFT).setOffset(x, y)

test('Draggable：默认双向、无边界；编译为可接受主选择键的 input_panel，并保留子树', () => {
    const drag = top(new Draggable(), 'drag', 60, 30).add(top(new Panel(), 'child', 10, 8, 3, 4))
    assert.equal(drag.dragDirection, 'both')
    assert.equal(drag.dragContained, false)
    const { json } = compileNamespace('t', { drag })
    const out = json.drag
    assert.equal(out.type, 'input_panel')
    assert.equal(out.draggable, 'both')
    assert.equal(out.contained, false)
    assert.deepEqual(out.button_mappings, [{
        from_button_id: 'button.menu_select', to_button_id: 'button.menu_select', mapping_type: 'pressed',
        button_up_right_of_first_refusal: true,
    }])
    assert.equal(out.controls[0].child.type, 'panel')
    assert.deepEqual(out.controls[0].child.offset, [3, 4])
})

test('Draggable：单轴方向与 contained 属性进入原生输出；none 不声明拖动或按键映射', () => {
    for (const direction of ['both', 'horizontal', 'vertical', 'none']) {
        const drag = top(new Draggable(), 'drag', 40, 20).setDragDirection(direction).setDragContained(true)
        const out = compileNamespace('t', { drag }).json.drag
        assert.equal(out.type, 'input_panel')
        assert.equal(out.contained, true)
        if (direction === 'none') {
            assert.equal(Object.hasOwn(out, 'draggable'), false)
            assert.equal(Object.hasOwn(out, 'button_mappings'), false)
        } else {
            assert.equal(out.draggable, direction)
            assert.equal(out.button_mappings[0].mapping_type, 'pressed')
            assert.equal(out.button_mappings[0].button_up_right_of_first_refusal, true)
        }
    }
})

test('Draggable：链式设置与直接赋值一致；非法方向立即报错，clone 保留配置且子树独立', () => {
    const drag = new Draggable()
    assert.equal(drag.setDragDirection('horizontal'), drag)
    assert.equal(drag.setDragContained(true), drag)
    drag.dragDirection = 'vertical'
    drag.dragContained = false
    drag.set({ dragDirection: 'both', dragContained: true }).add(new Panel().setName('child').setSize(10, 8))
    for (const value of ['diagonal', '', null, false, 42]) {
        assert.throws(() => drag.setDragDirection(value))
        assert.throws(() => { drag.dragDirection = value })
        assert.throws(() => drag.set({ dragDirection: value }))
    }
    const copy = drag.clone()
    assert.ok(copy instanceof Draggable)
    assert.equal(copy.dragDirection, 'both')
    assert.equal(copy.dragContained, true)
    assert.notEqual(copy.props, drag.props)
    assert.notEqual(copy.children[0], drag.children[0])
    assert.equal(copy.children[0].parent, copy)
    copy.setDragDirection('none').setDragContained(false)
    copy.children[0].setSize(30, 40)
    assert.equal(drag.dragDirection, 'both')
    assert.equal(drag.dragContained, true)
    assert.deepEqual(drag.children[0].props.size, [10, 8])
})

test('拖动布局：按完整路径读取累计位移，自身和子树一起移动，不修改初始 offset', () => {
    const drag = top(new Draggable(), 'drag', 60, 30, 11, 7).add(top(new Panel(), 'child', 10, 8, 3, 4))
    const root = top(new Panel(), 'root', 200, 100).add(drag)
    const paths = []
    const boxes = run(root, { dragOffset: path => { paths.push(path); return [21, -12] } })
    assert.deepEqual(paths, ['root/drag'])
    assert.deepEqual(R(findBox(boxes, 'drag')), [32, -5, 60, 30])
    assert.deepEqual(R(findBox(boxes, 'child')), [35, -1, 10, 8])
    assert.equal(findBox(boxes, 'drag').drag.direction, 'both')
    assert.deepEqual(findBox(boxes, 'drag').drag.offset, [21, -12])
    assert.deepEqual(drag.props.offset, [11, 7])
    const initial = run(root)
    assert.deepEqual(R(findBox(initial, 'drag')), [11, 7, 60, 30])
    assert.deepEqual(findBox(initial, 'drag').drag.offset, [0, 0])
    assert.equal(findBox(initial, 'root').drag, undefined)
})

test('拖动布局：单轴忽略另一方向；none 保留零位移元信息且不移动', () => {
    for (const [direction, wanted] of [
        ['both', [15, -17]], ['horizontal', [15, 0]], ['vertical', [0, -17]], ['none', [0, 0]],
    ]) {
        const root = top(new Panel(), 'root', 100, 60).add(top(new Draggable(), 'drag', 40, 20, 5, 6).setDragDirection(direction))
        const box = findBox(run(root, { dragOffset: () => [15, -17] }), 'drag')
        assert.deepEqual(R(box), [5 + wanted[0], 6 + wanted[1], 40, 20], direction)
        assert.equal(box.drag.direction, direction)
        assert.deepEqual(box.drag.offset, wanted, direction)
    }
})

test('拖动布局：contained 按父尺寸减自身尺寸限制累计位移，初始 offset 仍独立', () => {
    const root = top(new Panel(), 'root', 100, 60).add(top(new Draggable(), 'drag', 40, 20, 12, -9).setDragContained(true))
    let box = findBox(run(root, { dragOffset: () => [999, -999] }), 'drag')
    assert.deepEqual(box.drag.max, [60, 40])
    assert.deepEqual(box.drag.offset, [60, 0])
    assert.deepEqual(R(box), [72, -9, 40, 20])
    box = findBox(run(root, { dragOffset: () => [-50, 99] }), 'drag')
    assert.deepEqual(box.drag.offset, [0, 40])
    assert.deepEqual(R(box), [12, 31, 40, 20])
})

test('拖动布局：contained 的大控件不能得到负的移动上限；单轴限制仍生效', () => {
    const root = top(new Panel(), 'root', 100, 60).add(
        top(new Draggable(), 'large', 140, 80).setDragContained(true),
        top(new Draggable(), 'horizontal', 40, 20).setDragContained(true).setDragDirection('horizontal'),
        top(new Draggable(), 'vertical', 40, 20).setDragContained(true).setDragDirection('vertical'))
    const boxes = run(root, { dragOffset: () => [999, 999] })
    assert.deepEqual(findBox(boxes, 'large').drag.max, [0, 0])
    assert.deepEqual(findBox(boxes, 'large').drag.offset, [0, 0])
    assert.deepEqual(findBox(boxes, 'horizontal').drag.offset, [60, 0])
    assert.deepEqual(findBox(boxes, 'vertical').drag.offset, [0, 40])
})

test('拖动布局：NaN 和无穷位移在各自轴上归零，有限的另一轴仍有效', () => {
    const root = top(new Panel(), 'root', 100, 60).add(top(new Draggable(), 'drag', 40, 20, 5, 6))
    for (const [given, wanted] of [
        [[NaN, Infinity], [0, 0]], [[-Infinity, 17], [0, 17]], [[-9, NaN], [-9, 0]],
    ]) {
        const box = findBox(run(root, { dragOffset: () => given }), 'drag')
        assert.deepEqual(box.drag.offset, wanted)
        assert.deepEqual(R(box), [5 + wanted[0], 6 + wanted[1], 40, 20])
    }
})

test('拖动布局：外层裁剪保持固定，拖动面板自身的裁剪跟随位移并与外层相交', () => {
    const drag = top(new Draggable(), 'drag', 70, 50, 5, 6).setClip().add(top(new Panel(), 'child', 90, 70, -10, -10))
    const root = top(new Panel(), 'root', 100, 60, 20, 10).setClip().add(drag)
    const boxes = run(root, { dragOffset: () => [30, 20] })
    assert.deepEqual(R(findBox(boxes, 'root')), [20, 10, 100, 60])
    assert.deepEqual(R(findBox(boxes, 'drag')), [55, 36, 70, 50])
    assert.deepEqual(findBox(boxes, 'drag').clip, { x: 20, y: 10, w: 100, h: 60 })
    assert.deepEqual(R(findBox(boxes, 'child')), [45, 26, 90, 70])
    assert.deepEqual(findBox(boxes, 'child').clip, { x: 55, y: 36, w: 65, h: 34 })
})

test('拖动布局：嵌套面板分别读取自己的路径，内层累计位移在父位移之上叠加', () => {
    const inner = top(new Draggable(), 'inner', 20, 10, 2, 3).add(top(new Panel(), 'child', 5, 4, 1, 2))
    const outer = top(new Draggable(), 'outer', 60, 30, 5, 6).add(inner)
    const root = top(new Panel(), 'root', 200, 100).add(outer)
    const offsets = { 'root/outer': [11, 13], 'root/outer/inner': [-4, 7] }
    const paths = []
    const boxes = run(root, { dragOffset: path => { paths.push(path); return offsets[path] } })
    assert.deepEqual(paths, ['root/outer', 'root/outer/inner'])
    assert.deepEqual(R(findBox(boxes, 'outer')), [16, 19, 60, 30])
    assert.deepEqual(R(findBox(boxes, 'inner')), [14, 29, 20, 10])
    assert.deepEqual(R(findBox(boxes, 'child')), [15, 31, 5, 4])
})

test('拖动布局：纵向 stack 的拖动子树偏移，但后续兄弟仍按未拖动尺寸排列', () => {
    const stack = top(new Stack(), 'stack', 100, 100).add(
        top(new Panel(), 'before', 10, 10),
        top(new Draggable(), 'drag', 30, 20, 2, 3).add(top(new Panel(), 'child', 5, 4, 1, 2)),
        top(new Panel(), 'after', 10, 15))
    const boxes = run(stack, { dragOffset: () => [12, -8] })
    assert.deepEqual(R(findBox(boxes, 'drag')), [14, 5, 30, 20])
    assert.deepEqual(R(findBox(boxes, 'child')), [15, 7, 5, 4])
    assert.deepEqual(findBox(boxes, 'drag').drag.offset, [12, -8])
    assert.deepEqual(R(findBox(boxes, 'after')), [0, 30, 10, 15])
})

test('拖动布局：横向 stack 同样应用拖动位移，不改变排列游标', () => {
    const stack = top(new Stack('horizontal'), 'stack', 100, 100).add(
        top(new Panel(), 'before', 10, 10),
        top(new Draggable(), 'drag', 20, 30, 3, 2),
        top(new Panel(), 'after', 15, 10))
    const boxes = run(stack, { dragOffset: () => [-8, 12] })
    assert.deepEqual(R(findBox(boxes, 'drag')), [5, 14, 20, 30])
    assert.deepEqual(R(findBox(boxes, 'after')), [30, 0, 15, 10])
})

test('拖动布局：grid 中 contained 相对所在格子的尺寸计算上限，子树使用最终位置', () => {
    const drag = top(new Draggable(), 'drag', 20, 20).setGridPos(1, 0).setDragContained(true)
        .add(top(new Panel(), 'child', 5, 4, 1, 2))
    const grid = top(new Grid(2, 1), 'grid', 100, 60).add(drag)
    const boxes = run(grid, { dragOffset: () => [999, 999] })
    assert.deepEqual(findBox(boxes, 'drag').drag.max, [30, 40])
    assert.deepEqual(findBox(boxes, 'drag').drag.offset, [30, 40])
    assert.deepEqual(R(findBox(boxes, 'drag')), [80, 40, 20, 20])
    assert.deepEqual(R(findBox(boxes, 'child')), [81, 42, 5, 4])
})

test('contained 直接读取 prop 时提示同尺寸包装；动态显示移到较大外层 Panel 后不再提示', () => {
    const make = (outerVisibility = false, direction = 'both') => defineUI({
        id: 'cui_ui:drag_prop',
        props: { shown: { type: Boolean, default: true } },
        page: ({ shown }) => {
            const drag = top(new Draggable(), 'drag', 40, 20).setDragContained(true).setDragDirection(direction)
            const root = top(new Panel(), 'root', 200, 100)
            if (outerVisibility) root.setVisible(shown)
            else drag.setVisible(shown)
            return root.add(drag)
        },
    })
    const warnings = ui => compileNamespace('t', { root: ui.build().root }).issues.filter(issue => issue.rule === 'drag-contained-prop')
    const [warning, ...rest] = warnings(make())
    assert.equal(rest.length, 0)
    assert.equal(warning.level, 'warning')
    assert.equal(warning.path, 'root/drag/value')
    assert.match(warning.message, /可拖范围为 0/)
    assert.match(warning.message, /外层 Panel/)
    assert.deepEqual(warnings(make(true)), [], '动态 visible 放在较大外层，Draggable 的直接父尺寸保留')
    assert.deepEqual(warnings(make(false, 'none')), [], '明确关闭拖动时不提示范围')
})
