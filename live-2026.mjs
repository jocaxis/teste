import {clubDisplayName} from './public/competition.mjs';

const codes={
 '1H':['live','1º tempo'],HT:['live','Intervalo'],'2H':['live','2º tempo'],
 ET:['live','Prorrogação'],BT:['live','Intervalo da prorrogação'],P:['live','Pênaltis'],
 LIVE:['live','Em jogo'],FT:['finished','Encerrado'],AET:['finished','Encerrado após prorrogação'],
 PEN:['finished','Encerrado nos pênaltis'],AWD:['finished','Resultado administrativo'],WO:['finished','W.O.'],
 NS:['scheduled','A iniciar'],TBD:['scheduled','A confirmar'],PST:['other','Adiado'],
 CANC:['other','Cancelado'],SUSP:['other','Suspenso'],INT:['other','Interrompido'],ABD:['other','Abandonado'],
};
const minute=60_000;
async function api(key,path,query,fetcher){
 const url=new URL(path,'https://v3.football.api-sports.io/');
 url.search=new URLSearchParams(query);
 const response=await fetcher(url,{headers:{'x-apisports-key':key},signal:AbortSignal.timeout(12_000)});
 if(!response.ok)throw Error(path+' HTTP '+response.status);
 const obj=await response.json();
 if(Object.keys(obj.errors??{}).length||!Array.isArray(obj.response)||obj.paging?.total>1)throw Error(path+' retornou dados incompletos.');
 return obj.response;
}
function updateGame(old,item){
 const f=item.fixture;
 const [status,statusLabel]=codes[f.status.short]??['other','Status pendente'];
 const details={...old.details};
 for(const key of ['events','lineups','statistics']){
  if(Array.isArray(item[key]))details[key]=item[key];
 }
 return {...old,kickoff:f.date,status,statusLabel,minute:f.status.elapsed??null,
  homeGoals:item.goals.home??null,awayGoals:item.goals.away??null,details};
}
function collectionWindow(round,now){
 return round.some(g=>{
  const kickoff=Date.parse(g.kickoff);
  return g.status==='live'||(now>=kickoff-30*minute&&now<=kickoff+240*minute);
 });
}
function due(base,now){
 const round=base.matches.filter(g=>String(g.round)==='38');
 const lastKick=Math.max(...round.map(g=>Date.parse(g.kickoff)));
 if(round.every(g=>g.status==='finished')&&base.standings.every(r=>r.played===38)&&now>lastKick+240*minute)return false;
 const interval=collectionWindow(round,now)?minute:15*minute;
 return now-Date.parse(base.generatedAt)>=interval;
}
export async function collectLive(base,key,now,fetcher=fetch,force=false){
 const round=base.matches.filter(game=>String(game.round)==='38');
 if(base.season!==2026||round.length!==10)throw Error('A rodada 38 de 2026 deve conter dez jogos.');
 if(!force&&!due(base,now))return null;
 const active=collectionWindow(round,now);
 const items=await api(key,'fixtures',{ids:round.map(g=>g.id).join('-')},fetcher);
 const found=new Map(items.map(item=>[item.fixture?.id,item]));
 if(round.some(g=>!found.has(g.id)))throw Error('Resposta de placares incompleta.');
 const matchIds=new Set(round.map(g=>g.id));
 const matches=base.matches.map(old=>matchIds.has(old.id)?updateGame(old,found.get(old.id)):old);
 const finishedNow=matches.some((m,i)=>m.status==='finished'&&base.matches[i].status!=='finished');
 let standings=base.standings;
 let standingsUpdatedAt=base.standingsUpdatedAt??base.generatedAt;
 if(force||finishedNow||now-Date.parse(standingsUpdatedAt)>=(active?minute:5*minute)){
  try{
   const [table]=await api(key,'standings',{league:'71',season:'2026'},fetcher);
   const group=table?.league?.standings?.[0];
   const ids=new Set(standings.map(row=>row.team.id));
   if(group?.length!==20||new Set(group.map(r=>r.team?.id)).size!==20||
      group.some(r=>!ids.has(r.team?.id)||![r.rank,r.points,r.all?.played,r.all?.win,r.goalsDiff].every(Number.isInteger)))throw Error('Classificação incompleta.');
   standings=group.map(r=>({rank:r.rank,points:r.points,played:r.all.played,wins:r.all.win,goalDiff:r.goalsDiff,
     team:{id:r.team.id,name:clubDisplayName(r.team.name)}}));
   standingsUpdatedAt=new Date(now).toISOString();
  }catch(error){console.warn('API-Football: última classificação preservada.',error.message)}
 }
 return {...base,matches,standings,standingsUpdatedAt,generatedAt:new Date(now).toISOString()};
}

