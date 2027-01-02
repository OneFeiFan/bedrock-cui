import test from 'node:test'
import { harness } from './ui-harness.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineUI, Element, Screen } from 'bedrock-cui'
import { finalize } from 'bedrock-cui/internal'
import { CuiApp } from 'bedrock-cui/node'
import screen from '../ui/achievements.screen.mjs'
import { ACHIEVEMENTS } from '../data/achievements.mjs'
import config from '../cui.config.mjs'
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const labels=h=>h.boxes().filter(b=>b.node.type==='label').flatMap(b=>b.lines??[]).join('\n')
const detail=h=>h.boxes().find(b=>b.node.name.startsWith('details_'))
const gameScreen=earned=>defineUI({...screen.options,props:{...screen.options.props,demo:{type:Boolean,default:false},earned:{type:String,default:earned}}})
const dismiss=async(h,type)=>{const v=h.box('map_viewport').rect;await h.clickAt(v.x+3,v.y+v.h-3,type)}

test('standalone project loads its pages through the public entry point',()=>{
  assert.ok(config.screens.length > 0)
  for(const page of config.screens){
    assert.ok(page instanceof Screen, page.id)
    assert.ok(page.build().root instanceof Element, page.id)
  }
})

test('all 34 official nodes, icons and client detail routes compile without diagnostics',()=>{
  const compiled=CuiApp.fromConfig(config,root).compile()
  assert.deepEqual(compiled.issues,[])
  assert.deepEqual(compiled.screens[screen.id].buttons.map(b=>b.method),['__close'])
  const built=screen.build(),nodes=[]
  function walk(list){for(const n of list){nodes.push(n);walk(n.children);for(const slot of Object.values(n.slots??{}))walk(slot)}}
  walk(finalize(built.root))
  const graph=JSON.parse(fs.readFileSync(path.join(root,'data/legacy-graph.1.11.2.json')))
  for(const a of ACHIEVEMENTS){
    const official=graph.find(g=>g.id===a.id)
    for(const key of ['x','y','parent','special'])assert.equal(a[key],official[key])
    assert.ok(fs.existsSync(path.join(root,'res',a.icon+'.png')))
    assert.ok(nodes.some(n=>n.type==='toggle'&&n.path.includes('/node_'+a.id+'/')))
    assert.ok(nodes.some(n=>n.name==='details_'+a.id))
    assert.ok(nodes.some(n=>n.name==='detail_backdrop_'+a.id))
  }
})

test('browser opens accurate details locally and keeps the enlarged graph clipped',async()=>{
  const h=await harness()
  try {
    assert.equal(h.read('countText'),'8 / 34')
    const map=h.box('map_viewport')
    assert.deepEqual([map.rect.w,map.rect.h],[296,230])
    assert.deepEqual(h.boxes().find(b=>b.texture?.endsWith('/icons/openInventory')).clip,map.rect)
    assert.equal(detail(h),undefined)
    await h.click('node_buildHoe')
    assert.ok(labels(h).includes('耕种'))
    assert.ok(labels(h).includes('合成一把锄。'))
    assert.equal(detail(h).node.name,'details_buildHoe')
    await dismiss(h)
    assert.equal(detail(h),undefined)
    assert.equal(h.shows,1,'detail links must never reopen the server form')
    assert.deepEqual(h.responses,[],'detail links must never submit a form response')
  }finally{h.dispose()}
})

test('native two-axis drag survives opening and dismissing details with mouse and touch',async()=>{
  for(const type of ['mouse','touch']){
    const h=await harness(screen,[640,360])
    try {
      const before=h.boxes(),canvas=h.box('map_drag'),viewport=h.box('map_viewport').rect
      assert.equal(canvas.node.type,'draggable')
      assert.equal(canvas.drag.direction,'both')
      assert.equal(canvas.drag.max,undefined)
      h.drag(37,-19,type)
      assert.deepEqual(h.box('map_drag').drag.offset,[37,-19])
      assert.deepEqual(h.box('map_viewport').rect,viewport)
      const nodes=before.filter(b=>b.node.type==='toggle'&&b.node.path.startsWith(canvas.node.path+'/'))
      assert.ok(nodes.length>0)
      for(const a of nodes){const b=h.boxes().find(b=>b.node.path===a.node.path);assert.equal(b.rect.x-a.rect.x,37);assert.equal(b.rect.y-a.rect.y,-19);assert.deepEqual(b.clip,viewport)}
      const position=h.box('node_mineWood').rect
      await h.click('node_mineWood',type)
      assert.equal(detail(h).node.name,'details_mineWood')
      assert.deepEqual(h.box('map_drag').drag.offset,[37,-19])
      await dismiss(h,type)
      assert.equal(detail(h),undefined)
      assert.deepEqual(h.box('node_mineWood').rect,position)
      assert.deepEqual(h.box('map_drag').drag.offset,[37,-19])
      assert.equal(h.shows,1)
      assert.deepEqual(h.responses,[])
    }finally{h.dispose()}
  }
})

