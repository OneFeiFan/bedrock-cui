import assert from 'node:assert/strict'
import { signal } from 'bedrock-cui'
import { drawOrder } from 'bedrock-cui/internal'
import { mountPreview, runScreenInBrowser } from 'bedrock-cui/web'
import screen from '../ui/achievements.screen.mjs'
const tick=()=>new Promise(resolve=>setTimeout(resolve,0))
// Exercise the real preview's client toggles and pointer routing. The small DOM
// supplies event delivery only; it does not duplicate hit testing or tab logic.
class Target {
  listeners=new Map()
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn)}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn)}
  dispatchEvent(e){e.target=this;for(const fn of this.listeners.get(e.type)??[])fn.call(this,e)}
}
class Element extends Target {
  style={};dataset={};children=[];captures=new Set();nodeType=1
  appendChild(child){child.parentElement=this;this.children.push(child);return child}
  replaceChildren(...children){this.children=children;children.forEach(c=>c.parentElement=this)}
  contains(node){return node===this||this.children.some(c=>c.contains(node))}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(c=>c!==this)}
  getBoundingClientRect(){return {left:0,top:0,width:parseFloat(this.style.width),height:parseFloat(this.style.height)}}
  setPointerCapture(id){this.captures.add(id)}
  hasPointerCapture(id){return this.captures.has(id)}
  releasePointerCapture(id){this.captures.delete(id)}
}
const inside=(r,x,y)=>x>=r.x&&y>=r.y&&x<r.x+r.w&&y<r.y+r.h
export async function harness(target=screen,viewport=[320,270]) {
  const built=target.build(), form={title:signal(''),formButtons:signal([]),formButtonIcons:signal([])},logs=[]
  const globals={window:new Target(),document:{createElement:()=>new Element()},Node:Element,PointerEvent:class{},requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{}}
  const original=new Map(Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]))
  Object.assign(globalThis,globals)
  const host=new Element(), responses=[]
  let runner,shows=0
  const preview=mountPreview(host,{root:built.root,viewport,scale:1,...form,onFormButton:i=>{responses.push(i);runner.click(i)}})
  runner=runScreenInBrowser(target,{manifest:built.manifest,...form,log:m=>logs.push(m),onShow(){shows++;preview.resetToggles();preview.resetDrags()}})
  await tick()
  const read=(name)=>{
    const data=built.manifest.data.find(d=>d.name===name)
    if(!data)return undefined
    if(data.kind==='flag')return data.slots.some(s=>(form.formButtons.value[s.index]??'').includes(s.tag))
    const values=data.slots.map(s=>(form.formButtons.value[s.index]??'').slice(s.tag.length))
    return data.kind==='list'?values:values[0]
  }
  const boxes=()=>drawOrder(preview.boxes())
  const send=(type,x,y,pointerType='mouse')=>host.children[0].dispatchEvent({type,clientX:x,clientY:y,button:0,pointerId:1,pointerType,isTrusted:false,preventDefault(){}})
  const clickAt=async(x,y,pointerType)=>{send('pointermove',x,y,pointerType);send('pointerdown',x,y,pointerType);send('pointerup',x,y,pointerType);await tick();await tick()}
  const box=name=>boxes().find(b=>b.node.name===name)
  const click=async(name,pointerType)=>{const b=box(name);assert.ok(b,`visible control ${name}`);const x=b.rect.x+b.rect.w/2,y=b.rect.y+b.rect.h/2;assert.ok(!b.clip||inside(b.clip,x,y),`control ${name} must be inside its clip`);await clickAt(x,y,pointerType)}
  const emptyPoint=()=>{const v=box('map_viewport').rect;for(let y=v.y+7;y<v.y+v.h-7;y+=13)for(let x=v.x+7;x<v.x+v.w-7;x+=13)if(!boxes().some(b=>['button','toggle'].includes(b.node.type)&&inside(b.rect,x,y)&&(!b.clip||inside(b.clip,x,y))))return [x,y];throw Error('No empty map point')}
  const drag=(dx,dy,pointerType='mouse')=>{const [x,y]=emptyPoint();send('pointerdown',x,y,pointerType);send('pointermove',x+dx,y+dy,pointerType);send('pointerup',x+dx,y+dy,pointerType)}
  const dispose=()=>{runner.stop();preview.dispose();for(const [k,d] of original){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k]}}
  return {built,form,logs,runner,read,boxes,box,click,clickAt,send,drag,dispose,responses,get shows(){return shows}}
}
