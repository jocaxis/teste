import('./app.js').catch(error=>{
  const feed=document.getElementById('feed');
  if(feed)feed.textContent='Não foi possível iniciar a central de jogos. Verifique o Console do navegador para identificar o arquivo que falhou.';
  console.error('Falha ao iniciar a central de jogos:',error);
});
