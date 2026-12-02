import {clubDisplayName,crest,formOf,relegated} from './competition.mjs';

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
  img.alt='';img.width=22;img.height=22;img.loading='lazy';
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
function cardStats(matches){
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
 return totals;
}
function stats(row,matches,projected){
 if(projected){
  const draws=row.pts-3*row.wins;
  return [draws,row.games-row.wins-draws,row.gf,row.gf-row.gd,row.gd];
 }
 const valid=matches.filter(game=>game.status==='finished'&&[game.home.id,game.away.id].includes(row.team.id)&&Number.isInteger(game.homeGoals)&&Number.isInteger(game.awayGoals));
 if(valid.length!==row.played)return [null,null,null,null,row.goalDiff];
 const [draws,losses,gf,ga]=valid.reduce(([draw,loss,goals,against],game)=>{
  const home=game.home.id===row.team.id;
  const a=home?game.homeGoals:game.awayGoals,b=home?game.awayGoals:game.homeGoals;
  return [draw+Number(a===b),loss+Number(a<b),goals+a,against+b];
 },[0,0,0,0]);
 return [draws,losses,gf,ga,row.goalDiff];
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
 const matches=projection??snapshot.matches;
 const down=projection?new Set():relegated(snapshot);
 for(const row of [...rows].sort((a,b)=>a.rank-b.rank)){
  const tr=body.insertRow();
  if(row.rank>=17)tr.classList.add('drop');
  const pos=projection&&row.lastRank!==row.rank?row.rank+'–'+row.lastRank:row.rank;
  const club=item('th');club.scope='row';club.append(clubLabel(row.team));
  if(down.has(row.team.id))club.append(item('small','Matematicamente rebaixado','relegated'));
  const cells=[...stats(row,matches,!!projection),...(cards.get(row.team.id)??[])];
  while(cells.length<7)cells.push(null);
  const form=item('td'),badges=item('div',null,'form-five');
  for(const result of formOf(row.team.id,matches)){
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
