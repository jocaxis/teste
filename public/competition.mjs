const names = {
 'athletico-paranaense':['Athletico Paranaense','Atletico Paranaense','Athletico PR','Atletico PR'],
 'atletico-mineiro':['Atletico Mineiro','Atletico MG'],
 bahia:['Bahia'],botafogo:['Botafogo','Botafogo RJ'],chapecoense:['Chapecoense','Chapecoense AF','Chapecoense SC'],
 'club-de-remo':['Remo','Club do Remo','Clube do Remo','Club de Remo'],corinthians:['Corinthians'],coritiba:['Coritiba'],
 cruzeiro:['Cruzeiro'],flamengo:['Flamengo'],fluminense:['Fluminense'],gremio:['Gremio'], 'mirassol-fc':['Mirassol','Mirassol FC'],
 palmeiras:['Palmeiras'],'rb-bragantino':['RB Bragantino','Red Bull Bragantino','Bragantino'],'santos-fc':['Santos','Santos FC'],
 'sao-paulo':['Sao Paulo'],'sc-internacional':['Internacional','SC Internacional'],'vasco-da-gama':['Vasco','Vasco da Gama'],
 vitoria:['Vitoria','EC Vitoria']
};
const normalize = name => name.normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[^a-z0-9]/gi,'').toLowerCase();
const clubs=new Map(Object.entries(names).flatMap(([slug,aliases])=>aliases.map(name=>[normalize(name),slug])));
export function crest(name){
 const slug=clubs.get(normalize(name));
 return slug?'/escudos/'+slug+'-logo-footylogos.svg':null;
}
export function formOf(id,matches){
 return matches.filter(g=>g.status==='finished'&&Number.isInteger(g.homeGoals)&&Number.isInteger(g.awayGoals)&&(g.home.id===id||g.away.id===id))
 .sort((a,b)=>Date.parse(b.kickoff)-Date.parse(a.kickoff)).slice(0,5).reverse().map(g=>{
 const diff=(g.homeGoals-g.awayGoals)*(g.home.id===id?1:-1);
 return diff>0?'V':diff<0?'D':'E';
 });
}
export function relegated(data){
 const rows=data.standings, fixtures=data.matches;
 if(data.source==='demo'||rows.length!==20||fixtures.length!==380||new Set(fixtures.map(g=>g.id)).size!==380)return new Set();
 const remaining=new Map(rows.map(r=>[r.team.id,0]));
 const played=new Map(remaining);
 for(const g of fixtures){
  if(g.home.id===g.away.id||!remaining.has(g.home.id)||!remaining.has(g.away.id))return new Set();
  const tally=g.status==='finished'?played:remaining;
  for(const id of [g.home.id,g.away.id])tally.set(id,tally.get(id)+1);
 }
 if(rows.some(r=>played.get(r.team.id)+remaining.get(r.team.id)!==38||played.get(r.team.id)!==r.played))return new Set();
 const finished=fixtures.every(g=>g.status==='finished');
 // A igualdade de pontos preserva a possibilidade de desempate.
 return new Set(rows.filter(r=>finished?r.rank>=17:rows.filter(o=>o.points>r.points+3*remaining.get(r.team.id)).length>=16).map(r=>r.team.id));
}
export function roundGames(matches){
 const order=g=>Date.parse(g.kickoff)||0;
 const active=matches.filter(g=>g.status==='live').sort((a,b)=>order(b)-order(a));
 const now=Date.now();
 const upcoming=matches.filter(g=>g.status==='scheduled'&&order(g)>=now-5*60_000&&order(g)<=now+24*3600_000).sort((a,b)=>order(a)-order(b));
 const latest=active[0]??upcoming[0]??matches.filter(g=>g.status==='finished').sort((a,b)=>order(b)-order(a))[0]??matches.slice().sort((a,b)=>order(a)-order(b))[0];
 if(!latest)return [];
 return matches.filter(g=>g.round===latest.round||g.status==='live').sort((a,b)=>Number(b.status==='live')-Number(a.status==='live')||order(a)-order(b));
}
export function matchEvents(g){return g.details?.events??g.events??[]}
export function eventKeys(events){
 const duplicates=new Map();
 return events.map(event=>{
  const key=JSON.stringify([event.time?.elapsed,event.time?.extra,event.team?.id,event.player?.id,event.player?.name,event.assist?.id,event.type,event.detail]);
  const count=(duplicates.get(key)??0)+1;duplicates.set(key,count);
  return {event,key:key+'#'+count};
 });
}
export function clubDisplayName(name) {
 return typeof name==='string' && /^vasco da gama$/i.test(name.trim()) ? 'Vasco da Gama' : name;
}
export function normalizeClubNames(snapshot) {
 function update(team) {
  if (team && typeof team.name==='string') team.name=clubDisplayName(team.name);
 }
 for (const row of snapshot.standings??[]) update(row.team);
 for (const match of snapshot.matches??[]) {
  update(match.home);update(match.away);
  for (const records of [match.events,match.details?.events,match.details?.lineups,match.details?.statistics]) {
   for (const record of records??[]) update(record.team);
  }
 }
 return snapshot;
}
