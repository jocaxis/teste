import {setStandingsSnapshot} from './ajustes-arena.mjs';
import {standingsTable,withRoundScores} from './standings-table.mjs';
import {classify} from './ranking.mjs';
import {normalizeClubNames} from './competition.mjs';
import {crest,matchEvents} from './competition.mjs';
import { overview,positions,slide } from './arena.mjs';
const get = (id) => document.getElementById(id);
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const statusText = { live: 'Em jogo', scheduled: 'A iniciar', finished: 'Encerrado', other: 'Alterado' };
const matchId = new URLSearchParams(location.search).get('jogo');
let snapshot;
let displayedStandings;
let audio;
function unlockStandingsSound(){
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (!Audio || audio?.state === 'running') return;
  try {
    audio ??= new Audio();
    audio.resume().catch(() => {});
  } catch {}
}
if (!matchId) {
  document.addEventListener('pointerdown', unlockStandingsSound, {passive:true});
  document.addEventListener('keydown', unlockStandingsSound);
}
function notifyPositionChanges(previous, data){
  if (matchId || document.hidden || audio?.state !== 'running' ||
      previous?.season !== data.season || previous?.source !== data.source) return;
  const ranks = new Map(previous.standings.map(row => [row.team.id, row.rank]));
  if (!data.standings.some(row => ranks.has(row.team.id) && ranks.get(row.team.id) !== row.rank)) return;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  const now = audio.currentTime;
  tone.frequency.setValueAtTime(520, now);
  tone.frequency.linearRampToValueAtTime(660, now + .12);
  volume.gain.setValueAtTime(0, now);
  volume.gain.linearRampToValueAtTime(.028, now + .025);
  volume.gain.exponentialRampToValueAtTime(.001, now + .2);
  tone.connect(volume).connect(audio.destination);
  tone.onended = () => { tone.disconnect(); volume.disconnect(); };
  tone.start(now);
  tone.stop(now + .21);
}
let updating = false;

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function scoreLine(match) {
  const line = element('div', undefined, 'scoreline');
  const score = match.homeGoals === null || match.awayGoals === null ? '×' : match.homeGoals + ' × ' + match.awayGoals;
  line.append(element('span', match.home.name), element('strong', score), element('span', match.away.name));
  return line;
}

function formatStatus(match) {
  if (match.status === 'live' && get('feed').dataset.stale === 'true') return 'Sem atualização';
  const label = match.statusLabel || statusText[match.status] || 'Situação indisponível';
  return match.status === 'live' && match.minute !== null ? label + ' · ' + match.minute + '′' : label;
}

function liveStandings(data){
  const round=data.matches.filter(match=>String(match.round)==='38');
  const history=data.matches.filter(match=>String(match.round)!=='38');
  const finished=game=>game.status==='finished'&&Number.isInteger(game.homeGoals)&&Number.isInteger(game.awayGoals);
  if(round.length!==10||history.length!==370||!history.every(finished)||data.standings.length!==20)return null;
  const officialFinal=round.every(finished)&&data.standings.every(row=>row.played===38);
  if(officialFinal)return null;
  const scores=new Map();
  for(const game of round){
    if(game.status==='live'){
      scores.set(game.id,[game.homeGoals??0,game.awayGoals??0]);
    }else if(finished(game))scores.set(game.id,[game.homeGoals,game.awayGoals]);
  }
  if(!scores.size)return null;
  const projectable={...data,matches:[...history,...round.map(game=>({...game,round:'38'}))]};
  return {rows:classify(projectable,scores),games:withRoundScores(projectable.matches,scores)};
}

