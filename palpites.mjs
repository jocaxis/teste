import {clubLabel,standingsTable,withRoundScores} from './standings-table.mjs';
import {normalizeClubNames} from './competition.mjs';
import {scoreStepper} from './arena.mjs';
import {strip,positions,slide} from './arena.mjs';
import {evaluate} from './predict-core.mjs';
const $=id=>document.getElementById(id);
const tag=(t,txt)=>{const n=document.createElement(t);n.textContent=txt??'';return n};
const key='palpite-2026-r38';let draft;
try{draft=JSON.parse(localStorage.getItem(key))}catch{}
draft??={name:'',picks:{}};draft.picks??={};
function persist(){localStorage.setItem(key,JSON.stringify(draft))}
function showRanking(list){
 $('podium').replaceChildren();$('others').replaceChildren();
 if(!list.length)$('podium').append(tag('p','O primeiro palpite completo abre o pódio.'));
 let rank=0;
 list.forEach((r,i)=>{if(!i||r.points!==list[i-1].points||r.exact!==list[i-1].exact)rank=i+1;
 const card=tag(rank<=3?'article':'li');card.append(tag('strong',rank+'º · '+r.name),tag('p',r.points+' pts · '+r.exact+' placares exatos · '+r.drops+' rebaixados'));(rank<=3?$('podium'):$('others')).append(card)});
}
try{
 const response=await fetch('/snapshot-2026.json');const s=normalizeClubNames(await response.json());const games=s.matches.filter(g=>g.round==='38');
 if(!response.ok||s.season!==2026||s.source!=='api-football'||games.length!==10||s.matches.length!==380||s.standings.length!==20)throw Error();
 $('nickname').value=draft.name;$('nickname').oninput=()=>{draft.name=$('nickname').value;persist()};
 function update(){
 const r=evaluate(s,draft.picks);
 const host=$('predict-table'),before=positions(host);
 const scores=new Map(games.flatMap(g=>{
   const pair=draft.picks[g.id];
   return Array.isArray(pair)&&pair.length===2&&pair.every(n=>Number.isInteger(n)&&n>=0&&n<=99)?[[g.id,pair]]:[];
 }));
 const {table,note}=standingsTable(s,r.rows,{projection:withRoundScores(s.matches,scores)});
 host.replaceChildren(table,note);slide(host,before);
 $('progress').textContent=r.count+'/10 jogos · '+r.points+' pontos apurados';$('publish').disabled=!r.complete;
 strip(games,new Map(games.map(g=>[g.id,draft.picks[g.id]??[null,null]])));
 }
 for(const g of games){const row=tag('div');row.className='fixture';
 const pair=draft.picks[g.id]??[null,null];
 [g.home,g.away].forEach((team,i)=>{const input=tag('input');input.type='number';input.min='0';input.max='99';input.step='1';input.value=pair[i]??'';input.setAttribute('aria-label','Gols de '+team.name);
 input.oninput=()=>{pair[i]=input.validity.valid&&Number.isInteger(input.valueAsNumber)?input.valueAsNumber:null;draft.picks[g.id]=pair;persist();update();$('message').textContent='Rascunho salvo neste dispositivo.'};
 if(!i)row.append(clubLabel(team),scoreStepper(input),'×');else row.append(scoreStepper(input),clubLabel(team))});$('fixtures').append(row)}
 update();
 async function ranking(){const res=await fetch('/api/palpites?season=2026');if(!res.ok)throw Error();showRanking((await res.json()).ranking)}
 $('publish').onclick=async()=>{if(!draft.name.trim()){ $('nickname').focus();$('message').textContent='Informe seu nome para publicar.';return}
 let token=localStorage.getItem('predict-token');if(!token){token=crypto.randomUUID();localStorage.setItem('predict-token',token)}
 try{const res=await fetch('/api/palpites',{method:'POST',headers:{'Content-Type':'application/json','X-Player':token},body:JSON.stringify(draft)});if(!res.ok)throw Error();showRanking((await res.json()).ranking);$('message').textContent='Palpite salvo no servidor.'}catch{$('message').textContent='Falha ao publicar. Seu rascunho continua salvo.'}};
 function useResults(data){
  if(data?.season!==2026||Date.parse(data.generatedAt)<=Date.parse(s.generatedAt))return;
  Object.assign(s,normalizeClubNames(data));update();
  ranking().catch(()=>{});
 }
 async function pullResults(){
  if(document.hidden)return;
  try{const response=await fetch('/snapshot-2026.json',{cache:'no-store'});if(response.ok)useResults(await response.json());}catch{}
 }
 window.addEventListener('arena:placares',event=>useResults(event.detail));
 window.addEventListener('arena:buscar-placares',pullResults);
 setInterval(pullResults,60000);
 ranking().catch(()=>$('podium').textContent='Ranking indisponível.');
}catch{$('message').textContent='Importe a temporada completa de 2026 para abrir o desafio.'}