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
 if(path==='/demo.json')return new Response(null,{status:404});
 if(path==='/snapshot.json'||path==='/snapshot-2026.json')return serveLive(req,env,ctx);
 try{
 if(path==='/api/atualizar-placares'){
  if(req.method!=='POST')return json({error:'Método indisponível.'},405);
  if(!env.API_FOOTBALL_KEY)return json({error:'O segredo API_FOOTBALL_KEY não está configurado neste Worker.'},503);
  if(!env.DB)return json({error:'O banco D1 não está vinculado como DB.'},503);
  try{
   const next=await publishLive(env,Date.now(),undefined,fetch,true);
   if(!next)return json({error:'Coleta já iniciada neste minuto. Aguarde alguns segundos.'},429);
   return json(next);
  }catch(error){
   console.warn('Falha na atualização da rodada 38:',error.message);
   if(/no such table.*live_snapshots/i.test(error.message))return json({error:'Execute cloudflare-live.sql no banco D1 deste Worker.'},503);
   return json({error:'A coleta falhou. Os últimos dados foram preservados. Confira o log do Worker.'},502);
  }
 }
 if(path==='/presence'){
 const id=req.headers.get('X-Session');if(req.method!=='POST'||!valid(id))return json({},400);
 const now=Date.now();
 await env.DB.prepare('INSERT INTO presence VALUES (?,?) ON CONFLICT(id) DO UPDATE SET seen=excluded.seen').bind(id,now).run();
 return json(await countOnline(env.DB,now));
 }
 if(path!=='/api/palpites')return env.ASSETS.fetch(req);
 const season=url.searchParams.get('season');
 if(season!==null&&season!=='2026')return json({error:'Somente a temporada 2026 está disponível.'},404);
 let data;
 async function seasonData(){
  if(data)return data;
  const urlPath='/snapshot-2026.json';
  const response=await serveLive(new Request(new URL(urlPath,url)),env);
  if(!response.ok)throw Error('Dados da temporada indisponíveis.');
  data=await response.json();
  if(data.season!==2026||data.matches.length!==380||data.standings.length!==20)throw Error('Temporada incompleta.');
  return data;
 }
 if(req.method==='POST'){
 const token=req.headers.get('X-Player');if(!valid(token)||req.headers.get('Content-Type')!=='application/json')return json({},400);
 if(Number(req.headers.get('Content-Length'))>4096)return json({},413);
 const body=await req.text();if(body.length>4096)return json({},413);
 let p;try{p=JSON.parse(body)}catch{return json({},400)}
 const name=typeof p?.name==='string'?p.name.trim():'';
 if(!name||name.length>30||!p.picks||typeof p.picks!=='object'||Array.isArray(p.picks)||Object.keys(p.picks).length!==10)return json({},400);
 const s=await seasonData();
 const result=evaluate(s,p.picks,{project:false});if(!result.complete)return json({},400);
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
 const id=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
 await env.DB.prepare('INSERT OR REPLACE INTO picks VALUES (?,?,?,?,?,?)').bind('2026:'+id,name,JSON.stringify(p.picks),result.points,result.exact,result.drops).run();
 }else if(req.method!=='GET')return json({},405);
 const condition="id >= '2026:' AND id < '2026;'";
 const page=await env.DB.prepare('SELECT name, picks FROM picks WHERE '+condition).all();
 if(!page.results.length)return json({ranking:[]});
 const s=await seasonData();
 const ranking=page.results.map(row=>{
  const {points,exact,drops}=evaluate(s,JSON.parse(row.picks),{project:false});
  return {name:row.name,points,exact,drops};
 }).sort((a,b)=>b.points-a.points||b.exact-a.exact||a.name.localeCompare(b.name,'pt-BR')).slice(0,100);
 return json({ranking});
 }catch{return json({error:'Verifique a configuração do banco D1 do piloto.'},503)}
}};