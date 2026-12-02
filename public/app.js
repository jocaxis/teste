import {normalizeClubNames} from './competition.mjs';
import {crest,formOf,relegated,matchEvents} from './competition.mjs';
import { overview,positions,slide } from './arena.mjs';
const get = (id) => document.getElementById(id);
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const statusText = { live: 'Em jogo', scheduled: 'A iniciar', finished: 'Encerrado', other: 'Alterado' };
const matchId = new URLSearchParams(location.search).get('jogo');
let snapshot;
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
      previous?.season !== data.season || previous?.source !== data.source ||
      data.source === 'demo') return;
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

function clubStats(row){
 const games=snapshot.matches.filter(g=>g.status==='finished' && (g.home.id===row.team.id||g.away.id===row.team.id));
 let gf=0,ga=0,draw=0,loss=0,yellow=0,red=0,coverY=0,coverR=0;
 for(const g of games){const home=g.home.id===row.team.id;const a=home?g.homeGoals:g.awayGoals,b=home?g.awayGoals:g.homeGoals;
 if(a!=null&&b!=null){gf+=a;ga+=b;draw+=Number(a===b);loss+=Number(a<b)}
 const stat=g.details?.statistics?.find(t=>t.team?.id===row.team.id)?.statistics??[];
 for(const [kind,isYellow] of [['Yellow Cards',true],['Red Cards',false]]){const item=stat.find(v=>v.type===kind);if(!item||item.value==null)continue;if(isYellow){yellow+=Number(item.value);coverY++}else{red+=Number(item.value);coverR++}}
 }
 const full=games.length===row.played;
 return [full?draw:'—',full?loss:'—',full?gf:'—',full?ga:'—',row.goalDiff,coverY?yellow:'—',coverR?red:'—'];
}
function renderStandings(rows) {
  const container = get('standings');
  if (!rows.length) {
    container.replaceChildren(element('p', 'Classificação indisponível.', 'empty'));
    return;
  }
  const table = element('table');
  table.setAttribute('aria-label', 'Classificação do Brasileirão Série A');
  const heading = table.createTHead().insertRow();
  const labels = [['Pos.', 'Posição'], ['Clube', 'Clube'], ['Pts', 'Pontos'], ['J', 'Jogos'], ['V', 'Vitórias'], ['E','Empates'],['D','Derrotas'],['GP','Gols pró'],['GC','Gols contra'],['SG','Saldo de gols'],['CA*','Cartões amarelos importados'],['CV*','Cartões vermelhos importados'],['Forma','Últimos cinco jogos']];
  for (const [short, full] of labels) {
    const cell = element('th', short);
    cell.scope = 'col';
    cell.setAttribute('aria-label', full);
    heading.append(cell);
  }
  const body = table.createTBody();
  const down=relegated(snapshot);
  for (const row of [...rows].sort((a, b) => a.rank - b.rank)) {
    const tr = body.insertRow();
    const name = element('th');
    const club = element('span',undefined,'club-cell');
    const url=crest(row.team.name);
    if(url){const badge=element('img');badge.src=url;badge.alt='';badge.width=23;badge.height=23;club.append(badge)}
    club.append(element('span',row.team.name));name.append(club);
    if(down.has(row.team.id))name.append(element('small','Matematicamente rebaixado','relegated'));
    const form=element('td');const badges=element('div',undefined,'form-five');
    for(const result of formOf(row.team.id,snapshot.matches)){const chip=element('abbr',result,'form-'+result);chip.title={V:'Vitória',E:'Empate',D:'Derrota'}[result];chip.setAttribute('aria-label',chip.title);badges.append(chip)}
    if(!badges.childElementCount)badges.textContent='—';
    form.append(badges);
    name.scope = 'row';
    tr.append(element('td', row.rank), name, element('td', row.points, 'points'), element('td', row.played), element('td', row.wins), ...clubStats(row).map(v=>element('td',v)),form); 
  }
  container.replaceChildren(table,element('small','* Cartões somados apenas nas partidas com estatística disponível. V: vitória · E: empate · D: derrota (mais recente à direita). Escudos: FootyLogos.'));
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
  const response = await fetch(path, { signal: AbortSignal.timeout(8000) });
  if (response.status === 404 && path === '/snapshot.json') return null;
  if (!response.ok) throw new Error('Não foi possível carregar o retrato esportivo.');
  const value = await response.json();
  if (!Array.isArray(value.matches) || !Array.isArray(value.standings)) throw new Error('Formato de dados inesperado.');
  return normalizeClubNames(value);
}

async function refresh() {
  if (updating) return;
  updating = true;
  const feed = get('feed');
  try {
    const incoming = await readSnapshot('/snapshot.json');
    if (incoming?.source !== 'api-football' && snapshot?.source === 'api-football') {
      throw new Error('A fonte deixou de responder.');
    }
    const data = incoming ?? snapshot ?? await readSnapshot('/demo.json');
    const live = data.source === 'api-football';
    const age = Date.now() - Date.parse(data.generatedAt);
    const stale = String(live && age > 15 * 60_000);
    const changed = snapshot?.generatedAt !== data.generatedAt || snapshot?.source !== data.source || feed.dataset.stale !== stale;
    const message = live
      ? 'Fonte API-Football · Temporada ' + data.season + ' · Importado em ' + date.format(new Date(data.generatedAt)) + (stale === 'true' && data.matches.some((match) => match.status === 'live') ? ' · Atualização pendente' : '')
      : 'Modo demonstração · Clubes, partidas e placares fictícios';
    feed.dataset.demo = String(!live);
    feed.dataset.stale = stale;
    if (feed.textContent !== message) feed.textContent = message;
    const previous = snapshot;
    snapshot = data;
    if (!changed) return;
    get('match-detail').hidden = !matchId;
    get('dashboard').hidden = !!matchId;
    overview(data);
    const before=positions(get("standings"));
    renderStandings(data.standings);
    slide(get("standings"),before);
    notifyPositionChanges(previous,data);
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

await refresh();
setInterval(refresh, 60_000);
