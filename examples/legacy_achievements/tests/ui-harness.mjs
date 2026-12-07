import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { finalize, layout, drawOrder, signal } from 'bedrock-cui'
import { textureInfoFrom } from 'bedrock-cui/node'
import { runScreenInBrowser } from 'bedrock-cui/web'
import screen from '../ui/achievements.screen.mjs'
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const textures=textureInfoFrom([path.join(root,'res')])
const tick=()=>new Promise(resolve=>setTimeout(resolve,0))
export async function harness(target=screen,viewport=[320,270]) {
  const built=target.build(), form={title:signal(''),formButtons:signal([]),formButtonIcons:signal([])},logs=[]
  const runner=runScreenInBrowser(target,{manifest:built.manifest,...form,log:m=>logs.push(m)})
  await tick()
  const read=(name)=>{
    const data=built.manifest.data.find(d=>d.name===name)
    if(!data)return undefined
    if(data.kind==='flag')return data.slots.some(s=>(form.formButtons.value[s.index]??'').includes(s.tag))
    const values=data.slots.map(s=>(form.formButtons.value[s.index]??'').slice(s.tag.length))
    return data.kind==='list'?values:values[0]
  }
  const boxes=(dragOffset)=>drawOrder(layout(finalize(built.root),{viewport,textures,dragOffset,data:(name,source,scope)=>{
    if(name==='#title_text')return form.title.value
    if(name==='#form_button_text')return form.formButtons.value[scope.collection?.index??-1]??''
    if(name==='#form_button_texture')return form.formButtonIcons.value[scope.collection?.index??-1]??''
    return ''
  }}))
  const click=async(method,...args)=>{const action=built.manifest.buttons.find(b=>b.method===method&&JSON.stringify(b.args)===JSON.stringify(args));assert.ok(action,`action ${method} ${args}`);assert.equal(runner.click(action.index),true);await tick();await tick()}
  return {built,form,logs,runner,read,boxes,click}
}
