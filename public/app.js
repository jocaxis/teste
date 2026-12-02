import { overview,positions,slide } from './arena.mjs';
const get = (id) => document.getElementById(id);
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const clock = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const order = new Intl.Collator('pt-BR', { numeric: true });
const statusText = { live: 'Em jogo', scheduled: 'A iniciar', finished: 'Encerrado', other: 'Alterado' };
const filters = ['round', 'team', 'status'].map(get);
const matchId = new URLSearchParams(location.search).get('jogo');
const pageSize = 8;
let snapshot;
let page = 0;
let updating = false;

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function fillSelect(select, choices, firstLabel) {
  const previous = select.value;
  select.replaceChildren(new Option(firstLabel, ''), ...choices.map(([value, label]) => new Option(label, value)));
  select.value = choices.some(([value]) => String(value) === previous) ? previous : '';
}

function setupFilters(matches) {
  const rounds = [...new Map(matches.map((match) => [match.round, match.roundLabel]))];
  const teams = [...new Map(matches.flatMap((match) => [match.home, match.away]).map((team) => [team.id, team.name]))];
  fillSelect(get('round'), rounds.sort(([a], [b]) => order.compare(a, b)), 'Todas');
  fillSelect(get('team'), teams.sort(([, a], [, b]) => order.compare(a, b)), 'Todos');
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

function gameCard(match) {
  const card = element('a', undefined, 'game');
  card.href = '/?' + new URLSearchParams({ jogo: String(match.id) });
  card.dataset.status = get('feed').dataset.stale === 'true' ? 'other' : match.status;
  const meta = element('div', undefined, 'game-meta');
  meta.append(element('span', match.roundLabel), element('span', formatStatus(match), 'game-state'), element('span', clock.format(new Date(match.kickoff))));
  card.append(meta, scoreLine(match), element('div', date.format(new Date(match.kickoff)) + (match.venue ? ' · ' + match.venue : ''), 'game-venue'));
  return card;
}

function renderGames() {
  const [round, team, status] = filters.map((select) => select.value);
  const now = Date.now();
  const matches = snapshot.matches.filter((match) =>
    (!round || match.round === round) &&
    (!team || String(match.home.id) === team || String(match.away.id) === team) &&
    (!status || match.status === status));
  matches.sort((a, b) =>
    Number(b.status === 'live') - Number(a.status === 'live') ||
    Math.abs(Date.parse(a.kickoff) - now) - Math.abs(Date.parse(b.kickoff) - now));
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  page = Math.min(page, pages - 1);
  get('match-count').textContent = matches.length === 1 ? '1 partida' : matches.length + ' partidas';
  const cards = matches.slice(page * pageSize, (page + 1) * pageSize).map(gameCard);
  get('games-list').replaceChildren(...(cards.length ? cards : [element('p', 'Nenhuma partida para os filtros selecionados.', 'empty')]));
  get('pager').hidden = pages < 2;
  get('page-number').textContent = (page + 1) + ' de ' + pages;
  get('previous').disabled = page === 0;
  get('next').disabled = page >= pages - 1;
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
 return [full?draw:'—',full?loss:'—',full?gf:'—',full?ga:'—',row.goalDiff,coverY?yellow:'—',coverR?red:'—',coverY+'/'+coverR+' de '+row.played];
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
  const labels = [['Pos.', 'Posição'], ['Clube', 'Clube'], ['Pts', 'Pontos'], ['J', 'Jogos'], ['V', 'Vitórias'], ['E','Empates'],['D','Derrotas'],['GP','Gols pró'],['GC','Gols contra'],['SG','Saldo de gols'],['CA*','Cartões amarelos importados'],['CV*','Cartões vermelhos importados'],['Cob.','Jogos com dados de cartões']];
  for (const [short, full] of labels) {
    const cell = element('th', short);
    cell.scope = 'col';
    cell.setAttribute('aria-label', full);
    heading.append(cell);
  }
  const body = table.createTBody();
  for (const row of [...rows].sort((a, b) => a.rank - b.rank)) {
    const tr = body.insertRow();
    const name = element('th', row.team.name);
    name.scope = 'row';
    tr.append(element('td', row.rank), name, element('td', row.points, 'points'), element('td', row.played), element('td', row.wins), ...clubStats(row).map(v=>element('td',v))); 
  }
  container.replaceChildren(table,element('small','* Cartões somados apenas nas partidas com estatística disponível. Cobertura: jogos com amarelos/vermelhos informados.'));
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
  if (!match.details) {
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
  const events = match.details.events ?? [];
  const timeline = panel('Lances', 'lances', events);
  if (events.length) {
    const list = element('ol', undefined, 'events');
    for (const event of [...events].sort((a, b) => (a.time?.elapsed ?? 0) - (b.time?.elapsed ?? 0) || (a.time?.extra ?? 0) - (b.time?.extra ?? 0))) {
      const time = event.time ?? {};
      const minute = time.elapsed == null ? '—' : String(time.elapsed) + (time.extra ? '+' + time.extra : '') + '′';
      const item = element('li');
      const description = [labels[event.detail] ?? event.detail ?? labels[event.type] ?? event.type, event.team?.name, event.player?.name, event.assist?.name].filter(Boolean).join(' · ');
      item.append(element('strong', minute), element('span', description));
      list.append(item);
    }
    timeline.append(list);
  }
  const lineups = match.details.lineups ?? [];
  const formations = panel('Escalações', 'escalacoes', lineups);
  if (lineups.length) {
    const columns = element('div', undefined, 'lineup-grid');
    for (const lineup of lineups) {
      const column = element('div');
      column.append(element('h4', [lineup.team?.name, lineup.formation].filter(Boolean).join(' · ')));
      if (lineup.coach?.name) column.append(element('p', 'Técnico: ' + lineup.coach.name, 'muted'));
      for (const [title, players] of [['Titulares', lineup.startXI], ['Reservas', lineup.substitutes]]) {
        column.append(element('strong', title));
        const list = element('ul');
        for (const { player } of players ?? []) {
          if (player?.name) list.append(element('li', [player.number, player.name].filter((value) => value != null).join(' · ')));
        }
        if (!list.childElementCount) list.append(element('li', 'Sem informações'));
        column.append(list);
      }
      columns.append(column);
    }
    formations.append(columns);
  }
  const stats = match.details.statistics ?? [];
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
  const back = element('a', 'Voltar aos jogos', 'back');
  back.href = '/#jogos';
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
  return value;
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
    snapshot = data;
    if (!changed) return;
    get('match-detail').hidden = !matchId;
    get('dashboard').hidden = !!matchId;
    setupFilters(data.matches);
    overview(data);
    const before=positions(get("standings"));
    renderStandings(data.standings);
    slide(get("standings"),before);
    renderGames();
    if (matchId) renderDetail();
  } catch {
    if (snapshot?.source === 'api-football' && feed.dataset.stale !== 'true') {
      feed.dataset.stale = 'true';
      renderGames();
      if (matchId) renderDetail();
    }
    feed.textContent = snapshot?.source === 'api-football'
      ? 'Atualização indisponível · Última importação em ' + date.format(new Date(snapshot.generatedAt))
      : 'A central está indisponível. A página tentará novamente.';
  } finally {
    updating = false;
  }
}

for (const filter of filters) filter.addEventListener('change', () => { page = 0; renderGames(); });
get('filters').addEventListener('submit', (event) => event.preventDefault());
get('previous').addEventListener('click', () => { page--; renderGames(); });
get('next').addEventListener('click', () => { page++; renderGames(); });
await refresh();
setInterval(refresh, 60_000);
