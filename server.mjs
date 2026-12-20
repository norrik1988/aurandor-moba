import http from 'node:http';
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('./dist/', import.meta.url));
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.json':'application/json'};
const server = http.createServer(async (req,res)=>{
 try {
  const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  const target=path.resolve(root,'.'+(name==='/'?'/index.html':name));
  const relative=path.relative(root,target);
  if(relative.startsWith('..')||path.isAbsolute(relative)){res.writeHead(403).end();return;}
  const st=await fs.stat(target);
  if(!st.isFile()){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':types[path.extname(target)]||'application/octet-stream','Content-Length':st.size});
  createReadStream(target).pipe(res);
 }catch{res.writeHead(404).end('File non trovato');}
});
server.on('error',e=>{console.error('Impossibile avviare: '+e.message);process.exit(1)});
server.listen(4173,'127.0.0.1',()=>console.log('Aurandor pronto: http://127.0.0.1:4173'));
