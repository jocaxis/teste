import {serveAds} from './anuncios.mjs';
import {publishLive,serveLive} from './live-2026.mjs';
import {evaluate} from './public/predict-core.mjs';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const valid=id=>typeof id==='string'&&/^[0-9a-f-]{36}$/i.test(id);
const countCache=new WeakMap();
async function countOnline(db,now){
 let state=countCache.get(db);
 if(!state){state={until:0,cleanup:0,result:null,pending:null};countCache.set(db,state)}
 if(state.result&&now<state.until)return state.result;
 if(!state.pending)state.pending=(async()=>{
  const count=db.prepare('SELECT COUNT(*) AS online FROM presence WHERE seen >= ?').bind(now-180000);
  if(now>=state.cleanup){
   const [,result]=await db.batch([db.prepare('DELETE FROM presence WHERE seen < ?').bind(now-180000),count]);
   state.cleanup=now+60000;state.result=result.results[0];
  }else state.result=await count.first();
  state.until=Date.now()+15000;
  return state.result;
 })().finally(()=>{state.pending=null});
 return state.pending;
}
export default {
 async scheduled(controller,env){await publishLive(env,controller.scheduledTime)},
 async fetch(req,env,ctx){
 const url=new URL(req.url),path=url.pathname;
 if(path==='/snapshot.json'||path==='/snapshot-2026.json')return serveLive(req,env,ctx);
 if(path==='/api/anuncios'||path.startsWith('/api/anuncios/')||path==='/api/admin/anuncios')return serveAds(req,env);
 try{
 if(path==='/presence'){
 const id=req.headers.get('X-Session');if(req.method!=='POST'||!valid(id))return json({},400);
 const now=Date.now();
 await env.DB.prepare('INSERT INTO presence VALUES (?,?) ON CONFLICT(id) DO UPDATE SET seen=excluded.seen').bind(id,now).run();
 return json(await countOnline(env.DB,now));
 }
 if(path!=='/api/palpites')return env.ASSETS.fetch(req);
 if(req.method==='POST'){
 const token=req.headers.get('X-Player');if(!valid(token)||req.headers.get('Content-Type')!=='application/json')return json({},400);
 if(Number(req.headers.get('Content-Length'))>4096)return json({},413);
 const body=await req.text();if(body.length>4096)return json({},413);
 let p;try{p=JSON.parse(body)}catch{return json({},400)}
 const name=typeof p?.name==='string'?p.name.trim():'';
 if(!name||name.length>30||!p.picks||typeof p.picks!=='object'||Array.isArray(p.picks)||Object.keys(p.picks).length!==10)return json({},400);
 const snapshot=await env.ASSETS.fetch(new Request(new URL('/snapshot.json',url)));if(!snapshot.ok)return json({},503);
 const s=await snapshot.json();if(s.season!==2024)return json({},409);
 const result=evaluate(s,p.picks);if(!result.complete)return json({},400);
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
 const id=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
 await env.DB.prepare('INSERT OR REPLACE INTO picks VALUES (?,?,?,?,?,?)').bind(id,name,JSON.stringify(p.picks),result.points,result.exact,result.drops).run();
 }else if(req.method!=='GET')return json({},405);
 const page=await env.DB.prepare('SELECT name, points, exact, drops FROM picks ORDER BY points DESC, exact DESC, name ASC LIMIT 100').all();
 return json({ranking:page.results});
 }catch{return json({error:'Verifique a configuração do banco D1 do piloto.'},503)}
}};