import {classify} from './ranking.mjs';
// Amostras determinísticas para comparar cenários sem ruído entre edições.
export function makeChances(snapshot,games){
 const form=new Map(snapshot.standings.map(r=>[r.team.id,{gf:0,ga:0,n:0}]));
 for(const g of snapshot.matches.filter(m=>m.round!=='38'))for(const [id,gf,ga] of [[g.home.id,g.homeGoals,g.awayGoals],[g.away.id,g.awayGoals,g.homeGoals]]){const t=form.get(id);t.gf+=gf;t.ga+=ga;t.n++}
 let seed=38;function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+.5)/4294967296}
 function goals(rate){let k=0,p=1;do{k++;p*=random()}while(p>Math.exp(-rate));return k-1}
 const samples=Array.from({length:200},()=>games.map(g=>{const h=form.get(g.home.id),a=form.get(g.away.id);return [goals((h.gf/h.n+a.ga/a.n)/2),goals((a.gf/a.n+h.ga/h.n)/2)]}));
 return fixed=>{
 const out=new Map(snapshot.standings.map(r=>[r.team.id,{name:r.team.name,drop:0,title:0}]));
 const n=fixed.size===games.length?1:samples.length;
 for(let i=0;i<n;i++){
 const score=new Map(games.map((g,j)=>[g.id,fixed.get(g.id)??samples[i][j]]));
 for(const r of classify(snapshot,score)){const t=out.get(r.team.id),width=r.lastRank-r.rank+1;
 t.title+=Number(r.rank===1)/width/n*100;t.drop+=Math.max(0,r.lastRank-Math.max(17,r.rank)+1)/width/n*100}
 }return out;
 };
}