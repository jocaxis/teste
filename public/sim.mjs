import {scoreStepper} from './arena.mjs';
import {strip,positions,slide} from './arena.mjs';
import {makeChances} from './chances.mjs';
import { classify } from './ranking.mjs';
const el=id=>document.getElementById(id);
try {
  const response=await fetch('/snapshot.json');
  if(!response.ok) throw Error();
  const s=await response.json();
  const games=s.matches.filter(m=>m.round==='38');
  if(s.season!==2024 || games.length!==10 || s.matches.length!==380 || s.standings.length!==20) throw Error();
  const chances=makeChances(s,games);
  let prior=new Map();
  const inputs=new Map();
  const official=new Map(s.standings.map(t=>[t.team.id,t.rank]));
  function update(){
    const scores=new Map();
    for(const [id,pair] of inputs){
      const values=pair.map(input=>input.validity.valid?input.valueAsNumber:NaN);
      if(values.every(Number.isInteger)) scores.set(id,values);
    }
    strip(games,scores);
    const before=positions(el("rows").closest("table"));
    const rows=classify(s,scores);
    el('rows').replaceChildren(...rows.map(t=>{
      const tr=document.createElement('tr');
      const delta=official.get(t.team.id)-t.rank;
      const tied=t.rank!==t.lastRank;
      const position=tied?t.rank+'–'+t.lastRank:t.rank;
      for(const v of [position,t.team.name,t.pts,t.wins,t.gd,tied?'—':delta>0?'+'+delta:delta]){
        const cell=tr.insertCell();cell.textContent=v;
      }
      if(t.rank>=17) tr.className='drop';
      return tr;
    }));
    slide(el('rows').closest('table'),before);
    const estimate=chances(scores),box=el('prob');
    box.replaceChildren();
    const h=document.createElement('h3');h.textContent='Projeções do cenário';box.append(h);
    for(const [key,label,count] of [['title','Título',1],['drop','Queda',4]]){
      const best=[...estimate.entries()].sort((a,b)=>b[1][key]-a[1][key]).slice(0,count);
      for(const [id,t] of best){const line=document.createElement('p');const d=t[key]-(prior.get(id)?.[key]??t[key]);line.textContent=label+' · '+t.name+' · '+Math.round(t[key])+'% '+(d>.49?'↑':d<-.49?'↓':'');box.append(line)}
    }
    const note=document.createElement('small');note.textContent=scores.size===10?'Placares definidos pelo cenário.':'Estimativa experimental: 200 simulações de gols para jogos sem placar, usando as 37 rodadas anteriores.';box.append(note);prior=estimate;
    el('status').textContent=scores.size+' de 10 partidas consideradas na simulação.';
    el('tie').textContent=rows.some(t=>t.rank!==t.lastRank)?'Posições em intervalo indicam empate que depende de cartões ou sorteio.':'';
  }
  for(const g of games){
    const row=document.createElement('div');row.className='fixture';
    const pair=[];
    for(const [team,goals] of [[g.home,g.homeGoals],[g.away,g.awayGoals]]){
      const name=document.createElement('span');name.textContent=team.name;
      const input=document.createElement('input');input.type='number';input.min='0';input.max='99';input.step='1';input.value=goals;input.setAttribute('aria-label','Gols de '+team.name);input.addEventListener('input',update);pair.push(input);
      if(pair.length===1) row.append(name,scoreStepper(input),'×');else row.append(scoreStepper(input),name);
    }
    inputs.set(g.id,pair);el('matches').append(row);
  }
  function reset(real){
    for(const g of games){
      const [a,b]=inputs.get(g.id);a.value=real?g.homeGoals:'';b.value=real?g.awayGoals:'';
    }
    update();
  }
  const timeline = games.flatMap(game => (game.details?.events ?? [])
    .filter(event => Number.isInteger(event.time?.elapsed))
    .map(event => ({game, event})))
    .sort((a,b) => a.event.time.elapsed-b.event.time.elapsed ||
      (a.event.time.extra ?? 0)-(b.event.time.extra ?? 0) || a.game.id-b.game.id);
  const missing = games.filter(game => !game.details?.events?.length);
  const covered = games.filter(game => !missing.includes(game));
  const scores = new Map();
  let cursor = 0;
  let timer;
  let active = false;
  let lastZone = new Set();
  function zone() {
    return new Set(classify(s,scores).filter(row=>row.rank>=17).map(row=>row.team.name));
  }
  function stop(){
    clearInterval(timer); timer=undefined;
    active=false;
    for(const pair of inputs.values()) for(const input of pair) input.disabled=false;
    for(const id of ['pause','step','finish']) el(id).disabled=true;
    el('pause').textContent='Pausar';
  }
  function finish(){
    const differences=covered.filter(game=>{
      const score=scores.get(game.id) ?? [0,0];
      return score[0]!==game.homeGoals || score[1]!==game.awayGoals;
    });
    stop(); reset(true);
    const finalScores=new Map(games.map(g=>[g.id,[g.homeGoals,g.awayGoals]]));
    const checked=classify(s,finalScores).filter(row=>official.get(row.team.id)===row.rank && row.rank===row.lastRank).length;
    el('report').textContent='Fim da rodada · Resultados oficiais aplicados. '+checked+'/20 posições conferidas.'+
      (differences.length?' Placar reconstruído divergente: '+differences.map(g=>g.home.name+' × '+g.away.name).join(', ')+'.':'');
  }
  function next(){
    if(!active) return;
    if(cursor===0){
      for(const g of covered){scores.set(g.id,[0,0]); for(const input of inputs.get(g.id)) input.value=0;}
      cursor++;update();lastZone=zone();el('report').textContent='Bola rolando · 0 × 0 nos jogos com lances disponíveis.';return;
    }
    if(cursor>timeline.length){finish();return;}
    const {event,game}=timeline[cursor++-1];
    const side=event.team?.id===game.home.id?0:event.team?.id===game.away.id?1:-1;
    const goal=event.type==='Goal' && !/miss|cancel|disallow|shootout/i.test([event.detail,event.comments].join(' '));
    if(goal && side>=0){
      const score=scores.get(game.id);score[side]++;inputs.get(game.id)[side].value=score[side];update();
    }
    const current=zone();
    const entered=[...current].filter(name=>!lastZone.has(name));
    const left=[...lastZone].filter(name=>!current.has(name));
    lastZone=current;
    const minute=event.time.elapsed+(event.time.extra?'+'+event.time.extra:'')+'′';
    const text=goal?'Gol':({Card:'Cartão',subst:'Substituição',Var:'VAR'})[event.type] ?? event.detail ?? event.type;
    el('report').textContent=[minute,game.home.name+' × '+game.away.name,text,event.player?.name,
      entered.length?'Entrou no Z4: '+entered.join(', '):'',left.length?'Saiu do Z4: '+left.join(', '):''].filter(Boolean).join(' · ');
  }
  el('play').onclick=()=>{
    stop();reset(false);scores.clear();cursor=0;active=true;lastZone=zone();
    for(const pair of inputs.values()) for(const input of pair) input.disabled=true;
    for(const id of ['pause','step','finish']) el(id).disabled=false;
    el('coverage').textContent=missing.length?'Sem lances importados: '+missing.map(g=>g.home.name+' × '+g.away.name).join(', ')+'. Esses jogos entram na tabela ao aplicar o resultado final.':'';
    el('report').textContent='Pré-jogo · Classificação após a rodada 37.';
    timer=setInterval(next,1400);
  };
  el('pause').onclick=()=>{
    if(timer){clearInterval(timer);timer=undefined;el('pause').textContent='Continuar';}
    else {timer=setInterval(next,1400);el('pause').textContent='Pausar';}
  };
  el('step').onclick=()=>{clearInterval(timer);timer=undefined;el('pause').textContent='Continuar';next();};
  el('finish').onclick=finish;
  function manual(real){stop();el('coverage').textContent='';el('report').textContent='';reset(real);}
  el('restore').onclick=()=>manual(true);el('clear').onclick=()=>manual(false);
  el('sim').hidden=false;update();
} catch {el('status').textContent='Não foi possível carregar a temporada completa de 2024. Confira o arquivo snapshot.json do portal.';}
