import {clubLabel,standingsTable,withRoundScores} from './standings-table.mjs';
import {normalizeClubNames} from './competition.mjs';
import {scoreStepper} from './arena.mjs';
import {strip,positions,slide} from './arena.mjs';
import { classify } from './ranking.mjs';
const el=id=>document.getElementById(id);
try {
  const response=await fetch('/snapshot-2026.json');
  if(!response.ok) throw Error();
  const s=normalizeClubNames(await response.json());
  const games=s.matches.filter(m=>m.round==='38');
  if(s.season!==2026 || games.length!==10 || s.matches.length!==380 || s.standings.length!==20) throw Error();
  if(s.matches.some(m=>m.round!=='38'&&(m.status!=='finished'||!Number.isInteger(m.homeGoals)||!Number.isInteger(m.awayGoals))))throw Error();
  el('sim-season').textContent='Brasileirão '+s.season+' · Rodada 38';
  let canReplay=games.every(g=>g.status==='finished');
  el('play').disabled=!canReplay;
  if(!canReplay)el('report').textContent='Ajuste os placares manualmente. O replay fica disponível após o encerramento.';
  const inputs=new Map();
  const official=new Map(s.standings.map(t=>[t.team.id,t.rank]));
  function updateRelegation(rows,count,total){
    const panel=el('prob');
    const text=(tag,value)=>{
      const item=document.createElement(tag);
      item.textContent=value;
      return item;
    };
    panel.replaceChildren(text('h3',count===total?'Rebaixados no cenário':'Zona de rebaixamento parcial'));
    if(!count){
      panel.append(text('p','Preencha pelo menos um placar completo para ver o Z4 do cenário.'));
      return;
    }
    if(count<total)panel.append(text('p',count+' de '+total+' jogos considerados. Os placares em aberto ainda podem mudar o Z4.'));
    const down=rows.filter(row=>row.rank>=17);
    const tied=rows.filter(row=>row.rank<17&&row.lastRank>=17);
    if(down.length){
      const list=document.createElement('ul');
      for(const row of down)list.append(text('li',row.team.name+' · '+row.pts+' pts'));
      panel.append(list);
    }
    if(tied.length)panel.append(text('p','A definição do Z4 depende de desempate entre '+tied.map(row=>row.team.name).join(', ')+'.'));
  }
  function update(){
    const scores=new Map();
    for(const [id,pair] of inputs){
      const values=pair.map(input=>input.validity.valid?input.valueAsNumber:NaN);
      if(values.every(Number.isInteger)) scores.set(id,values);
    }
    strip(games,scores);
    const host=el('sim-table');
    const before=positions(host);
    const rows=classify(s,scores);
    const {table,note}=standingsTable(s,rows,{projection:withRoundScores(s.matches,scores)});
    host.replaceChildren(table,note);
    slide(host,before);
    updateRelegation(rows,scores.size,games.length);
    el('status').textContent=scores.size+' de 10 partidas consideradas na simulação.';
    el('tie').textContent=rows.some(t=>t.rank!==t.lastRank)?'Posições em intervalo indicam empate que depende de cartões ou sorteio.':'';
  }
  for(const g of games){
    const row=document.createElement('div');row.className='fixture';
    const pair=[];
    for(const [team,goals] of [[g.home,g.homeGoals],[g.away,g.awayGoals]]){
      const name=clubLabel(team);
      const input=document.createElement('input');input.type='number';input.min='0';input.max='99';input.step='1';input.value=goals??'';input.setAttribute('aria-label','Gols de '+team.name);input.addEventListener('input',update);pair.push(input);
      if(pair.length===1) row.append(name,scoreStepper(input),'×');else row.append(scoreStepper(input),name);
    }
    inputs.set(g.id,pair);el('matches').append(row);
  }
  function reset(real){
    for(const g of games){
      const [a,b]=inputs.get(g.id);a.value=real?(g.homeGoals??''):'';b.value=real?(g.awayGoals??''):'';
    }
    update();
  }
  const buildTimeline=()=>games.flatMap(game => (game.details?.events ?? [])
    .filter(event => Number.isInteger(event.time?.elapsed))
    .map(event => ({game, event})))
    .sort((a,b) => a.event.time.elapsed-b.event.time.elapsed ||
      (a.event.time.extra ?? 0)-(b.event.time.extra ?? 0) || a.game.id-b.game.id);
  let timeline=buildTimeline();
  let missing = games.filter(game => !game.details?.events?.length);
  let covered = games.filter(game => !missing.includes(game));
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
  function useResults(data){
    if(active||data?.season!==2026||Date.parse(data.generatedAt)<=Date.parse(s.generatedAt))return;
    const next=data.matches.filter(g=>g.round==='38');
    if(next.length!==games.length||games.some(g=>!next.some(n=>n.id===g.id)))return;
    for(const game of games)Object.assign(game,next.find(n=>n.id===game.id));
    Object.assign(s,normalizeClubNames(data));
    official.clear();for(const row of s.standings)official.set(row.team.id,row.rank);
    timeline=buildTimeline();
    missing=games.filter(game=>!game.details?.events?.length);
    covered=games.filter(game=>!missing.includes(game));
    canReplay=games.every(game=>game.status==='finished');
    el('play').disabled=!canReplay;
    update();
  }
  async function pullResults(){
    if(document.hidden||active)return;
    try{const res=await fetch('/snapshot-2026.json',{cache:'no-store'});if(res.ok)useResults(await res.json());}catch{}
  }
  window.addEventListener('arena:placares',event=>useResults(event.detail));
  window.addEventListener('arena:buscar-placares',pullResults);
  setInterval(pullResults,60000);
  el('sim').hidden=false;update();
} catch {el('status').textContent='Ainda não há uma temporada pronta para a simulação da rodada 38. Confira o arquivo snapshot-2026.json do portal.';}
