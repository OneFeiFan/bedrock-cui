import test from 'node:test'
import { harness } from './ui-harness.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineUI } from 'bedrock-cui'
import { textureInfoFrom, CuiApp } from 'bedrock-cui/node'
import { runScreenInBrowser } from 'bedrock-cui/web'
import screen from '../ui/achievements.screen.mjs'
import { ACHIEVEMENTS } from '../data/achievements.mjs'
import config from '../cui.config.mjs'
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const textures=textureInfoFrom([path.join(root,'res')])
const tick=()=>new Promise(resolve=>setTimeout(resolve,0))
test('all 34 official nodes, icons and dependencies compile without diagnostics',()=>{
  const compiled=CuiApp.fromConfig(config,root).compile()
  assert.deepEqual(compiled.issues,[])
  const selected=compiled.screens[screen.id].buttons.filter(b=>b.method==='select').map(b=>b.args[0])
  assert.deepEqual(selected,ACHIEVEMENTS.map(a=>a.id))
  const graph=JSON.parse(fs.readFileSync(path.join(root,'data/legacy-graph.1.11.2.json')))
  for(const a of ACHIEVEMENTS){const official=graph.find(g=>g.id===a.id);for(const key of ['x','y','parent','special'])assert.equal(a[key],official[key]);assert.ok(fs.existsSync(path.join(root,'res',a.icon+'.png')))}
})
test('browser runtime opens details, pans by exactly 24 pixels and keeps graph clipped',async()=>{
  const h=await harness()
  try {
    assert.equal(h.read('countText'),'8 / 34')
    const before=h.boxes().find(b=>b.node.path.endsWith('/map_x/value')).rect.x
    await h.click('pan',-24,0)
    const after=h.boxes().find(b=>b.node.path.endsWith('/map_x/value')).rect.x
    assert.equal(before-after,24)
    const map=h.boxes().find(b=>b.node.name==='map_viewport')
    assert.deepEqual([map.rect.w,map.rect.h],[224,155])
    const icon=h.boxes().find(b=>b.texture?.endsWith('/icons/openInventory'))
    assert.deepEqual(icon.clip,map.rect)
    await h.click('select','buildHoe')
    assert.ok(h.read('detailTitle').includes('耕种'))
    assert.ok(h.boxes().some(b=>b.node.path.endsWith('/details/value')))
    await h.click('dismiss')
    assert.ok(!h.boxes().some(b=>b.node.path.endsWith('/details/value')))
  }finally{h.runner.stop()}
})

