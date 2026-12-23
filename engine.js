// Motore del ranking: rilegge tutti i risultati in ordine di data e assegna i punti.
if(typeof require!=='undefined'&&typeof outcome==='undefined')globalThis.outcome=require('./tornei.js').outcome;
const DEF={mode:'stagione',bestT:3,bestM:8,pairMax:2,lose:10,cats:[1000,500,250],shares:[100,60,40,30,20,10],wins:[100,80,60,40,25]};
const CATS=['Slam','Open','Challenger'],PLACE_FROM=[1,2,3,4,5,9],WIN_FROM=[1,2,4,6,11];
const step=(from,v)=>{let k=0;from.forEach((f,i)=>{if(v>=f)k=i});return k};
const autoCat=n=>n>=8?0:n>=5?1:2;
const addDays=(d,n)=>{const [y,m,g]=d.split('-').map(Number);return new Date(Date.UTC(y,m-1,g+n)).toISOString().slice(0,10)};
const quarter=d=>d.slice(0,4)+'T'+Math.ceil(+d.slice(5,7)/3);
function replay(players,matches,tours,R){
  const S=[],info={},pairs={};
  const span=d=>R.mode==='52'?[addDays(d,-363),d]:[d.slice(0,4)+'-01-01',d.slice(0,4)+'-12-31'];
  function table(d,noSeed){
    const [a,b]=span(d),inn=S.filter(s=>s.d>=a&&s.d<=b),hasT=inn.some(s=>s.k==='T');
    let prev=null;
    if(!noSeed&&!hasT&&R.mode!=='52'){const t=table(d.slice(0,4)-1+'-12-31',true);if(t.hasT)prev=Object.fromEntries(t.rows.map(r=>[r.id,r.pos]))}
    const rows=players.map(p=>{
      const mine=inn.filter(s=>s.p===p.id).sort((x,y)=>y.pts-x.pts),t=mine.filter(s=>s.k==='T'),m=mine.filter(s=>s.k==='M');
      const sum=(l,n)=>l.slice(0,n).reduce((c,s)=>c+s.pts,0),tp=sum(t,R.bestT),mp=sum(m,R.bestM);
      const used=new Set([...t.slice(0,R.bestT),...m.slice(0,R.bestM)]);
      return{id:p.id,name:p.name,seed:prev?prev[p.id]||null:p.seed||null,tp,mp,pts:tp+mp,w:m.filter(s=>s.won).length,l:m.filter(s=>!s.won).length,list:mine.map(s=>({...s,used:used.has(s)}))}
    }).sort((x,y)=>y.pts-x.pts||y.tp-x.tp||y.w-x.w||(x.seed||999)-(y.seed||999)||x.name.localeCompare(y.name));
    rows.forEach((r,i)=>{r.pos=r.pts>0?i+1:null;r.ch=hasT?r.pos:r.seed;r.worth=R.wins[step(WIN_FROM,r.ch||999)]});
    return{rows,hasT};
  }
  const ev=[...matches.map(m=>({...m,k:'M'})),...tours.map(t=>({...t,k:'T'}))].sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.at||0)-(b.at||0));
  for(const e of ev){
    if(e.k==='T'){
      const o=outcome(e),r=Object.entries(o.results),cat=e.cat>=0?e.cat:autoCat(o.players.length),pts={};
      if(!o.award){info[e.id]={cat,pts,o,open:true};continue}   // torneo in corso: i punti arrivano alla fine
      for(const [p,pl] of r){pts[p]=Math.round(R.cats[cat]*R.shares[step(PLACE_FROM,pl)]/100);S.push({p,pts:pts[p],k:'T',d:e.date,e:e.id,pl})}
      info[e.id]={cat,pts,o};
    }else{
      const key=[e.win,e.lose].sort().join('|')+quarter(e.date);pairs[key]=(pairs[key]||0)+1;
      if(pairs[key]>R.pairMax){info[e.id]={over:true,w:0,l:0};continue}
      const r=table(e.date).rows.find(r=>r.id===e.lose);
      const w=r?r.worth:R.wins[4],l=R.lose;
      info[e.id]={w,l,pos:r?r.ch:null};
      S.push({p:e.win,pts:w,k:'M',d:e.date,e:e.id,won:true},{p:e.lose,pts:l,k:'M',d:e.date,e:e.id,won:false});
    }
  }
  return{table,info,ev};
}
if(typeof module!=='undefined')module.exports={DEF,replay,autoCat,addDays};
