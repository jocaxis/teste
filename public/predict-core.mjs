import {classify} from './ranking.mjs';
export function evaluate(s, picks, {project=true}={}) {
  const games=s.matches.filter(m=>m.round==='38');
  const scores=new Map();let exact=0,outcome=0;
  for(const m of games){
    const pair=picks[m.id];
    if(!Array.isArray(pair)||pair.length!==2||!pair.every(x=>Number.isInteger(x)&&x>=0&&x<=99))continue;
    scores.set(m.id,pair);
    if(m.status!=='finished'||!Number.isInteger(m.homeGoals)||!Number.isInteger(m.awayGoals))continue;
    if(pair[0]===m.homeGoals&&pair[1]===m.awayGoals)exact++;
    else if(Math.sign(pair[0]-pair[1])===Math.sign(m.homeGoals-m.awayGoals))outcome++;
  }
  const complete=scores.size===10;
  const final=complete&&games.length===10&&games.every(g=>g.status==='finished')&&s.standings.every(r=>r.played===38);
  const rows=project||final?classify(s,scores):null;
  const relegated=final?new Set(s.standings.filter(t=>t.rank>=17).map(t=>t.team.id)):null;
  const drops=final?rows.filter(t=>t.rank>=17&&relegated.has(t.team.id)).length:0;
  const champion=final&&rows[0].lastRank===1&&rows[0].team.id===s.standings.find(t=>t.rank===1)?.team.id?1:0;
  return {rows,exact,outcome,drops,champion,complete,count:scores.size,points:exact*3+outcome+drops*2+champion*3};
}