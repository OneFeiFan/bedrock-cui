import { signal } from 'bedrock-cui'
import { mountPreview, runScreenInBrowser } from 'bedrock-cui/web'
import screen from './ui/achievements.screen.mjs'
import textures from 'virtual:achievement-textures'
import unifont from './preview/font/unifont.hex.gz?url'
import ascii from './preview/font/ascii.png?url'
const app=document.getElementById('app'), status=document.getElementById('status'), closed=document.getElementById('closed')
let preview,runner,manifest,form,generation=0
const logs=[]
function start() {
  const session=++generation
  runner?.stop();preview?.dispose();app.innerHTML='';app.style.display='block';closed.style.display='none'
  const built=screen.build();manifest=built.manifest
  form={title:signal(''),formButtons:signal([]),formButtonIcons:signal([])}
  preview=mountPreview(app,{root:built.root,viewport:[400,300],scale:Number(document.getElementById('scale').value),textures,fonts:{unifont,ascii},...form,onFormButton:i=>runner.click(i)})
  runner=runScreenInBrowser(screen,{manifest,paging:screen.paging(),...form,
    log(message){if(session!==generation)return;logs.push(message);if(message==='界面已关闭'){app.style.display='none';closed.style.display='block';status.textContent='界面已关闭'}},
    onShow(){if(session!==generation)return;preview.resetDrags();preview.restartAnimations();status.textContent='拖动地图空白处浏览 · 点击成就查看详情'},
  })
  window.achievementPreview={preview,runner,manifest,form,logs,screen}
}
document.getElementById('reopen').addEventListener('click',start)
document.getElementById('scale').addEventListener('change',start)
if(innerWidth<700)document.getElementById('scale').value='1'
try{start()}catch(error){status.classList.add('error');status.textContent=String(error);console.error(error)}