function renderStandings(data) {
  const container=get('standings');
  let projected=null;
  try{projected=liveStandings(data)}catch(error){console.warn('Não foi possível projetar a classificação.',error);}
  const rows=projected?.rows??data.standings;
  if(!rows.length){
    container.replaceChildren(element('p','Classificação indisponível.','empty'));
    return data;
  }
  const {table,note}=standingsTable(data,rows,{projection:projected?.games??null});
  const view=projected?{...data,standings:rows.map(row=>({...row,points:row.pts,played:row.games}))}:data;
  const heading=get('standings-title');
  if(heading)heading.textContent=projected?'Classificação ao vivo':'Classificação';
  if(projected){
    const qualifier=element('p','Tabela provisória calculada com os placares da rodada 38. Empates que dependem de critérios não disponíveis aparecem como intervalos.');
    container.replaceChildren(table,note,qualifier);
    const active=new Set(data.matches.filter(match=>match.status==='live').flatMap(match=>[match.home.id,match.away.id]));
    for(const [index,row] of Array.from(table.tBodies[0].rows).entries()){
      if(!active.has(rows[index].team.id))continue;
      const dot=element('span',undefined,'live-club-dot');
      dot.title='Ao vivo';
      dot.setAttribute('role','img');
      dot.setAttribute('aria-label','Clube em partida ao vivo');
      row.querySelector('.club-cell')?.append(dot);
    }
  }else container.replaceChildren(table,note);
  return view;
}

const labels = {
  Goal: 'Gol', Card: 'Cartão', subst: 'Substituição', 'Normal Goal': 'Gol', 'Own Goal': 'Gol contra',
  'Yellow Card': 'Cartão amarelo', 'Red Card': 'Cartão vermelho', 'Missed Penalty': 'Pênalti perdido',
  Penalty: 'Pênalti', Substitution: 'Substituição', 'Ball Possession': 'Posse de bola',
  'Total Shots': 'Finalizações', 'Shots on Goal': 'Finalizações no alvo', 'Shots off Goal': 'Chutes para fora',
  'Corner Kicks': 'Escanteios', Fouls: 'Faltas', Offsides: 'Impedimentos',
  'Yellow Cards': 'Cartões amarelos', 'Red Cards': 'Cartões vermelhos', 'Total passes': 'Passes',
  'Passes accurate': 'Passes certos', 'Passes %': 'Precisão dos passes', 'Goalkeeper Saves': 'Defesas',
  'Blocked Shots': 'Chutes bloqueados', 'Shots insidebox': 'Chutes dentro da área',
  'Shots outsidebox': 'Chutes fora da área', expected_goals: 'Gols esperados (xG)',
};

