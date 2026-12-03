import './arena.mjs';
import {make,adCard} from './ad-card.mjs';
const $=id=>document.getElementById(id);
const message=$('message');
let token=sessionStorage.getItem('arena-admin')??'',current='pending',request=0;
async function call(path,options={}){
 const response=await fetch(path,{...options,headers:{...options.headers,Authorization:'Bearer '+token}});
 const body=await response.json().catch(()=>({}));
 if(response.status===401)logout();
 if(!response.ok)throw Error(body.error||'Falha na comunicação.');
 return body;
}
function logout(){
 token='';sessionStorage.removeItem('arena-admin');
 $('list').replaceChildren();$('panel').hidden=true;$('login').hidden=false;
}
async function decide(id,decision,buttons){
 buttons.forEach(b=>b.disabled=true);
 try{
  await call('/api/admin/anuncios',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,decision})});
  await load(current);
 }catch(error){message.textContent=error.message;buttons.forEach(b=>b.disabled=false)}
}
function item(ad){
 const box=make('article',null,'arena-panel');
 const link=make('a',ad.link,'ad-link');link.href=ad.link;link.target='_blank';link.rel='noopener noreferrer';
 const actions=make('div',null,'ad-actions');
 const yes=make('button','Sim, aceitar','accept'),no=make('button',ad.status==='approved'?'Retirar do ar':'Não, recusar','reject');
 const buttons=[yes,no];
 yes.onclick=()=>decide(ad.id,'sim',buttons);no.onclick=()=>decide(ad.id,'nao',buttons);
 if(ad.status!=='approved')actions.append(yes);
 if(ad.status!=='rejected')actions.append(no);
 box.append(adCard({brand:ad.brand,title:ad.title},ad.image),make('p','Contato: '+ad.contact),link,make('small','Enviado em '+new Date(ad.created_at).toLocaleString('pt-BR')),actions);
 return box;
}
async function load(status){
 current=status;const mine=++request;
 message.textContent='Carregando…';
 try{
  const {ads}=await call('/api/admin/anuncios?status='+status);
  if(mine!==request)return;
  sessionStorage.setItem('arena-admin',token);
  $('login').hidden=true;$('panel').hidden=false;
  for(const tab of document.querySelectorAll('[data-status]'))tab.setAttribute('aria-pressed',String(tab.dataset.status===status));
  $('list').replaceChildren(...ads.map(item));
  message.textContent=ads.length?'':'Nenhum anúncio nesta lista.';
 }catch(error){if(mine===request)message.textContent=error.message}
}
$('login').addEventListener('submit',e=>{e.preventDefault();token=$('password').value;$('password').value='';load('pending')});
for(const tab of document.querySelectorAll('[data-status]'))tab.onclick=()=>load(tab.dataset.status);
$('logout').onclick=()=>{logout();message.textContent=''};
if(token)load('pending');
