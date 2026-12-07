// Dependency-free local server for the compiled web-preview folder.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root=path.dirname(fileURLToPath(import.meta.url))
const port=Number(process.env.PORT??process.argv[2]??5173)
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid port')
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.json':'application/json','.gz':'application/octet-stream','.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8'}
const server=http.createServer((req,res)=>{
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return}
  let file
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname))
    if(file!==root&&!file.startsWith(root+path.sep))throw Error('Outside root')
    if(!fs.statSync(file).isFile())throw Error('Not a file')
  }catch{res.writeHead(404);res.end('Not found');return}
  res.writeHead(200,{'Content-Type':types[path.extname(file)]??'application/octet-stream','Cache-Control':'no-cache'})
  if(req.method==='HEAD')res.end()
  else fs.createReadStream(file).pipe(res)
})
server.on('error',error=>{console.error(error.message+'; use node serve.mjs 5174 if port 5173 is already in use.');process.exitCode=1})
server.listen(port,'127.0.0.1',()=>console.log('Achievement preview: http://127.0.0.1:'+port+' (Ctrl+C to stop)'))