test('achievement canvas uses native two-axis dragging while keeping the viewport fixed',async()=>{
  const h=await harness()
  try {
    const before=h.boxes(), canvas=before.find(b=>b.node.name==='map_drag')
    assert.equal(canvas.node.type,'draggable')
    assert.equal(canvas.drag.direction,'both')
    assert.equal(canvas.drag.max,undefined,'oversized map must not use native contained bounds')
    const after=h.boxes(path=>path===canvas.node.path?[37,-19]:[0,0])
    const viewport=before.find(b=>b.node.name==='map_viewport')
    assert.deepEqual(after.find(b=>b.node.name==='map_viewport').rect,viewport.rect)
    const nodes=before.filter(b=>b.node.type==='button'&&b.node.path.startsWith(canvas.node.path+'/'))
    assert.ok(nodes.length>0,'real achievement hit targets must be present')
    for(const a of nodes) {
      const b=after.find(b=>b.node.path===a.node.path)
      assert.equal(b.rect.x-a.rect.x,37);assert.equal(b.rect.y-a.rect.y,-19)
      assert.deepEqual(b.clip,viewport.rect)
      assert.equal(b.scope.collection.index,a.scope.collection.index,'dragging preserves node click actions')
    }
    assert.equal(h.read('panX'),'8','local dragging does not pretend to update server coordinates')
    assert.equal(h.read('panY'),'72')
  }finally{h.runner.stop()}
})
test('demo awards require parents, update icons/count and reset deterministically',async()=>{
  const h=await harness()
  try{
    await h.click('select','theEnd2');await h.click('demoGrant')
    assert.equal(h.read('countText'),'8 / 34','cannot skip prerequisite')
    await h.click('select','buildHoe');await h.click('demoGrant')
    assert.equal(h.read('countText'),'9 / 34')
    assert.equal(h.read('statuses')[6],'done')
    await h.click('demoGrant');assert.equal(h.read('countText'),'9 / 34','idempotent award')
    await h.click('demoReset');assert.equal(h.read('countText'),'8 / 34')
    assert.equal(h.read('statuses')[6],'available')
  }finally{h.runner.stop()}
})
test('narrow 320x240 game view contains window and buttons',async()=>{
  const game=defineUI({...screen.options,props:{...screen.options.props,demo:{type:Boolean,default:false}}})
  const h=await harness(game,[320,240])
  try{
    for(const b of h.boxes().filter(b=>b.node.type==='button'&&!b.clip)){assert.ok(b.rect.x>=0&&b.rect.x+b.rect.w<=320,b.node.path);assert.ok(b.rect.y>=0&&b.rect.y+b.rect.h<=240,b.node.path)}
  }finally{h.runner.stop()}
})
test('game mode uses supplied progress and hides or rejects all demo award actions',async()=>{
  const game=defineUI({...screen.options,props:{
    ...screen.options.props,
    demo:{type:Boolean,default:false},
    earned:{type:String,default:'|openInventory|'},
  }})
  const h=await harness(game,[320,240])
  try{
    assert.equal(h.read('countText'),'1 / 34','sample browser save must not leak into game progress')
    assert.equal(h.read('demo'),false)
    const demoActions=new Set(h.built.manifest.buttons.filter(b=>b.method==='demoGrant'||b.method==='demoReset').map(b=>b.index))
    assert.ok(!h.boxes().some(b=>b.node.type==='button'&&demoActions.has(b.scope.collection?.index)),'demo controls must be absent from the game hit targets')
    await h.click('select','mineWood')
    const before=h.read('statuses')
    // A stale or forged form selection must not grant an award in game mode.
    await h.click('demoGrant')
    assert.deepEqual(h.read('statuses'),before)
    assert.equal(h.read('countText'),'1 / 34')
    await h.click('demoReset')
    assert.deepEqual(h.read('statuses'),before)
    assert.ok(h.read('detailTitle').includes('木头'))
  }finally{h.runner.stop()}
})
test('detail backdrop intercepts map clicks while card navigation remains interactive',async()=>{
  const h=await harness()
  try{
    const actionAt=(x,y)=>{
      const inside=(r)=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h
      const hit=h.boxes().filter(b=>b.node.type==='button'&&b.enabled!==false&&inside(b.rect)&&(!b.clip||inside(b.clip))).at(-1)
      return hit&&h.built.manifest.buttons.find(b=>b.index===hit.scope.collection?.index)
    }
    const rootAction=h.built.manifest.buttons.find(b=>b.method==='select'&&b.args[0]==='openInventory')
    const rootButton=h.boxes().find(b=>b.node.type==='button'&&b.scope.collection?.index===rootAction.index)
    const x=rootButton.rect.x+rootButton.rect.w/2,y=rootButton.rect.y+rootButton.rect.h/2
    assert.equal(actionAt(x,y).method,'select','the test point must hit a real node before opening details')
    await h.click('select','buildHoe')
    assert.equal(h.read('detailsOpen'),true)
    const backdrop=actionAt(x,y)
    assert.equal(backdrop.method,'dismiss','clicking through the card must not select the underlying node')
    const next=h.built.manifest.buttons.find(b=>b.method==='step'&&b.args[0]===1)
    const nextButton=h.boxes().find(b=>b.node.type==='button'&&b.scope.collection?.index===next.index)
    assert.equal(actionAt(nextButton.rect.x+nextButton.rect.w/2,nextButton.rect.y+nextButton.rect.h/2).index,next.index,'navigation must remain above the backdrop')
    assert.equal(h.runner.click(next.index),true)
    await tick();await tick()
    assert.ok(h.read('detailTitle').includes('面包'))
    assert.equal(h.read('detailsOpen'),true)
    assert.equal(h.runner.click(backdrop.index),true)
    await tick();await tick()
    assert.equal(h.read('detailsOpen'),false)
  }finally{h.runner.stop()}
})
