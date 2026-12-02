export function classify(snapshot, scores) {
  const clubs = new Map(snapshot.standings.map(({team}) => [team.id, {team, pts:0, wins:0, gd:0, gf:0, games:0}]));
  const direct = new Map();
  for (const m of snapshot.matches) {
    const score = m.round === '38' ? scores.get(m.id) : [m.homeGoals,m.awayGoals];
    if (!score || !score.every(Number.isInteger)) continue;
    const [a,b] = score;
    for (const [id, opp, own, other] of [[m.home.id,m.away.id,a,b],[m.away.id,m.home.id,b,a]]) {
      const t = clubs.get(id);
      t.games++; t.gf += own; t.gd += own-other;
      t.pts += own>other ? 3 : Number(own===other);
      t.wins += Number(own>other);
      const key = id+'/'+opp;
      direct.set(key,(direct.get(key)??0)+own-other);
    }
  }
  const compare = (a,b) => b.pts-a.pts || b.wins-a.wins || b.gd-a.gd || b.gf-a.gf;
  const rows = [...clubs.values()].sort(compare);
  for (let i=0; i<rows.length;) {
    let end=i+1;
    while (end<rows.length && compare(rows[i],rows[end])===0) end++;
    const size=end-i;
    const diff=size===2 ? direct.get(rows[i].team.id+'/'+rows[i+1].team.id) : 0;
    if (size===2 && diff<0) [rows[i],rows[i+1]]=[rows[i+1],rows[i]];
    for(let j=i;j<end;j++) {
      rows[j].rank=size>1 && !diff ? i+1 : j+1;
      rows[j].lastRank=size>1 && !diff ? end : j+1;
    }
    i=end;
  }
  return rows;
}