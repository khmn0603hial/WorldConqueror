import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
const root=path.resolve(fileURLToPath(new URL('../dist/',import.meta.url)));
if(!fs.existsSync(path.join(root,'index.html'))){console.error('Build missing. Run npm install and npm run build first.');process.exit(1);}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  let filename;try{filename=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400);res.end();return;}
  const target=path.resolve(root,'.'+(filename==='/'?'/index.html':filename));
  if(!target.startsWith(root+path.sep) && target!==path.join(root,'index.html')){res.writeHead(403);res.end();return;}
  fs.readFile(target,(err,data)=>{if(err){res.writeHead(404);res.end('Not found');return;}res.writeHead(200,{'Content-Type':mime[path.extname(target)]??'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});res.end(data);});
});
server.listen(1930,'127.0.0.1',()=>{
  console.log('IRON & INK: http://127.0.0.1:1930');
  if(process.argv.includes('--open') && process.platform==='win32'){
    const opener=spawn('cmd.exe',['/d','/c','start','','http://127.0.0.1:1930'],{windowsHide:true,stdio:'ignore'});
    opener.on('error',()=>console.log('Open http://127.0.0.1:1930 in your browser.'));
  }
});
server.on('error',err=>{console.error(err.code==='EADDRINUSE'?'Port 1930 is in use. Close the existing server or use its browser page.':err.message);process.exit(1);});
