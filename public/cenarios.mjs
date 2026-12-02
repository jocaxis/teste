import {classify} from './ranking.mjs';
const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el};
const finished=g=>g.status==='finished'&&Number.isInteger(g.homeGoals)&&Number.isInteger(g.awayGoals);
export function prepareScenario(data){
 const games=data.matches.filter(g=>String(g.round)==='38');
 const base=data.matches.filter(g=>String(g.round)!=='38');
 const clubs=new Set(data.standings.map(r=>r.team.id));
 const participants=games.flatMap(g=>[g.home.id,g.away.id]);
 if(games.length!==10||base.length!==370||!base.every(finished)||clubs.size!==20||new Set(participants).size!==20||participants.some(id=>!clubs.has(id)))return null;
 return {games,snapshot:{...data,matches:[...base,...games].map(g=>({...g,round:String(g.round)}))},historical:data.matches.every(finished)};
}
export function evaluateGoals(snapshot,scores,game,team,minimum,conceded,limit=30){
 const side=Number(game.away.id===team);
 const trial=new Map(scores);
 const groups={safe:[],down:[],tied:[]};
 for(let goals=minimum;goals<=limit;goals++){
  trial.set(game.id,side?[conceded,goals]:[goals,conceded]);
  const row=classify(snapshot,trial).find(r=>r.team.id===team);
  groups[row.rank>=17?'down':row.lastRank<=16?'safe':'tied'].push(goals);
 }
 return groups;
}
function ranges(values){
 const segments=[];
 for(const goal of values){const last=segments.at(-1);if(last&&goal===last[1]+1)last[1]=goal;else segments.push([goal,goal]);}
 return segments.map(([a,b])=>a===b?String(a):a+'–'+b).join(', ')||'nenhum';
}
export function scenarios(data){
 const root=document.getElementById('cenarios');
 if(!root)return;
 const oldSelection=root.querySelector('select')?.value;
 root.replaceChildren(make('h2','Cenários de rebaixamento'));
 const setup=prepareScenario(data);
 if(!setup){root.append(make('p','Disponível quando as 37 primeiras rodadas tiverem resultados confirmados e os dez jogos da rodada 38 estiverem no calendário.'));return;}
 const {games,snapshot,historical}=setup;
 const defaults=new Map(games.map(g=>[g.id,[g.homeGoals??0,g.awayGoals??0]]));
 const contenders=classify(snapshot,new Map()).sort((a,b)=>b.rank-a.rank);
 const grid=make('div',null,'scenario-grid'),output=make('div',null,'scenario-result');
 const inputs=new Map(),teamSelect=make('select'), label=make('label','Clube analisado ');
 for(const r of contenders)teamSelect.add(new Option(r.team.name,String(r.team.id)));
 if([...teamSelect.options].some(o=>o.value===oldSelection))teamSelect.value=oldSelection;
 label.append(teamSelect);output.setAttribute('aria-live','polite');
 root.append(make('p',historical?'Reconstituição da rodada 38. Edite os placares para testar combinações alternativas.':'Rodada 38. Placares em aberto são hipóteses editáveis; partidas encerradas ficam fixas.'),label,grid,output);
 for(const g of games){
  const row=make('div',null,'scenario-fixture');
  row.append(make('strong',g.home.name+' × '+g.away.name));
  const pair=defaults.get(g.id).map((n,i)=>{
   const ip=make('input');ip.type='number';ip.min=String(historical?0:n);ip.max=String(Math.max(n,30));ip.value=String(n);
   ip.disabled=!historical&&finished(g);
   ip.setAttribute('aria-label','Gols de '+(i?g.away.name:g.home.name));
   ip.addEventListener('input',update);row.append(ip);return ip;
  });
  inputs.set(g.id,pair);grid.append(row);
 }
 teamSelect.addEventListener('change',update);
 function update(){
  const scores=new Map();
  for(const [id,pair] of inputs){
   if(pair.some(i=>!Number.isInteger(i.valueAsNumber)||!i.validity.valid)){output.textContent='Preencha todos os placares com valores válidos.';return;}
   scores.set(id,pair.map(i=>i.valueAsNumber));
  }
  const team=Number(teamSelect.value), game=games.find(g=>[g.home.id,g.away.id].includes(team));
  const row=classify(snapshot,scores).find(r=>r.team.id===team);
  const rank=row.rank===row.lastRank?row.rank+'º':row.rank+'º–'+row.lastRank+'º';
  const verdict=row.rank>=17?'Rebaixado no cenário':row.lastRank<=16?'Permanece na Série A':'Z4 indefinido por desempate';
  output.replaceChildren(make('h3',row.team.name+' · '+verdict),make('p',rank+' · '+row.pts+' pontos · saldo '+row.gd));
  if(!historical&&finished(game)){output.append(make('p','O jogo deste clube já acabou. Altere os resultados em aberto dos rivais para ver o efeito na classificação.'));return;}
  const side=Number(game.away.id===team),conceded=scores.get(game.id)[1-side];
  const minimum=Number(inputs.get(game.id)[side].min);
  const cases=evaluateGoals(snapshot,scores,game,team,minimum,conceded);
  output.append(make('p','Se sofrer '+conceded+' gol(s), mantendo os resultados dos rivais acima, a quantidade de gols marcados que leva a cada desfecho é:'));
  const list=make('ul');
  for(const [k,title] of [['safe','Permanência'],['down','Queda'],['tied','Desempate pendente']])list.append(make('li',title+' · '+ranges(cases[k])));
  output.append(list,make('small','Busca de '+minimum+' a 30 gols no próprio jogo. Se a ordem depender de cartões ou sorteio, o cenário permanece indefinido.'));
 }
 update();
}