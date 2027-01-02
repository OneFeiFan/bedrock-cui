import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Align, Anchor, Color, Column, Grid, Image, ItemRenderer, Insets, Justify, Label, Length, Panel, Row, Size } from 'bedrock-cui'
import { compileNamespace } from '../dist/mc/compile.js'
import { Html, Link, cssLength, formatCodesToHtml, renderHtml } from '../dist/dom/index.js'

test('cssLength：像素、百分比、加减（calc）、子控件之和（fit-content）、default 与 fill 不写', () => {
    assert.equal(cssLength(200), '200px')
    assert.equal(cssLength('100%'), '100%')
    assert.equal(cssLength('100% - 6px'), 'calc(100% - 6px)')
    assert.equal(cssLength('50% + 4px'), 'calc(50% + 4px)')
    assert.equal(cssLength('100%c'), 'fit-content')
    assert.equal(cssLength('default'), undefined)
    assert.equal(cssLength('fill'), undefined)
})

test('§ 格式码 → HTML：颜色、粗体、§r 复原；转义 HTML', () => {
    assert.equal(formatCodesToHtml('a§cb§lc§rd<'), 'a<span style="color:#FF5555">b</span><span style="color:#FF5555;font-weight:bold">c</span>d&lt;')
})

test('renderHtml：Row → flex（间距、分布、对齐、伸展）；Label 颜色与字号；Link、Html', () => {
    const row = new Row().setGap(4).setJustify(Justify.SPACE_BETWEEN).setAlign(Align.CENTER).setClassName('bar')
    row.add(new Label('§l标题').setColor(Color.WHITE).setFontScale(2), new Panel().setGrow(), new Link('guide/a.html', '快速上手'), new Html('<p>正文</p>'))
    const html = renderHtml(row)
    assert.match(html, /^<div class="bar" style="display:flex;flex-direction:row;gap:4px;justify-content:space-between;align-items:center">/)
    assert.match(html, /<span style="color:rgb\(255,255,255\);font-size:2em"><span style="font-weight:bold">标题<\/span><\/span>/)
    assert.match(html, /<div style="flex:1 1 0"><\/div>/)
    assert.match(html, /<a href="guide\/a\.html"><span>快速上手<\/span><\/a>/)
    assert.match(html, /<div><p>正文<\/p><\/div>/)
})

test('renderHtml：Panel 的子控件按锚点与偏移绝对定位；尺寸、内边距、图片', () => {
    const panel = new Panel().setSize(Length.pct(100).minus(6), 100).setPadding(Insets.of(1, 2, 3, 4))
    panel.add(new Label('x').setAnchor(Anchor.BOTTOM_RIGHT).setOffset(-4, -2), new Image('textures/ui/a').setSize(Size.full()).setKeepRatio(false))
    const html = renderHtml(panel, { assetUrl: (t) => `/assets/${t}.png` })
    assert.match(html, /width:calc\(100% - 6px\);height:100px;padding:2px 3px 4px 1px;box-sizing:border-box;position:relative/)
    assert.match(html, /position:absolute;left:calc\(100% \+ -4px\);top:calc\(100% \+ -2px\);transform:translate\(-100%, -100%\)/)
    assert.match(html, /<img src="\/assets\/textures\/ui\/a\.png" alt="" style="width:100%;height:100%;position:absolute;left:calc\(50% \+ 0px\);top:calc\(50% \+ 0px\);transform:translate\(-50%, -50%\);object-fit:fill">/)
})

test('网页专用的元素编译成 JSON UI 时报 web-only；className 不进 JSON UI', () => {
    const root = new Column().setClassName('nav').add(new Link('a.html', 'A'), new Label('b').setClassName('x'))
    const r = compileNamespace('t', { root })
    assert.deepEqual(r.issues.filter((i) => i.rule === 'web-only').length, 1)
    assert.doesNotMatch(JSON.stringify(r.json ?? r), /className|"nav"/)
})

test('HTML 排版复用网格的手动位置和跨度，横排输出换行与单项对齐', () => {
    const row = new Row().setWidth(80).setWrap().setGap(3).setLineGap(5).setJustify(Justify.SPACE_AROUND)
        .add(new Label('工作台').setAlignSelf(Align.END), new ItemRenderer('minecraft:crafting_table'))
    const grid = new Grid(3).setGap(4, 2).add(row.setGridSpan(2), new Panel().setGridPos(0, 0), new Label('第二行'))
    const html = renderHtml(grid)
    assert.match(html, /display:grid;grid-template-columns:repeat\(3, minmax\(0, 1fr\)\);grid-template-rows:repeat\(2, minmax\(0, 1fr\)\);gap:2px 4px/)
    assert.match(html, /grid-area:1 \/ 2 \/ span 1 \/ span 2/)
    assert.match(html, /grid-area:2 \/ 1 \/ span 1 \/ span 1/)
    assert.match(html, /flex-wrap:wrap;row-gap:5px/)
    assert.match(html, /justify-content:space-around/)
    assert.match(html, /align-self:flex-end/)
    assert.match(html, /<svg /)
    assert.match(renderHtml(row.setJustify(Justify.SPACE_EVENLY)), /justify-content:space-evenly/)
    assert.match(renderHtml(new Grid(2, 2).add(new Panel().setGridPos(1, 1))), /grid-area:2 \/ 2 \/ span 1 \/ span 1/)
})
