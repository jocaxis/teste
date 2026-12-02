import {normalizeClubNames} from './competition.mjs';
import { relegated } from './competition.mjs';

const byId=id=>document.getElementById(id);
function make(tag,text,cls){
 const item=document.createElement(tag);
 if(text)item.textContent=text;
 if(cls)item.className=cls;
 return item;
}
const style=make('link');
style.rel='stylesheet';
style.href='/ajustes-arena.css';
document.head.append(style);

function wordmark(){
 const link=document.querySelector('.wordmark,.site-header .brand');
 if(!link||link.querySelector('.arena-wordmark'))return;
 const text=make('span','Arquibancada','arena-wordmark');
 text.append(make('b',' Digital'));
 link.replaceChildren(text);
 link.setAttribute('aria-label','Arquibancada Digital, página inicial');
}
wordmark();
// The header may still be mounting when loaded as an import of arena.mjs.
queueMicrotask(wordmark);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wordmark,{once:true});

const left=byId('rail-left'),right=byId('rail-right');
function arrange(){
 const podium=byId('palpites'), events=byId('eventos');
 if(!podium||!events||!left||!right)return;
 const oldAd=[...left.querySelectorAll('a'),...right.querySelectorAll('a')].find(a=>a.href.startsWith('mailto:'));
 const ad=make('a',null,'arena-panel advertising-slot');
 ad.href=oldAd?.getAttribute('href')??'mailto:?subject=Parceria%20%7C%20Arquibancada%20Digital';
 ad.append(make('span','Publicidade'),make('small','Anuncie aqui'));
 left.replaceChildren(events);
 right.replaceChildren(podium,ad);
}
if(left&&right){
 const observer=new MutationObserver(()=>{
  observer.disconnect();
  arrange();
  watch();
 });
 function watch(){
  observer.observe(left,{childList:true});
  observer.observe(right,{childList:true});
 }
 arrange();
 watch();
}

export function competitionStatus(snapshot,row){
 const rank=row.rank;
 if(snapshot.season===2024&&snapshot.matches.length===380&&snapshot.matches.every(g=>g.status==='finished')){
  if(rank<=6)return {type:'libertadores',label:'Libertadores 2025 · fase de grupos'};
  if(rank<=8)return {type:'libertadores',label:'Libertadores 2025 · fase preliminar'};
  if(rank<=14)return {type:'sulamericana',label:'Sul-Americana 2025'};
 }
 if(snapshot.season===2026){
  if(rank<=5)return {type:'libertadores',label:(rank<=4?'Libertadores · fase de grupos':'Libertadores · fase preliminar')+' (faixa-base)'};
  if(rank<=11)return {type:'sulamericana',label:'Sul-Americana (faixa-base)'};
 }
 return null;
}

const standings=byId('standings');
if(standings){
 const popup=make('div',null,'team-popup');
 popup.id='team-popup';popup.hidden=true;popup.setAttribute('role','tooltip');
 document.body.append(popup);
 let active=null, last=null, snapshot=null, down=new Set();
 const statuses=new WeakMap();
 const normalize=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
 const legend=make('p',null,'standings-legend');
 legend.append(make('span','Libertadores','zone-libertadores'),make('span','Sul-Americana','zone-sulamericana'));
 const note=make('small');
 legend.append(note);
 standings.after(legend);
 legend.hidden=true;
 function enhance(){
  const teams=new Map((snapshot?.standings??[]).map(r=>[normalize(r.team.name),r]));
  legend.hidden=!(snapshot?.season===2026 || snapshot?.season===2024&&snapshot.matches.length===380&&snapshot.matches.every(g=>g.status==='finished'));
  note.textContent=snapshot?.season===2026?'Faixas-base. Títulos em outras competições podem ampliar as vagas.':'Vagas da temporada 2024 para as copas de 2025.';
  for(const cell of standings.querySelectorAll('tbody tr > :nth-child(2)')){
   const previous=cell.querySelector('.relegated');
   const target=cell.querySelector('.club-cell')??cell;
   const name=target.textContent.trim();
   const row=teams.get(normalize(name));
   const labels=[];
   if(previous||row&&down.has(row.team.id))labels.push('Matematicamente rebaixado');
   else if(row?.rank>=17)labels.push('Na zona de rebaixamento');
   const zone=row&&competitionStatus(snapshot,row);
   if(zone){labels.push(zone.label);cell.closest('tr').dataset.zone=zone.type;}
   else delete cell.closest('tr').dataset.zone;
   if(row)labels.push(row.rank+'º na classificação · '+row.points+' pts');
   if(!labels.length)labels.push('Clube do Brasileirão');
   statuses.set(target,{name,labels});
   target.tabIndex=0;
   target.classList.add('team-info-trigger');
   if(previous)previous.hidden=true;
  }
 }
 function close(){
  active?.removeAttribute('aria-describedby');
  active=null;popup.hidden=true;
 }
 function show(target){
  const details=statuses.get(target);
  if(!details)return;
  close();active=target;last=target;
  popup.replaceChildren(make('strong',details.name),...details.labels.map(line=>make('span',line)));
  popup.hidden=false;
  target.setAttribute('aria-describedby',popup.id);
  const anchor=target.getBoundingClientRect();
  const box=popup.getBoundingClientRect();
  popup.style.left=Math.max(8,Math.min(anchor.left,window.innerWidth-box.width-8))+'px';
  popup.style.top=Math.max(8,anchor.bottom+8+box.height>window.innerHeight?anchor.top-box.height-8:anchor.bottom+8)+'px';
 }
 standings.addEventListener('pointerover',e=>{
  const trigger=e.target.closest('.team-info-trigger');
  if(trigger&&e.pointerType!=='touch'&&trigger!==active)show(trigger);
 });
 standings.addEventListener('pointerout',e=>{
  if(active?.contains(e.target)&&!active.contains(e.relatedTarget))close();
 });
 standings.addEventListener('focusin',e=>{if(statuses.has(e.target))show(e.target)});
 standings.addEventListener('focusout',close);
 standings.addEventListener('click',e=>{const target=e.target.closest('.team-info-trigger');if(target&&target!==active)show(target)});
 document.addEventListener('pointerdown',e=>{if(active&&!active.contains(e.target))close()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active){close();last=null}});
 window.addEventListener('resize',close);
 window.addEventListener('scroll',close,{capture:true,passive:true});
 const observer=new MutationObserver(()=>{close();enhance();loadSnapshot()});
 observer.observe(standings,{childList:true});
 let pending=false;
 async function loadSnapshot(){
  if(pending)return;
  pending=true;
  try{
   const response=await fetch('/snapshot.json');
   if(response.ok){snapshot=normalizeClubNames(await response.json());down=relegated(snapshot);enhance();}
  }catch{}finally{pending=false;}
 }
 enhance();loadSnapshot();
}
