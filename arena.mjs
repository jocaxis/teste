import {roundGames,matchEvents,eventKeys,relegated,crest} from './competition.mjs';
const $=id=>document.getElementById(id);
function node(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n}

const shapes={
 theme:{dark:'M19 14a7.5 7.5 0 0 1-9-9 8 8 0 1 0 9 9Z',light:'M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'},
 full:{expand:'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4',contract:'M4 8h4V4m12 4h-4V4M8 20v-4H4m12 4v-4h4'},
 accent:'M12 3 3 12l9 9 9-9-9-9Z',density:'M5 7h14M5 12h14M5 17h14',
};
function controlIcon(id){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [key,value] of Object.entries({viewBox:'0 0 24 24',width:'19',height:'19',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(key,value);
 const path=document.createElementNS(svg.namespaceURI,'path');
 path.setAttribute('d',id==='theme'?shapes.theme[root.dataset.theme==='light'?'light':'dark']:id==='full'?shapes.full[document.fullscreenElement?'contract':'expand']:shapes[id]);
 svg.append(path);return svg;
}
const rotations=new Map();
function mountRotation(track,cards,direction){
 const state=rotations.get(direction)??{pins:new Set(),order:[]};
 state.track=track;rotations.set(direction,state);
 const previous=new Map(state.order.map((key,i)=>[key,i]));
 const priority=card=>direction==='vertical'?(state.pins.has(card.href)?2:card.dataset.live==='true'?1:0):0;
 cards.sort((a,b)=>priority(b)-priority(a)||(previous.get(a.href)??Infinity)-(previous.get(b.href)??Infinity));
 state.order=cards.map(card=>card.href);
 const slots=cards.map(card=>{
  const slot=node('div',null,'rotation-slot');
  slot.dataset.key=card.href;
  slot.dataset.live=card.dataset.live??'false';
  const button=node('button',null,'pin-game');button.type='button';
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [key,value] of Object.entries({viewBox:'0 0 24 24',width:'14',height:'14',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(key,value);
  const pin=document.createElementNS(svg.namespaceURI,'path');
  pin.setAttribute('d','M12 17v5m-5-5h10a1 1 0 0 0 .7-1.7L16 13V6l1-1V3H7v2l1 1v7l-1.7 2.3A1 1 0 0 0 7 17Z');
  svg.append(pin);button.append(svg);
  const label=card.querySelectorAll('.score-team');
  const teams=[...label].map(team=>team.textContent.trim()).join(' × ');
  function showPin(){
   const pinned=state.pins.has(card.href);button.setAttribute('aria-pressed',String(pinned));
   const action=pinned?'Desafixar':'Fixar';
   button.setAttribute('aria-label',action+' '+teams);button.title=action;
  }
  button.onclick=()=>{
   const wasPinned=state.pins.has(card.href);
   if(wasPinned)state.pins.delete(card.href);else state.pins.add(card.href);
   if(direction==='vertical'){
    const focused=document.activeElement===button;
    if(wasPinned){
     const firstFree=[...track.children].find(item=>item!==slot&&!state.pins.has(item.dataset.key)&&(slot.dataset.live==='true'||item.dataset.live!=='true'));
     track.insertBefore(slot,firstFree??null);
    }else track.prepend(slot);
    state.order=[...track.children].map(item=>item.dataset.key);
    if(focused)button.focus({preventScroll:true});
   }
   showPin();
  };
  showPin();slot.append(card,button);return slot;
 });
 track.replaceChildren(...slots);
}
function rotate(state,direction){
 const host=state.track;
 if(!host?.isConnected||document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const rect=host.getBoundingClientRect();
 if(rect.bottom<=0||rect.top>=window.innerHeight)return;
 const current=[...host.children];
 const fixed=slot=>state.pins.has(slot.dataset.key)||(direction==='vertical'&&slot.dataset.live==='true')||slot.contains(document.activeElement)||slot.matches(':hover');
 const movable=current.filter(slot=>!fixed(slot));
 if(movable.length<2)return;
 const before=new Map(current.map(slot=>[slot,slot.getBoundingClientRect()]));
 if(direction==='vertical')movable.unshift(movable.pop());else movable.push(movable.shift());
 let index=0;
 const anchors=current.map(slot=>fixed(slot)?null:document.createComment('posição'));
 anchors.forEach((anchor,i)=>{if(anchor)current[i].before(anchor)});
 for(const slot of movable)slot.remove();
 for(const anchor of anchors)if(anchor)anchor.replaceWith(movable[index++]);
 const next=[...host.children];
 state.order=next.map(slot=>slot.dataset.key);
 for(const slot of movable){
  const old=before.get(slot),now=slot.getBoundingClientRect();
  const dx=old.left-now.left,dy=old.top-now.top;
  slot.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],{duration:400,easing:'ease-out'});
 }
}
setInterval(()=>{for(const [direction,state] of rotations)rotate(state,direction)},4800);

const root=document.documentElement;
root.dataset.theme=localStorage.getItem('arena-theme')||'dark';
root.classList.toggle('compact',localStorage.getItem('arena-compact')==='1');
const header=document.querySelector('header');
header.innerHTML='<div class="wrap mast"><a class="wordmark" href="/"><span class="arena-wordmark">Arquibancada<b> Digital</b></span></a><div class="tools"><span id="online">Online · —</span><div class="accent-picker"><button id="accent" type="button" aria-haspopup="menu" aria-controls="accent-options" aria-expanded="false"></button><div class="accent-options" id="accent-options" role="menu" aria-label="Cor de destaque" hidden></div></div><button id="theme"></button><button id="density">Compacto</button><button id="full">Tela cheia</button></div></div><div class="wrap"><nav class="sections"><a href="/#classificacao">Classificação</a><a href="/simulador">Simulador</a><a href="/palpites">Palpites</a></nav><div class="ticker" id="ticker" aria-label="Placares da rodada"></div></div>';
// Load Inter after the initial paint; system fonts are available immediately.
const loadFont=()=>{
 const style=document.createElement('link');style.rel='stylesheet';
 style.href='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap';
 document.head.append(style);
};
requestAnimationFrame(()=>requestAnimationFrame(loadFont));
const manualButton=node('button','Atualizar placares','update-live');
manualButton.type='button';
const refreshStatus=node('span',null,'visually-hidden');
refreshStatus.setAttribute('role','status');
header.querySelector('.sections').append(manualButton,refreshStatus);
manualButton.onclick=async()=>{
 manualButton.disabled=true;manualButton.textContent='Atualizando…';
 refreshStatus.textContent='';
 try{
  const response=await fetch('/api/atualizar-placares',{method:'POST',signal:AbortSignal.timeout(30000)});
  const data=await response.json();
  if(!response.ok){
   if(response.status===429)setTimeout(()=>window.dispatchEvent(new Event('arena:buscar-placares')),6500);
   throw Error(data.error??'Falha na coleta.');
  }
  if(data.season!==2026||data.matches.filter(g=>g.round==='38').length!==10)throw Error('A rodada retornou incompleta.');
  window.dispatchEvent(new CustomEvent('arena:placares',{detail:data}));
  refreshStatus.textContent='Os dez placares foram atualizados.';
  manualButton.textContent='Placares atualizados';
 }catch(error){
  refreshStatus.textContent=error.message;manualButton.title=error.message;
  manualButton.textContent=error.message;
 }finally{
  setTimeout(()=>{manualButton.textContent='Atualizar placares';manualButton.disabled=false;},3500);
 }
};
const accent=$('accent');
const popup=$('accent-options');
const themes={emerald:['Esmeralda','#35d997'],blue:['Azul','#5dc7ff'],gold:['Âmbar','#ffc45e']};
function iconButton(button,icon,label){
 button.replaceChildren(controlIcon(button.id,icon));
 button.firstChild.setAttribute('aria-hidden','true');
 button.setAttribute('aria-label',label);button.title=label;
}
function setAccent(key){
 root.dataset.accent=key;
 iconButton(accent,'◈',themes[key][0]);
 accent.setAttribute('aria-label','Cor de destaque: '+themes[key][0]);
 for(const item of popup.children)item.setAttribute('aria-checked',String(item.dataset.value===key));
}
function menu(open,focus){
 popup.hidden=!open;accent.setAttribute('aria-expanded',String(open));
 if(open&&focus)(popup.querySelector('[aria-checked="true"]')??popup.firstElementChild).focus();
 if(!open&&focus)accent.focus();
}
for(const [key,[label]] of Object.entries(themes)){
 const option=node('button',label,'accent-option');option.type='button';option.dataset.value=key;
 option.setAttribute('role','menuitemradio');
 option.onclick=()=>{setAccent(key);localStorage.setItem('arena-accent',key);menu(false,true)};
 popup.append(option);
}
const savedAccent=localStorage.getItem('arena-accent');
setAccent(Object.hasOwn(themes,savedAccent)?savedAccent:'emerald');
accent.onclick=()=>menu(popup.hidden,true);
accent.onkeydown=e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();menu(true,true)}};
popup.onkeydown=e=>{
 if(e.key==='Escape'){menu(false,true);return}
 if(e.key==='Tab'){menu(false,true);return}
 const options=[...popup.children],index=options.indexOf(document.activeElement);
 const next={ArrowDown:(index+1)%options.length,ArrowUp:(index+options.length-1)%options.length,Home:0,End:options.length-1}[e.key];
 if(next!=null){e.preventDefault();options[next].focus()}
};
document.addEventListener('click',e=>{if(!accent.parentElement.contains(e.target))menu(false,false)});
function controls(){
 const light=root.dataset.theme==='light';
 iconButton($('theme'),light?'☾':'☀',light?'Tema escuro':'Tema claro');
 iconButton($('density'),'≡','Modo compacto');
 $('density').setAttribute('aria-pressed',String(root.classList.contains('compact')));
 iconButton($('full'),document.fullscreenElement?'⊡':'⛶',document.fullscreenElement?'Sair da tela cheia':'Tela cheia');
}
controls();
$('theme').onclick=()=>{root.dataset.theme=root.dataset.theme==='light'?'dark':'light';localStorage.setItem('arena-theme',root.dataset.theme);controls()};
$('density').onclick=()=>{root.classList.toggle('compact');localStorage.setItem('arena-compact',root.classList.contains('compact')?'1':'0');controls()};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await root.requestFullscreen()}catch{iconButton($('full'),'⛶','Tela cheia indisponível')}};
document.addEventListener('fullscreenchange',controls);
let lastPresence=0;
async function presence(){if(document.hidden||Date.now()-lastPresence<10000)return;lastPresence=Date.now();try{let token=localStorage.getItem('arena-session');if(!token){token=crypto.randomUUID();localStorage.setItem('arena-session',token)}const r=await fetch('/presence',{method:'POST',headers:{'X-Session':token}});if(r.ok)$('online').textContent='● '+(await r.json()).online+' online'}catch{}}
setTimeout(presence,250);setInterval(presence,120000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)presence()});
let previous=new Map(),stripSignature;
export function strip(games,scenario){
 const signature=JSON.stringify(games.map(g=>[g.id,g.status,g.home.name,g.away.name,scenario?scenario.get(g.id):[g.homeGoals,g.awayGoals],!!scenario]));
 if(signature===stripSignature)return;
 stripSignature=signature;
 const initial=!previous.size;
 const cards=games.map((g,index)=>{
 const card=node('a',null,'tick'+(initial?' ticker-enter tick-delay-'+(index%5):''));card.href='/?jogo='+g.id;
 const score=scenario?scenario.get(g.id):[g.homeGoals,g.awayGoals];
 const label=scenario?'SIMULAÇÃO':({live:'EM JOGO',finished:'ENCERRADO',scheduled:'A INICIAR'})[g.status]||'PARTIDA';
 card.append(node('small',label));
 for(const [i,t] of [g.home,g.away].entries()){const line=node('div');line.append(teamName(t),node('b',score?.[i]??'–'));card.append(line)}
 const old=previous.get(g.id);
 if(old&&score&&score.some((v,i)=>v!=null&&old[i]!=null&&v>old[i]))card.classList.add('goal');
 previous.set(g.id,score?.slice());return card});
 mountRotation($('ticker'),cards,'horizontal');
}
function panel(parent,title,id){const p=node('section',null,'arena-panel');if(id)p.id=id;p.append(node('h2',title));parent.append(p);return p}
export function overview(data){
 const round='38';
 const games=roundGames(data.matches,round);
 strip(games);
 if(!$('rail-left'))return;
 const left=$('rail-left'),right=$('rail-right');left.replaceChildren();right.replaceChildren();
 const rows=[...data.standings].sort((a,b)=>a.rank-b.rank);
 const ended=data.source!=='demo'&&data.matches.length===380&&data.matches.every(g=>g.status==='finished');
 const risk=panel(left,'Rebaixados');
 const down=relegated(data);
 for(const r of rows.filter(r=>r.rank>=17)){const line=node('p',null,'metric');line.append(node('span',r.team.name),node('b',down.has(r.team.id)?'Confirmado':r.points+' pts'));risk.append(line)}
 if(!ended)risk.append(node('small','Z4 atual · Confirmado quando a queda é matemática.'));
 const mail=document.querySelector('meta[name="partnership-email"]')?.content?.trim()||'arquibandigital@gmail.com';
 const ad=node('a','Anuncie aqui','outline-link');
 const subject='Proposta de parceria | Arquibancada Digital';
 const body=[
  'Olá, equipe da Arquibancada Digital!',
  '',
  'Tenho interesse em anunciar no site e gostaria de conversar sobre uma parceria.',
  '',
  'Nome:',
  'Marca ou empresa:',
  'Objetivo da campanha:',
  'Período desejado:',
  '',
  'Podem me enviar as opções de anúncio, os formatos e os valores?',
  '',
  'Obrigado!',
 ].join('\r\n');
 const gmail=new URL('https://mail.google.com/mail/');
 gmail.search=new URLSearchParams({view:'cm',fs:'1',to:mail,su:subject,body});
 ad.href=gmail.href;
 ad.dataset.partnershipLink='';
 ad.target='_blank';
 ad.rel='noopener noreferrer';
 risk.append(ad);
 const podium=panel(left,'Pódio dos palpites','palpites');
 const rank=node('ol',null,'mini-podium');podium.append(rank);
 const link=node('a','Ir para os palpites','outline-link');link.href='/palpites';podium.append(link);
 loadPodium(rank);

 const summary=panel(left,'Resumo da rodada','resumo');
 for(const [name,val] of [['Gols marcados',games.reduce((n,g)=>n+(g.homeGoals??0)+(g.awayGoals??0),0)],['Partidas encerradas',games.filter(g=>g.status==='finished').length]])summary.append(node('p',name),node('strong',val,'winner'));
 renderEventCards(right,games,data.season);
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
 const alerts=[],cards=[];
 const stale=$('feed')?.dataset.stale==='true';
 const count=stale?0:games.filter(g=>g.status==='live').length;
 if(count)panelNode.append(node('p',count+(count===1?' jogo ao vivo':' jogos ao vivo'),'live-summary'));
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
  const isLive=g.status==='live'&&!stale;
  a.dataset.live=String(isLive);
  const scoreText=(score[0]??'–')+' × '+(score[1]??'–');
  const status=isLive?['Ao vivo',g.statusLabel,g.minute!=null?g.minute+'′':''].filter(Boolean).join(' · '):g.status==='live'&&stale?'Atualização pendente':g.statusLabel??({finished:'Encerrado',scheduled:'A iniciar'})[g.status]??'Partida';
  a.append(node('small',status,isLive?'live-event-label':undefined),teamName(g.home),teamName(g.away),node('strong',scoreText));
  const recent=entries.slice().sort((x,y)=>(y.event.time?.elapsed??-1)-(x.event.time?.elapsed??-1)||(y.event.time?.extra??0)-(x.event.time?.extra??0))[0]?.event;
  if(recent){const minute=recent.time?.elapsed;const extra=recent.time?.extra; a.append(node('span',[minute!=null?minute+(extra?'+'+extra:'')+'′':'',eventName(recent),recent.player?.name].filter(Boolean).join(' · ')))}
  if(notice){a.classList.add('event-new');a.append(node('small','Novo · '+notice,'event-notice'));alerts.push(g.home.name+' × '+g.away.name+' · '+notice)}
  cards.push(a);
 }
 const track=node('div',null,'vertical-rotation');panelNode.append(track);mountRotation(track,cards,'vertical');
 const live=$('event-announcement');if(live)live.textContent=alerts.join('. ');
}