function renderCoverage(match) {
  const coverage = element('div', undefined, 'coverage');
  if (!match.details && !match.events?.length) {
    coverage.append(element('p', 'Lances, escalações e estatísticas ainda não foram importados para esta partida.', 'muted'));
    return coverage;
  }
  const nav = element('nav');
  nav.setAttribute('aria-label', 'Dados da partida');
  coverage.append(nav);
  function panel(title, id, rows) {
    const link = element('a', title);
    link.href = '#' + id;
    nav.append(link);
    const section = element('section', undefined, 'detail-card');
    section.id = id;
    section.append(element('h3', title));
    if (!rows.length) section.append(element('p', 'Sem dados retornados pelo fornecedor nesta consulta.', 'muted'));
    coverage.append(section);
    return section;
  }
  const events = matchEvents(match);
  const timeline = panel('Lances', 'lances', events);
  if (events.length) {
    const list = element('ol', undefined, 'events match-timeline');
    for (const event of [...events].sort((a, b) => (a.time?.elapsed ?? 0) - (b.time?.elapsed ?? 0) || (a.time?.extra ?? 0) - (b.time?.extra ?? 0))) {
      const time = event.time ?? {};
      const minute = time.elapsed == null ? '—' : String(time.elapsed) + (time.extra ? '+' + time.extra : '') + '′';
      const item = element('li');
      const cardType=String(event.detail??'').toLowerCase();
      const kind=event.type==='Card'?cardType.includes('red')?'red':'yellow':event.type==='Goal'?'goal':event.type==='subst'?'sub':'other';
      const symbol=element('span',{goal:'⚽',yellow:'▮',red:'▮',sub:'⇄',other:'•'}[kind],'timeline-symbol timeline-'+kind);
      symbol.setAttribute('aria-hidden','true');
      const copy=element('div',undefined,'timeline-copy');
      copy.append(element('strong',labels[event.detail]??event.detail??labels[event.type]??event.type),element('span',[event.team?.name,event.player?.name,event.assist?.name].filter(Boolean).join(' · ')));
      item.append(element('time',minute),symbol,copy);
      list.append(item);
    }
    timeline.append(list);
  }
  const lineups = match.details?.lineups ?? [];
  const formations = panel('Escalações', 'escalacoes', lineups);
  if (lineups.length) {
    const columns = element('div', undefined, 'lineup-grid');
    for (const lineup of lineups) {
      const column = element('div',undefined,'lineup-card');
      const clubHeader=element('div',undefined,'lineup-header');
      const team = [match.home,match.away].find(t=>t.id===lineup.team?.id)??lineup.team;
      const imgUrl=team?.name ? crest(team.name)??(Number.isInteger(team.id)?'https://media.api-sports.io/football/teams/'+team.id+'.png':null) : null;
      if(imgUrl){const img=element('img');img.alt='';img.width=40;img.height=40;img.addEventListener('error',()=>img.remove(),{once:true});img.src=imgUrl;clubHeader.append(img);}
      clubHeader.append(element('h4',team?.name??'Equipe'),element('span',lineup.formation??'','formation-badge'));column.append(clubHeader);
      if (lineup.coach?.name) column.append(element('p', 'Técnico: ' + lineup.coach.name, 'muted'));
      for (const [title, players] of [['Titulares', lineup.startXI], ['Reservas', lineup.substitutes]]) {
        const group=element('details');group.open=title==='Titulares';group.append(element('summary',title));
        const list = element('ul');
        for (const { player } of players ?? []) {
          if (player?.name) list.append(element('li', [player.number, player.name].filter((value) => value != null).join(' · ')));
        }
        if (!list.childElementCount) list.append(element('li', 'Sem informações'));
        group.append(list);column.append(group);
      }
      columns.append(column);
    }
    formations.append(columns);
  }
  const stats = match.details?.statistics ?? [];
  const statistics = panel('Estatísticas', 'estatisticas', stats);
  if (stats.length) {
    const table = element('table');
    table.setAttribute('aria-label', 'Estatísticas da partida por equipe');
    const heading = table.createTHead().insertRow();
    const teams = stats.map((team) => new Map((team.statistics ?? []).map((stat) => [stat.type, stat.value])));
    for (const name of ['Indicador', ...stats.map((entry) => entry.team?.name ?? 'Equipe')]) {
      const header = element('th', name);
      header.scope = 'col';
      heading.append(header);
    }
    const tbody = table.createTBody();
    for (const type of new Set(teams.flatMap((team) => [...team.keys()]))) {
      const row = tbody.insertRow();
      const label = element('th', labels[type] ?? type);
      label.scope = 'row';
      row.append(label, ...teams.map((team) => element('td', team.get(type) ?? '—')));
    }
    const overflow = element('div', undefined, 'table-wrap');
    overflow.append(table);
    statistics.append(overflow);
  }
  return coverage;
}

function renderDetail() {
  const section = get('match-detail');
  const back = element('a', 'Voltar à classificação', 'back');
  back.href = '/#classificacao';
  const match = snapshot.matches.find((item) => String(item.id) === matchId);
  const heading = element('h2', match ? 'Resumo da partida' : 'Partida indisponível');
  heading.id = 'match-title';
  section.replaceChildren(back, heading);
  if (!match) {
    section.append(element('p', 'Consulte a lista de jogos da temporada carregada.', 'empty'));
    return;
  }
  document.title = match.home.name + ' × ' + match.away.name + ' | Arquibancada Digital';
  const card = element('div', undefined, 'detail-card');
  const details = element('dl');
  const facts = [
    ['Situação', formatStatus(match)], ['Data e hora de Brasília', date.format(new Date(match.kickoff))],
    ['Rodada', match.roundLabel], ['Estádio', match.venue || 'A confirmar'],
  ];
  for (const [label, value] of facts) details.append(element('dt', label), element('dd', value));
  card.append(scoreLine(match), details);
  section.append(card, renderCoverage(match));
}

