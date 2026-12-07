import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer, build } from 'vite'
import { assertAssetsPrepared } from './scripts/check-assets.mjs'
const root = path.dirname(fileURLToPath(import.meta.url))
assertAssetsPrepared({ fonts: true })
const textures = {}
function walk(dir) {
  for(const file of fs.readdirSync(dir,{withFileTypes:true})) {
    const full = path.join(dir,file.name)
    if(file.isDirectory()) walk(full)
    else if(file.name.endsWith('.png')) {
      const data=fs.readFileSync(full), key=path.relative(path.join(root,'res'),full).replaceAll('\\','/').slice(0,-4)
      textures[key]={url:'/res/'+key+'.png',size:[data.readUInt32BE(16),data.readUInt32BE(20)]}
    }
  }
}
walk(path.join(root,'res'))
const options={root,configFile:false,base:'./',server:{host:'127.0.0.1',port:5173,strictPort:true},plugins:[{
  name:'achievement-textures',
  resolveId(id){if(id==='virtual:achievement-textures')return '\0achievement-textures'},
  load(id){if(id==='\0achievement-textures')return 'export default '+JSON.stringify(textures)},
}],build:{outDir:'dev-web',emptyOutDir:true}}
if(process.argv.includes('--build')) {
  // Keep texture URLs relative so a preview can be hosted under any directory.
  Object.values(textures).forEach(t=>{t.url='res/'+t.url.slice(5)})
  await build(options)
  fs.cpSync(path.join(root,'res'),path.join(root,'dev-web/res'),{recursive:true})
  fs.cpSync(path.join(root,'licenses'),path.join(root,'dev-web/licenses'),{recursive:true})
  fs.copyFileSync(path.join(root,'THIRD_PARTY_NOTICES.md'),path.join(root,'dev-web/THIRD_PARTY_NOTICES.md'))
  fs.copyFileSync(path.join(root,'preview/serve.mjs'),path.join(root,'dev-web/serve.mjs'))
} else {const server=await createServer(options);await server.listen();server.printUrls()}