test('demo has only the top-right close action and details cannot modify progress',async()=>{
  const h=await harness()
  try{
    assert.equal(h.read('headerTitle'),'成就 · 演示')
    const before=h.read('statuses')
    await h.click('node_buildHoe');await dismiss(h)
    assert.equal(h.read('countText'),'8 / 34')
    assert.deepEqual(h.read('statuses'),before)
    assert.deepEqual(h.built.manifest.buttons.map(b=>b.method),['__close'])
    assert.equal(h.boxes().filter(b=>b.node.type==='button').length,1)
  }finally{h.dispose()}
})

test('narrow 320x240 game view contains window, detail card and close symbol',async()=>{
  const h=await harness(gameScreen('|openInventory|'),[320,240])
  try{
    await h.click('node_mineWood')
    for(const name of ['legacy_achievements','details_mineWood','close']){
      const b=h.box(name)
      assert.ok(b.rect.x>=0&&b.rect.x+b.rect.w<=320,name)
      assert.ok(b.rect.y>=0&&b.rect.y+b.rect.h<=240,name)
    }
  }finally{h.dispose()}
})

test('game details use supplied progress and original conditions without server selection state',async()=>{
  const h=await harness(gameScreen('|openInventory|'),[320,240])
  try{
    assert.equal(h.read('countText'),'1 / 34');assert.equal(h.read('headerTitle'),'成就')
    const before=h.read('statuses')
    await h.click('node_mineWood')
    assert.ok(labels(h).includes('木头'));assert.ok(labels(h).includes('可解锁'))
    await dismiss(h);await h.click('node_openInventory')
    assert.ok(labels(h).includes('已获得'))
    await dismiss(h);await h.click('node_buildWorkBench')
    assert.ok(labels(h).includes('尚未解锁'));assert.ok(labels(h).includes('用四块木板合成工作台。'))
    assert.deepEqual(h.read('statuses'),before)
    assert.equal(h.read('selected'),undefined);assert.equal(h.read('detailsOpen'),undefined)
    assert.deepEqual(h.responses,[])
  }finally{h.dispose()}
})

test('detail card intercepts clicks and drag, backdrop dismisses, and map stays put',async()=>{
  const h=await harness(screen,[640,360])
  try{
    h.drag(20,15)
    await h.click('node_openInventory')
    const card=detail(h).rect
    await h.clickAt(card.x+card.w/2,card.y+card.h/2)
    assert.equal(detail(h).node.name,'details_openInventory','card must block underlying nodes')
    h.send('pointerdown',card.x+10,card.y+10);h.send('pointermove',card.x+35,card.y+25);h.send('pointerup',card.x+35,card.y+25)
    assert.deepEqual(h.box('map_drag').drag.offset,[20,15])
    assert.equal(detail(h).node.name,'details_openInventory')
    await dismiss(h)
    assert.equal(detail(h),undefined);assert.equal(h.shows,1);assert.deepEqual(h.responses,[])
  }finally{h.dispose()}
})

test('large view keeps four pixel margins and close works above an open modal',async()=>{
  const h=await harness(screen,[640,360])
  try {
    const window=h.box('legacy_achievements'),map=h.box('map_viewport'),close=h.box('close')
    assert.deepEqual([window.rect.w,window.rect.h],[512,304]);assert.deepEqual([map.rect.w,map.rect.h],[504,280])
    assert.equal(map.rect.x-window.rect.x,4);assert.equal(window.rect.y+window.rect.h-map.rect.y-map.rect.h,4)
    assert.deepEqual([close.rect.w,close.rect.h],[14,14])
    assert.equal(window.rect.x+window.rect.w-close.rect.x-close.rect.w,4);assert.equal(close.rect.y-window.rect.y,3)
    await h.click('node_mineWood');await h.click('close')
    assert.deepEqual(h.responses,[h.built.manifest.buttons[0].index]);assert.ok(h.logs.includes('界面已关闭'));assert.equal(h.shows,1)
  }finally{h.dispose()}
})