async function readSnapshot(path) {
  const response = await fetch(path, { cache:'no-store', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Não foi possível carregar o retrato esportivo.');
  const value = await response.json();
  if (!Array.isArray(value.matches) || !Array.isArray(value.standings)) throw new Error('Formato de dados inesperado.');
  return normalizeClubNames(value);
}

async function refresh(received) {
  if (updating) {
    if(received)setTimeout(()=>refresh(received),200);
    return;
  }
  if(!received && snapshot && document.hidden)return;
  updating = true;
  const feed = get('feed');
  try {
    const data = received??await readSnapshot('/snapshot-2026.json');
    if(snapshot&&Date.parse(data.generatedAt)<Date.parse(snapshot.generatedAt))return;
    if(data.season!==2026||data.source!=='api-football')throw new Error('Dados oficiais de 2026 indisponíveis.');
    const age = Date.now() - Date.parse(data.generatedAt);
    if(data.matches.some(m=>m.status==='live')&&age>=75_000)retryRefresh();
    const stale = String(age > 15 * 60_000);
    const changed = snapshot?.generatedAt !== data.generatedAt || snapshot?.source !== data.source || feed.dataset.stale !== stale;
    const message = 'Temporada ' + data.season + ' · Placares consultados em ' + date.format(new Date(data.generatedAt)) + (data.standingsUpdatedAt ? ' · Tabela oficial em ' + date.format(new Date(data.standingsUpdatedAt)) : '') + (stale === 'true' && data.matches.some((match) => match.status === 'live') ? ' · Atualização pendente' : '');
    feed.dataset.stale = stale;
    if (feed.textContent !== message) feed.textContent = message;
    snapshot = data;
    if (!changed) return;
    get('match-detail').hidden = !matchId;
    get('dashboard').hidden = !!matchId;
    overview(data);
    const before=positions(get("standings"));
    const currentView=renderStandings(data);
    setStandingsSnapshot(currentView);
    slide(get("standings"),before);
    notifyPositionChanges(displayedStandings,currentView);
    displayedStandings=currentView;
    if (matchId) renderDetail();
  } catch {
    if (snapshot?.source === 'api-football' && feed.dataset.stale !== 'true') {
      feed.dataset.stale = 'true';
      overview(snapshot);
      if (matchId) renderDetail();
    }
    feed.textContent = snapshot?.source === 'api-football'
      ? 'Atualização indisponível · Última importação em ' + date.format(new Date(snapshot.generatedAt))
      : 'A central está indisponível. A página tentará novamente.';
  } finally {
    updating = false;
  }
}

let retryTimer,lastRetry=0;
function retryRefresh(){
 if(retryTimer||Date.now()-lastRetry<50000)return;
 retryTimer=setTimeout(()=>{retryTimer=null;lastRetry=Date.now();refresh()},10_000);
}
const refreshButton=element('button','Atualizar placares','update-live');
refreshButton.type='button';
const refreshStatus=element('span',undefined,'muted');
refreshStatus.setAttribute('role','status');
const refreshControls=element('div',undefined,'section-head');
refreshControls.append(refreshButton,refreshStatus);
get('feed').after(refreshControls);
let statusReset;
refreshButton.addEventListener('click',async()=>{
  clearTimeout(statusReset);
  refreshButton.disabled=true;
  refreshStatus.textContent='Buscando os dez placares…';
  const before=Date.parse(snapshot?.generatedAt??'')||0;
  try {
    const response=await fetch('/api/atualizar-placares',{method:'POST',signal:AbortSignal.timeout(30000)});
    let data;
    try{data=await response.json()}catch{throw Error('O Worker ainda não publicou a rota de atualização.');}
    if(response.status===429){
      refreshStatus.textContent='Já existe uma coleta compartilhada. Conferindo os placares…';
      for(let attempt=0;attempt<3;attempt++){
        if(attempt)await new Promise(resolve=>setTimeout(resolve,5000));
        const current=await readSnapshot('/snapshot-2026.json');
        const timestamp=Date.parse(current.generatedAt);
        if(current.season===2026&&(timestamp>before||Date.now()-timestamp<60_000)){
          await refresh(current);
          refreshStatus.textContent=timestamp>before?'Placares atualizados pela coleta compartilhada.':'Os placares já foram consultados neste minuto.';
          return;
        }
      }
      throw Error('Ainda não chegaram novos placares. A atualização automática continua.');
    }
    if(!response.ok)throw Error(data.error??'Não foi possível atualizar os placares.');
    if(data.season!==2026||data.matches?.filter(match=>String(match.round)==='38').length!==10)throw Error('A API devolveu uma rodada incompleta.');
    await refresh(data);
    refreshStatus.textContent='Dez placares atualizados.';
  } catch (error) {
    refreshStatus.textContent=error.message;
  } finally {
    refreshButton.disabled=false;
    statusReset=setTimeout(()=>{refreshStatus.textContent='';},8000);
  }
});

await refresh();
setInterval(refresh, 60_000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
