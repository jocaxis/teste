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
export async function collectLive(base,key,now,fetcher=fetch){
 const round=base.matches.filter(game=>String(game.round)==='38');
 if(base.season!==2026||round.length!==10)throw Error('A rodada 38 de 2026 deve conter dez jogos.');
 const lastKick=Math.max(...round.map(g=>Date.parse(g.kickoff)));
 if(round.every(g=>g.status==='finished')&&base.standings.every(r=>r.played===38)&&now>lastKick+240*minute)return null;
 const active=round.some(g=>g.status==='live'||(g.status!=='finished'&&now>=Date.parse(g.kickoff)-30*minute&&now<=Date.parse(g.kickoff)+240*minute));
 if(!active&&now-Date.parse(base.generatedAt)<15*minute)return null;
 const items=await api(key,'fixtures',{ids:round.map(g=>g.id).join('-')},fetcher);
 const found=new Map(items.map(item=>[item.fixture?.id,item]));
 if(round.some(g=>!found.has(g.id)))throw Error('Resposta de placares incompleta.');
 const matchIds=new Set(round.map(g=>g.id));
 const matches=base.matches.map(old=>matchIds.has(old.id)?updateGame(old,found.get(old.id)):old);
 const finishedNow=matches.some((m,i)=>m.status==='finished'&&base.matches[i].status!=='finished');
 let standings=base.standings;
 let standingsUpdatedAt=base.standingsUpdatedAt??base.generatedAt;
 if(finishedNow||now-Date.parse(standingsUpdatedAt)>=5*minute){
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

export async function publishLive(env,now){
 if(!env.API_FOOTBALL_KEY)return;
 const row=await env.DB.prepare('SELECT payload FROM live_snapshots WHERE season=2026').first();
 const response=row?null:await env.ASSETS.fetch(new Request('https://assets.invalid/snapshot-2026.json'));
 if(response&&!response.ok)throw Error('Arquivo inicial de 2026 indisponível.');
 const seed=row?JSON.parse(row.payload):await response.json();
 const next=await collectLive(seed,env.API_FOOTBALL_KEY,now);
 if(next)await env.DB.prepare('INSERT INTO live_snapshots (season, updated_at, payload) VALUES (2026, ?, ?) ON CONFLICT(season) DO UPDATE SET updated_at=excluded.updated_at,payload=excluded.payload WHERE excluded.updated_at>live_snapshots.updated_at').bind(now,JSON.stringify(next)).run();
}

export async function serveLive(request,env,ctx){
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
 const loc=new URL(request.url);
 const historic=loc.pathname==='/snapshot.json'&&loc.searchParams.get('season')==='2024';
 loc.pathname=historic?'/snapshot.json':'/snapshot-2026.json';
 loc.search='';
 if(historic)return env.ASSETS.fetch(new Request(loc,request));
 const cacheKey=new Request(new URL('/.live-snapshot-2026',loc));
 const cache=globalThis.caches?.default;
 const stored=await cache?.match(cacheKey).catch(()=>null);
 if(stored)return request.method==='HEAD'?new Response(null,stored):stored;
 let row;
 try{row=await env.DB.prepare('SELECT payload FROM live_snapshots WHERE season=2026').first()}catch{}
 if(!row){
  const seed=await env.ASSETS.fetch(new Request(loc,request));
  const response=new Response(seed.body,seed);
  response.headers.set('X-Arquibancada-Source','seed-2026');
  return response;
 }
 const response=new Response(row.payload,{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=15','X-Arquibancada-Source':'d1-live'}});
 if(cache&&ctx)ctx.waitUntil(cache.put(cacheKey,response.clone()).catch(()=>{}));
 return request.method==='HEAD'?new Response(null,response):response;
}