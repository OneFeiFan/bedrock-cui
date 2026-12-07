// Static layout-engine render, not a browser screenshot or an in-game capture.
// Uses the real screen runtime, layout boxes, textures and framework pixel fonts.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { Texture } from 'bedrock-cui'
import { decodePng, encodePng } from 'bedrock-cui/node'
import { drawText } from 'bedrock-cui/web'
import { harness } from '../tests/ui-harness.mjs'
import { assertAssetsPrepared } from './check-assets.mjs'
assertAssetsPrepared({ fonts: true })
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const scale=3, width=400*scale, height=300*scale
const unifont=new Map(gunzipSync(fs.readFileSync(path.join(root,'preview/font/unifont.hex.gz'))).toString('utf8').split('\n').filter(l=>l.includes(':')).map(l=>{const [c,b]=l.trim().split(':');return [parseInt(c,16),b]}))
const ascii=decodePng(fs.readFileSync(path.join(root,'preview/font/ascii.png')))
const fonts={unifont,ascii}, cache=new Map()
function blend(data,w,x,y,r,g,b,a) {
  if(a<=0)return
  const i=(y*w+x)*4, f=a/255, old=data[i+3]/255, out=f+old*(1-f)
  data[i]=(r*f+data[i]*old*(1-f))/out
  data[i+1]=(g*f+data[i+1]*old*(1-f))/out
  data[i+2]=(b*f+data[i+2]*old*(1-f))/out
  data[i+3]=out*255
}
class SoftwareCanvas {
  width=0; height=0; data
  getContext() {
    this.data=new Uint8Array(this.width*this.height*4)
    const canvas=this
    return {fillStyle:'rgb(255,255,255)',fillRect(x,y,w,h){
      const c=this.fillStyle.match(/[\d.]+/g).map(Number)
      for(let Y=Math.max(0,y);Y<Math.min(canvas.height,y+h);Y++)for(let X=Math.max(0,x);X<Math.min(canvas.width,x+w);X++)blend(canvas.data,canvas.width,X,Y,...c,255)
    }}
  }
}
function texture(key) {
  if(key===Texture.SOLID.path)return {width:1,height:1,data:new Uint8Array([255,255,255,255])}
  if(!cache.has(key))cache.set(key,decodePng(fs.readFileSync(path.join(root,'res',key+'.png'))))
  return cache.get(key)
}
function snapshot(boxes,file) {
  const output=new Uint8Array(width*height*4)
  for(let i=0;i<output.length;i+=4)output.set([26,30,22,255],i)
  function image(src,rect,clip,color=[1,1,1]) {
    const x0=Math.max(0,Math.round(rect.x*scale),clip?Math.ceil(clip.x*scale):0)
    const y0=Math.max(0,Math.round(rect.y*scale),clip?Math.ceil(clip.y*scale):0)
    const x1=Math.min(width,Math.round((rect.x+rect.w)*scale),clip?Math.floor((clip.x+clip.w)*scale):width)
    const y1=Math.min(height,Math.round((rect.y+rect.h)*scale),clip?Math.floor((clip.y+clip.h)*scale):height)
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
      const u=Math.min(src.width-1,Math.max(0,Math.floor(((x+0.5)/scale-rect.x)/rect.w*src.width)))
      const v=Math.min(src.height-1,Math.max(0,Math.floor(((y+0.5)/scale-rect.y)/rect.h*src.height)))
      const i=(v*src.width+u)*4
      blend(output,width,x,y,src.data[i]*color[0],src.data[i+1]*color[1],src.data[i+2]*color[2],src.data[i+3])
    }
  }
  for(const box of boxes) {
    const p=box.node.props
    if(box.node.type==='image'&&box.texture)image(texture(box.texture),box.draw??box.rect,box.clip,p.color)
    if(box.node.type==='label') {
      const canvas=new SoftwareCanvas(), lines=box.lines??[]
      const result=drawText(canvas,fonts,{lines,color:p.color??[1,1,1],shadow:!!p.shadow,unifont:/[^\x20-\x7e\n]/.test(lines.join('\n').replace(/§./g,'')),align:p.align??'left',width:box.rect.w,scale,fontScale:p.fontScale??1,lineSpacing:p.lineSpacing})
      if(!result)throw Error('Pixel font missing')
      image(canvas,{x:box.rect.x,y:box.rect.y-result.padTop,w:canvas.width/scale,h:canvas.height/scale},box.clip)
    }
  }
  fs.writeFileSync(path.join(root,'dev',file),encodePng(width,height,output))
}
fs.mkdirSync(path.join(root,'dev'),{recursive:true})
const h=await harness(undefined,[400,300])
snapshot(h.boxes(),'preview-map.engine.png')
await h.click('select','buildWorkBench')
snapshot(h.boxes(),'preview-details.engine.png')
h.runner.stop()
console.log('Rendered two static engine previews, 1200×900; no browser or game capture claimed.')