const initialization=new WeakMap();
function ensureStorage(db){
 let pending=initialization.get(db);
 if(!pending){
  pending=db.batch([
   db.prepare('CREATE TABLE IF NOT EXISTS live_snapshots (season INTEGER PRIMARY KEY, updated_at INTEGER NOT NULL, payload TEXT NOT NULL)'),
   db.prepare('CREATE TABLE IF NOT EXISTS live_refresh_lease (season INTEGER PRIMARY KEY, claimed_at INTEGER NOT NULL)'),
  ]).catch(error=>{initialization.delete(db);throw error});
  initialization.set(db,pending);
 }
 return pending;
}
async function claimRefresh(db,now){
 const claim=await db.prepare('INSERT INTO live_refresh_lease (season, claimed_at) VALUES (2026, ?) ON CONFLICT(season) DO UPDATE SET claimed_at=excluded.claimed_at WHERE live_refresh_lease.claimed_at <= excluded.claimed_at - 60000 RETURNING season').bind(now).first();
 return Boolean(claim);
}
export async function publishLive(env,now,base,fetcher=fetch,force=false){
 if(!env.API_FOOTBALL_KEY)throw Error('Segredo API_FOOTBALL_KEY ausente no Worker.');
 if(!env.DB)throw Error('Binding D1 DB ausente no Worker.');
 await ensureStorage(env.DB);
 if(!base){
  const row=await env.DB.prepare('SELECT payload FROM live_snapshots WHERE season=2026').first();
  if(row)base=JSON.parse(row.payload);
  else{
   const seed=await env.ASSETS.fetch(new Request('https://assets.invalid/snapshot-2026.json'));
   if(!seed.ok)throw Error('Arquivo inicial de 2026 indisponível.');
   base=await seed.json();
  }
 }
 if((!force&&!due(base,now))||!await claimRefresh(env.DB,now))return null;
 const next=await collectLive(base,env.API_FOOTBALL_KEY,now,fetcher,force);
 if(next)await env.DB.prepare('INSERT INTO live_snapshots (season, updated_at, payload) VALUES (2026, ?, ?) ON CONFLICT(season) DO UPDATE SET updated_at=excluded.updated_at,payload=excluded.payload WHERE excluded.updated_at>live_snapshots.updated_at').bind(now,JSON.stringify(next)).run();
 return next;
}

export async function serveLive(request,env,ctx){
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
 const loc=new URL(request.url);
 const season=loc.searchParams.get('season');
 if(season!==null&&season!=='2026')return new Response(null,{status:404});
 loc.pathname='/snapshot-2026.json';
 loc.search='';
 const cacheKey=new Request(new URL('/.live-snapshot-2026-refresh',loc));
 const cache=globalThis.caches?.default;
 const stored=await cache?.match(cacheKey).catch(()=>null);
 if(stored)return request.method==='HEAD'?new Response(null,stored):stored;
 let row;
 try{row=await env.DB.prepare('SELECT payload FROM live_snapshots WHERE season=2026').first()}catch{}
 let base=null;
 try{if(row)base=JSON.parse(row.payload)}catch{}
 if(base?.season!==2026)base=null;
 let source='d1-live';
 const now=Date.now();
 if(!base||now-Date.parse(base.generatedAt)>75000){
  const seed=await env.ASSETS.fetch(new Request(loc,{method:'GET'}));
  if(seed.ok){
   try{
    const candidate=await seed.json();
    if(candidate.season===2026&&(!base||Date.parse(candidate.generatedAt)>Date.parse(base.generatedAt))){
     base=candidate;source='seed-2026';
    }
   }catch{}
  }
 }
 if(!base)return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});
 if(ctx&&request.method==='GET'&&due(base,now)){
  ctx.waitUntil(publishLive(env,now,base).catch(e=>console.warn('Coleta em segundo plano:',e.message)));
 }
 const response=new Response(JSON.stringify(base),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=5','X-Arquibancada-Source':source}});
 if(cache&&ctx)ctx.waitUntil(cache.put(cacheKey,response.clone()).catch(()=>{}));
 return request.method==='HEAD'?new Response(null,response):response;
}