function teamName(team){
 const line=node('span',null,'score-team');
 const local=crest(team.name);
 const crestUrl=local??(Number.isInteger(team.id)&&team.id>=20?'https://media.api-sports.io/football/teams/'+team.id+'.png':null);
 if(crestUrl){
  const img=node('img');img.alt='';img.width=20;img.height=20;
  img.addEventListener('error',()=>img.replaceWith(node('span',team.name.slice(0,2).toUpperCase(),'crest-fallback')),{once:true});
  img.loading='lazy';img.decoding='async';img.src=crestUrl;line.append(img);
 }
 line.append(node('span',team.name));return line;
}
let rankingRequest;
let rankingUntil=0;
function podiumRequest(){
 if(!rankingRequest||Date.now()>=rankingUntil){
  rankingUntil=Date.now()+60_000;
  rankingRequest=fetch('/api/palpites?season=2026');
 }
 return rankingRequest.then(response=>response.clone());
}
async function loadPodium(list){
 try{
  const response=await podiumRequest();
  if(!response.ok)throw Error();
  const {ranking}=await response.json();
  if(!ranking.length){list.append(node('li','Nenhum palpite publicado ainda.'));return}
  let position=0;
  for(const [i,item] of ranking.slice(0,3).entries()){
   if(i===0||item.points!==ranking[i-1].points||item.exact!==ranking[i-1].exact)position=i+1;
   const row=node('li');row.append(node('span',position+'º','podium-place'),node('span',item.name),node('b',item.points+' pts'));list.append(row);
  }
 }catch{list.append(node('li','Ranking temporariamente indisponível.'))}
}
export function scoreStepper(input){
 const group=node('div',null,'score-stepper');
 for(const [delta,label] of [[-1,'Diminuir'],[1,'Aumentar']]){
  const button=node('button',delta<0?'−':'+');
  button.type='button';button.setAttribute('aria-label',label+' — '+input.getAttribute('aria-label'));
  button.onclick=()=>{
   if(input.disabled)return;
   const current=input.valueAsNumber;
   const next=Math.min(Number(input.max),Math.max(Number(input.min),Number.isFinite(current)?current+delta:0));
   if(String(next)===input.value)return;
   input.value=String(next);input.dispatchEvent(new Event('input',{bubbles:true}));
  };
  group.append(button);
  if(delta<0)group.append(input);
 }
 return group;
}


import './ajustes-arena.mjs';
