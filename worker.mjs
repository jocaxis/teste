import {evaluate} from './public/predict-core.mjs';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const valid=id=>typeof id==='string'&&/^[0-9a-f-]{36}$/i.test(id);
export default {async fetch(req,env){
 const url=new URL(req.url),path=url.pathname;
 try{
 if(path==='/presence'){
 const id=req.headers.get('X-Session');if(req.method!=='POST'||!valid(id))return json({},400);
 const now=Date.now();
 const batch=await env.DB.batch([
 env.DB.prepare('DELETE FROM presence WHERE seen < ?').bind(now-180000),
 env.DB.prepare('INSERT INTO presence VALUES (?,?) ON CONFLICT(id) DO UPDATE SET seen=excluded.seen').bind(id,now),
 env.DB.prepare('SELECT COUNT(*) AS online FROM presence')]);
 return json(batch[2].results[0]);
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