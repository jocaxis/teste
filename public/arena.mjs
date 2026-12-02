import {roundGames,matchEvents,eventKeys} from './competition.mjs';
const $=id=>document.getElementById(id);
function node(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n}
const root=document.documentElement;
root.dataset.theme=localStorage.getItem('arena-theme')||'dark';
root.classList.toggle('compact',localStorage.getItem('arena-compact')==='1');
const header=document.querySelector('header');
header.innerHTML='<div class="wrap mast"><a class="wordmark" href="/"><img src="/logo.png" alt="Arquibancada Digital"></a><div class="tools"><span id="online">Online · —</span><select id="accent" aria-label="Cor de destaque"><option value="emerald">Esmeralda</option><option value="blue">Azul</option><option value="gold">Âmbar</option></select><button id="theme"></button><button id="density">Compacto</button><button id="full">Tela cheia</button></div></div><div class="wrap"><nav class="sections"><a href="/#classificacao">Classificação</a><a href="/#eventos">Eventos</a><a href="/simulador">Simulador</a><a href="/#resumo">Estatísticas</a><a href="/palpites">Palpites</a></nav><div class="ticker" id="ticker" aria-label="Placares da rodada"></div></div>';
const accent=document.getElementById('accent');
accent.value=localStorage.getItem('arena-accent')||'emerald';
root.dataset.accent=accent.value;
accent.onchange=()=>{root.dataset.accent=accent.value;localStorage.setItem('arena-accent',accent.value)};
function controls(){ $('theme').textContent=root.dataset.theme==='light'?'Tema escuro':'Tema claro';$('density').setAttribute('aria-pressed',String(root.classList.contains('compact')))}
controls();
$('theme').onclick=()=>{root.dataset.theme=root.dataset.theme==='light'?'dark':'light';localStorage.setItem('arena-theme',root.dataset.theme);controls()};
$('density').onclick=()=>{root.classList.toggle('compact');localStorage.setItem('arena-compact',root.classList.contains('compact')?'1':'0');controls()};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await root.requestFullscreen()}catch{$('full').textContent='Indisponível'}};
document.addEventListener('fullscreenchange',()=>$('full').textContent=document.fullscreenElement?'Sair da tela cheia':'Tela cheia');
async function presence(){if(document.hidden)return;try{let token=localStorage.getItem('arena-session');if(!token){token=crypto.randomUUID();localStorage.setItem('arena-session',token)}const r=await fetch('/presence',{method:'POST',headers:{'X-Session':token}});if(r.ok)$('online').textContent='● '+(await r.json()).online+' online'}catch{}}
presence();setInterval(presence,60000);
let previous=new Map();
export function strip(games,scenario){
 const cards=games.map(g=>{
 const card=node('a',null,'tick');card.href='/?jogo='+g.id;
 const score=scenario?scenario.get(g.id):[g.homeGoals,g.awayGoals];
 const label=scenario?'SIMULAÇÃO':({live:'EM JOGO',finished:'ENCERRADO',scheduled:'A INICIAR'})[g.status]||'PARTIDA';
 card.append(node('small',label));
 for(const [i,t] of [g.home,g.away].entries()){const line=node('div');line.append(node('span',t.name),node('b',score?.[i]??'–'));card.append(line)}
 const old=previous.get(g.id);
 if(old&&score&&score.some((v,i)=>v!=null&&old[i]!=null&&v>old[i]))card.classList.add('goal');
 previous.set(g.id,score?.slice());return card});
 $('ticker').replaceChildren(...cards);
}
function panel(parent,title,id){const p=node('section',null,'arena-panel');if(id)p.id=id;p.append(node('h2',title));parent.append(p);return p}
export function overview(data){
 const games=roundGames(data.matches);
 const round=games.find(g=>g.status==='live')?.round??games[0]?.round??'—';
 strip(games);
 if(!$('rail-left'))return;
 const left=$('rail-left'),right=$('rail-right');left.replaceChildren();right.replaceChildren();
 const rows=[...data.standings].sort((a,b)=>a.rank-b.rank);
 const ended=data.source!=='demo'&&data.matches.length===380&&data.matches.every(g=>g.status==='finished');
 const risk=panel(left,ended?'Rebaixados':'Zona de queda');
 for(const r of rows.filter(r=>r.rank>=17)){const line=node('p',null,'metric');line.append(node('span',r.team.name),node('b',r.points+' pts'));risk.append(line)}
 const title=panel(left,ended?'Campeão':'Disputa pelo título');if(ended)risk.append(node('small','Z4 confirmado · rodada encerrada'));if(rows[0])title.append(node('strong',rows[0].team.name,'winner'),node('p',rows[0].points+' pontos · 1º lugar'));
 const summary=panel(left,'Resumo da rodada','resumo');
 for(const [name,val] of [['Gols marcados',games.reduce((n,g)=>n+(g.homeGoals??0)+(g.awayGoals??0),0)],['Partidas encerradas',games.filter(g=>g.status==='finished').length]])summary.append(node('p',name),node('strong',val,'winner'));
 renderEventCards(right,games,data.season);
 const pred=panel(right,'Palpites da rodada','palpites');pred.append(node('p','Simule os resultados e dispute o pódio.'));
 const link=node('a','Preencher placares e ver pódio','back');link.href='/palpites';pred.append(link);
 const ad=panel(right,'Publicidade');ad.classList.add('ad');ad.append(node('p','Espaço para patrocinadores'));
 if($('round-label'))$('round-label').textContent='Rodada '+round+' / '+(data.season??'Demonstração');
}
export function positions(container){return new Map([...container.querySelectorAll('tbody tr')].map(tr=>[tr.cells[1]?.textContent,tr.getBoundingClientRect().top]))}
export function slide(container,before){if(!before.size||matchMedia('(prefers-reduced-motion: reduce)').matches)return;for(const tr of container.querySelectorAll('tbody tr')){const y=before.get(tr.cells[1]?.textContent);const dy=y-tr.getBoundingClientRect().top;if(Number.isFinite(dy)&&dy)tr.animate([{transform:'translateY('+dy+'px)'},{transform:'none'}],{duration:280})}}
const seenGames=new Map();
let observedSeason;
const eventName=e=>({'Yellow Card':'Cartão amarelo','Red Card':'Cartão vermelho','Second Yellow card':'Segundo amarelo','Own Goal':'Gol contra','Missed Penalty':'Pênalti perdido'})[e.detail]??({Goal:'Gol',Card:'Cartão',subst:'Substituição',Var:'VAR'})[e.type]??e.detail??'Novo lance';
function renderEventCards(parent,games,season){
 if(season!==observedSeason){seenGames.clear();observedSeason=season}
 const panelNode=panel(parent,'Últimos eventos','eventos');
 const alerts=[];
 if(!games.length)panelNode.append(node('p','Nenhum jogo disponível.'));
 for(const g of games){
  const entries=eventKeys(matchEvents(g));
  const previous=seenGames.get(g.id);
  const keys=new Set(entries.map(({key})=>key));
  const fresh=previous?entries.filter(({key})=>!previous.keys.has(key)):[];
  const score=[g.homeGoals,g.awayGoals];
  const scoreChanged=previous&&score.every(Number.isInteger)&&previous.score.every(Number.isInteger)&&score.some((v,i)=>v!==previous.score[i]);
  const notice=fresh.length?fresh.map(({event})=>eventName(event)).join(' · '):scoreChanged?'Placar atualizado':'';
  seenGames.set(g.id,{keys,score});
  const a=node('a',null,'event-card');a.href='/?jogo='+g.id;
  const scoreText=(score[0]??'–')+' × '+(score[1]??'–');
  a.append(node('small',g.status==='live'&&$('feed')?.dataset.stale==='true'?'Atualização pendente':g.statusLabel??({finished:'Encerrado',live:'Em jogo',scheduled:'A iniciar'})[g.status]??'Partida'),node('b',g.home.name+' × '+g.away.name),node('strong',scoreText));
  const recent=entries.slice().sort((x,y)=>(y.event.time?.elapsed??-1)-(x.event.time?.elapsed??-1)||(y.event.time?.extra??0)-(x.event.time?.extra??0))[0]?.event;
  if(recent){const minute=recent.time?.elapsed;const extra=recent.time?.extra; a.append(node('span',[minute!=null?minute+(extra?'+'+extra:'')+'′':'',eventName(recent),recent.player?.name].filter(Boolean).join(' · ')))}
  if(notice){a.classList.add('event-new');a.append(node('small','Novo · '+notice,'event-notice'));alerts.push(g.home.name+' × '+g.away.name+' · '+notice)}
  panelNode.append(a);
 }
 const live=$('event-announcement');if(live)live.textContent=alerts.join('. ');
}

