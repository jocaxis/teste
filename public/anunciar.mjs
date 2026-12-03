import './arena.mjs';
import {adCard} from './ad-card.mjs';
const $=id=>document.getElementById(id);
const form=$('ad-form'),message=$('message');
let image='';
function preview(){
 if(!image){$('preview').textContent='Escolha uma imagem para ver a prévia.';return}
 $('preview').replaceChildren(adCard({brand:form.brand.value||'Sua marca',title:form.title.value||'Texto do anúncio'},image));
}
form.addEventListener('input',preview);
form.image.addEventListener('change',()=>{
 const file=form.image.files[0];
 if(image)URL.revokeObjectURL(image);
 image='';
 if(file&&file.size>300*1024){message.textContent='A imagem deve ter no máximo 300 KB.';form.image.value=''}
 else if(file){image=URL.createObjectURL(file);message.textContent=''}
 preview();
});
form.addEventListener('submit',async e=>{
 e.preventDefault();
 $('send').disabled=true;message.textContent='Enviando…';
 try{
  const response=await fetch('/api/anuncios',{method:'POST',body:new FormData(form)});
  const body=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(body.error||'Não foi possível enviar.');
  form.reset();image='';preview();
  message.textContent='Anúncio enviado. Ele aparecerá no site se for aprovado.';
 }catch(error){message.textContent=error.message}
 finally{$('send').disabled=false}
});
preview();
