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
test('browser runtime opens accurate details and keeps the enlarged graph clipped',async()=>{
  const h=await harness()
  try {
    assert.equal(h.read('countText'),'8 / 34')
    const map=h.boxes().find(b=>b.node.name==='map_viewport')
    assert.deepEqual([map.rect.w,map.rect.h],[296,230])
    const icon=h.boxes().find(b=>b.texture?.endsWith('/icons/openInventory'))
    assert.deepEqual(icon.clip,map.rect)
    await h.click('select','buildHoe')
    assert.ok(h.read('detailTitle').includes('耕种'))
    assert.equal(h.read('detailDescription'),'合成一把锄。')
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
    assert.equal(h.read('panX'),undefined,'map movement stays in the native drag container')
  }finally{h.runner.stop()}
})
test('demo mode is labelled and has no manual award or navigation buttons',async()=>{
  const h=await harness()
  try{
    assert.equal(h.read('headerTitle'),'成就 · 演示')
    const before=h.read('statuses')
    await h.click('select','buildHoe');await h.click('dismiss')
    assert.equal(h.read('countText'),'8 / 34')
    assert.deepEqual(h.read('statuses'),before)
    const methods=h.built.manifest.buttons.map(b=>b.method).filter(Boolean)
    assert.deepEqual([...new Set(methods)].sort(),['__close','dismiss','select'])
    const named=h.boxes().filter(b=>b.node.type==='button'&&!b.clip)
    assert.equal(named.length,1,'the only visible window control is close')
  }finally{h.runner.stop()}
})
test('narrow 320x240 game view contains window and buttons',async()=>{
  const game=defineUI({...screen.options,props:{...screen.options.props,demo:{type:Boolean,default:false}}})
  const h=await harness(game,[320,240])
  try{
    for(const b of h.boxes().filter(b=>b.node.type==='button'&&!b.clip)){assert.ok(b.rect.x>=0&&b.rect.x+b.rect.w<=320,b.node.path);assert.ok(b.rect.y>=0&&b.rect.y+b.rect.h<=240,b.node.path)}
  }finally{h.runner.stop()}
})
test('game mode uses supplied progress without exposing manual award actions',async()=>{
  const game=defineUI({...screen.options,props:{
    ...screen.options.props,
    demo:{type:Boolean,default:false},
    earned:{type:String,default:'|openInventory|'},
  }})
  const h=await harness(game,[320,240])
  try{
    assert.equal(h.read('countText'),'1 / 34','sample browser save must not leak into game progress')
    assert.equal(h.read('headerTitle'),'成就')
    assert.ok(!h.built.manifest.buttons.some(b=>b.method?.startsWith('demo')))
    await h.click('select','mineWood')
    const before=h.read('statuses')
    await h.click('dismiss')
    assert.equal(h.read('countText'),'1 / 34')
    assert.deepEqual(h.read('statuses'),before)
    assert.ok(h.read('detailTitle').includes('木头'))
  }finally{h.runner.stop()}
})
test('detail backdrop intercepts map clicks and dismisses details',async()=>{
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
    assert.equal(h.runner.click(backdrop.index),true)
    await tick();await tick()
    assert.equal(h.read('detailsOpen'),false)
  }finally{h.runner.stop()}
})

test('large view expands the map with four pixel margins and a top right close symbol',async()=>{
  const h=await harness(screen,[640,360])
  try {
    const boxes=h.boxes(),window=boxes.find(b=>b.node.name==='legacy_achievements'),map=boxes.find(b=>b.node.name==='map_viewport')
    assert.deepEqual([window.rect.w,window.rect.h],[512,304])
    assert.deepEqual([map.rect.w,map.rect.h],[504,280])
    assert.equal(map.rect.x-window.rect.x,4)
    assert.equal(window.rect.y+window.rect.h-map.rect.y-map.rect.h,4)
    const close=boxes.find(b=>b.node.type==='button'&&!b.clip)
    assert.deepEqual([close.rect.w,close.rect.h],[14,14])
    assert.equal(window.rect.x+window.rect.w-close.rect.x-close.rect.w,4)
    assert.equal(close.rect.y-window.rect.y,3)
  }finally{h.runner.stop()}
})
