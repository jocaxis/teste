const MAX_IMAGE=300*1024,MAX_PENDING=30,MAX_PER_SENDER=3;
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const fail=(error,status=400)=>json({error},status);
const sha=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),n=>n.toString(16).padStart(2,'0')).join('');
// Confere os primeiros bytes: o tipo declarado pelo navegador não é confiável.
function imageType(b){
 if(b[0]===0x89&&b[1]===0x50&&b[2]===0x4e&&b[3]===0x47)return 'image/png';
 if(b[0]===0xff&&b[1]===0xd8&&b[2]===0xff)return 'image/jpeg';
 const tag=(from,to)=>String.fromCharCode(...b.slice(from,to));
 if(tag(0,4)==='RIFF'&&tag(8,12)==='WEBP')return 'image/webp';
 return null;
}
const text=(form,key,max)=>{const v=form.get(key);const s=typeof v==='string'?v.trim():'';return s&&s.length<=max?s:null};
async function submit(req,env,url){
 const origin=req.headers.get('Origin');if(origin&&origin!==url.origin)return fail('Origem não permitida.',403);
 if(Number(req.headers.get('Content-Length'))>MAX_IMAGE+8192)return fail('A imagem deve ter no máximo 300 KB.',413);
 let form;try{form=await req.formData()}catch{return fail('Envio inválido.')}
 const brand=text(form,'brand',60),contact=text(form,'contact',120),title=text(form,'title',80),rawLink=text(form,'link',300);
 if(!brand||!contact||!title||!rawLink)return fail('Preencha todos os campos.');
 let link;try{link=new URL(rawLink)}catch{return fail('Link inválido.')}
 if(link.protocol!=='https:'||link.username||link.password)return fail('O link precisa começar com https://');
 const file=form.get('image');
 if(!file||typeof file==='string'||!file.size)return fail('Escolha uma imagem.');
 if(file.size>MAX_IMAGE)return fail('A imagem deve ter no máximo 300 KB.',413);
 const bytes=new Uint8Array(await file.arrayBuffer()),type=imageType(bytes);
 if(!type)return fail('Use uma imagem PNG, JPG ou WebP.');
 let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 const sender=await sha(req.headers.get('CF-Connecting-IP')??'local');
 // Limites conferidos no próprio INSERT para não serem furados por envios simultâneos.
 const result=await env.DB.prepare("INSERT INTO ads (id,brand,contact,title,link,image_type,image,sender,status,created_at) SELECT ?1,?2,?3,?4,?5,?6,?7,?8,'pending',?9 WHERE (SELECT COUNT(*) FROM ads WHERE status='pending')<?10 AND (SELECT COUNT(*) FROM ads WHERE status='pending' AND sender=?8)<?11")
  .bind(crypto.randomUUID(),brand,contact,title,link.href,type,btoa(binary),sender,Date.now(),MAX_PENDING,MAX_PER_SENDER).run();
 if(!result.meta.changes)return fail('Há muitos anúncios aguardando análise. Tente mais tarde.',429);
 return json({ok:true},201);
}
async function authorized(req,env){
 const given=req.headers.get('Authorization')??'';
 return await sha(given)===await sha('Bearer '+env.ADMIN_TOKEN);
}
async function admin(req,env){
 if(!env.ADMIN_TOKEN||env.ADMIN_TOKEN.length<12)return fail('Configure o segredo ADMIN_TOKEN (mínimo de 12 caracteres).',503);
 if(!await authorized(req,env))return fail('Senha incorreta.',401);
 if(req.method==='GET'){
  const status=new URL(req.url).searchParams.get('status')??'pending';
  if(!['pending','approved','rejected'].includes(status))return fail('Filtro inválido.');
  const page=await env.DB.prepare('SELECT id,brand,contact,title,link,image_type,image,status,created_at FROM ads WHERE status=? ORDER BY created_at DESC LIMIT 30').bind(status).all();
  return json({ads:page.results.map(({image,image_type,...ad})=>({...ad,image:'data:'+image_type+';base64,'+image}))});
 }
 if(req.method!=='POST')return fail('Método não permitido.',405);
 let body;try{body=await req.json()}catch{return fail('Envio inválido.')}
 const status={sim:'approved',nao:'rejected'}[body?.decision];
 if(!status||typeof body.id!=='string')return fail('Decisão inválida.');
 const result=await env.DB.prepare('UPDATE ads SET status=? WHERE id=?').bind(status,body.id).run();
 return result.meta.changes?json({ok:true,status}):fail('Anúncio não encontrado.',404);
}
export async function serveAds(req,env){
 const url=new URL(req.url),path=url.pathname;
 try{
  if(path==='/api/admin/anuncios')return await admin(req,env);
  if(path==='/api/anuncios'){
   if(req.method==='POST')return await submit(req,env,url);
   if(req.method!=='GET')return fail('Método não permitido.',405);
   const page=await env.DB.prepare("SELECT id,brand,title,link FROM ads WHERE status='approved' ORDER BY created_at DESC LIMIT 20").all();
   return json({ads:page.results});
  }
  const match=path.match(/^\/api\/anuncios\/([0-9a-f-]{36})\/imagem$/);
  if(!match||req.method!=='GET')return fail('Não encontrado.',404);
  const row=await env.DB.prepare("SELECT image_type,image FROM ads WHERE id=? AND status='approved'").bind(match[1]).first();
  if(!row)return fail('Não encontrado.',404);
  return new Response(Uint8Array.from(atob(row.image),c=>c.charCodeAt(0)),{headers:{'Content-Type':row.image_type,'X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=60'}});
 }catch(error){console.error(error);return fail('Anúncios indisponíveis. Verifique a tabela ads no banco D1.',503)}
}
