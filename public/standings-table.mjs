import {clubDisplayName,crest,relegated} from './competition.mjs';

const labels=[
 ['Pos.','Posição'],['Clube','Clube'],['Pts','Pontos'],['J','Jogos'],['V','Vitórias'],
 ['E','Empates'],['D','Derrotas'],['GP','Gols pró'],['GC','Gols contra'],['SG','Saldo de gols'],
 ['CA*','Cartões amarelos importados'],['CV*','Cartões vermelhos importados'],['Forma','Últimos cinco jogos'],
];
function item(tag,value,cls){
 const el=document.createElement(tag);
 if(value!=null)el.textContent=value;
 if(cls)el.className=cls;
 return el;
}
export function clubLabel(team){
 const name=clubDisplayName(team.name);
 const view=item('span',null,'club-cell');
 const icon=crest(name)??(Number.isInteger(team.id)&&team.id>=20?'https://media.api-sports.io/football/teams/'+team.id+'.png':null);
 if(icon){
  const img=item('img');
  img.alt='';img.width=22;img.height=22;img.loading='lazy';img.decoding='async';
  img.addEventListener('error',()=>img.remove(),{once:true});
  img.src=icon;view.append(img);
 }
 view.append(item('span',name));
 return view;
}
export function withRoundScores(matches,scores){
 return matches.flatMap(game=>{
  if(game.round!=='38')return [game];
  const values=scores.get(game.id);
  return values?[{...game,status:'finished',homeGoals:values[0],awayGoals:values[1]}]:[];
 });
}
const cachedCards=new WeakMap();
function cardStats(matches){
 if(cachedCards.has(matches))return cachedCards.get(matches);
 const totals=new Map();
 for(const game of matches){
  if(game.status!=='finished')continue;
  for(const part of game.details?.statistics??[]){
   const id=part.team?.id;
   const sum=totals.get(id)??[null,null];
   ['Yellow Cards','Red Cards'].forEach((kind,i)=>{
    const value=part.statistics?.find(stat=>stat.type===kind)?.value;
    if(value!=null&&Number.isFinite(Number(value)))sum[i]=(sum[i]??0)+Number(value);
   });
   totals.set(id,sum);
  }
 }
 cachedCards.set(matches,totals);
 return totals;
}
const recentByMatches=new WeakMap();
function matchIndex(matches){
 if(recentByMatches.has(matches))return recentByMatches.get(matches);
 const index=new Map();
 for(const game of matches){
  if(game.status!=='finished'||!Number.isInteger(game.homeGoals)||!Number.isInteger(game.awayGoals))continue;
  for(const [team,scored,conceded] of [[game.home,game.homeGoals,game.awayGoals],[game.away,game.awayGoals,game.homeGoals]]){
   let value=index.get(team.id);
   if(!value){value={played:0,draws:0,losses:0,gf:0,ga:0,recent:[]};index.set(team.id,value)}
   value.played++;value.draws+=Number(scored===conceded);value.losses+=Number(scored<conceded);
   value.gf+=scored;value.ga+=conceded;
   value.recent.push({date:Date.parse(game.kickoff),result:scored>conceded?'V':scored<conceded?'D':'E'});
  }
 }
 for(const value of index.values())value.form=value.recent.sort((a,b)=>b.date-a.date).slice(0,5).reverse().map(m=>m.result);
 recentByMatches.set(matches,index);
 return index;
}
function stats(row,record,projected){
 if(projected){
  const draws=row.pts-3*row.wins;
  return [draws,row.games-row.wins-draws,row.gf,row.gf-row.gd,row.gd];
 }
 if((record?.played??0)!==row.played)return [null,null,null,null,row.goalDiff];
 return [record?.draws??0,record?.losses??0,record?.gf??0,record?.ga??0,row.goalDiff];
}
export function standingsTable(snapshot,rows,{projection=null}={}){
 const table=item('table',null,'standings-shared');
 table.setAttribute('aria-label',projection?'Classificação projetada':'Classificação do Brasileirão Série A');
 const heading=table.createTHead().insertRow();
 for(const [short,full] of labels){
  const th=item('th',short);th.scope='col';th.setAttribute('aria-label',full);heading.append(th);
 }
 const body=table.createTBody();
 const cards=cardStats(snapshot.matches);
 const clubs=matchIndex(projection??snapshot.matches);
 const down=projection?new Set():relegated(snapshot);
 const live=projection?new Set():new Set(snapshot.matches.filter(m=>m.status==='live').flatMap(m=>[m.home.id,m.away.id]));
 for(const row of [...rows].sort((a,b)=>a.rank-b.rank)){
  const tr=body.insertRow();
  if(row.rank>=17)tr.classList.add('drop');
  const pos=projection&&row.lastRank!==row.rank?row.rank+'–'+row.lastRank:row.rank;
  const club=item('th');club.scope='row';
  const label=clubLabel(row.team);
  if(live.has(row.team.id)){
   const dot=item('span',null,'live-club-dot');
   dot.title='Ao vivo';dot.setAttribute('role','img');dot.setAttribute('aria-label','Clube em partida ao vivo');
   label.append(dot);
  }
  club.append(label);
  if(down.has(row.team.id))club.append(item('small','Matematicamente rebaixado','relegated'));
  const cells=[...stats(row,clubs.get(row.team.id),!!projection),...(cards.get(row.team.id)??[])];
  while(cells.length<7)cells.push(null);
  const form=item('td'),badges=item('div',null,'form-five');
  for(const result of (clubs.get(row.team.id)?.form??[])){
   const chip=item('abbr',result,'form-'+result);chip.title={V:'Vitória',E:'Empate',D:'Derrota'}[result];
   chip.setAttribute('aria-label',chip.title);badges.append(chip);
  }
  if(!badges.childElementCount)badges.textContent='—';
  form.append(badges);
  tr.append(item('td',pos),club,item('td',row.pts??row.points,'points'),item('td',row.games??row.played),item('td',row.wins),...cells.map(v=>item('td',v??'—')),form);
 }
 const note=item('small','* Cartões históricos com dados disponíveis. V: vitória · E: empate · D: derrota (mais recente à direita). Escudos: FootyLogos.','standings-note');
 return {table,note};
}
