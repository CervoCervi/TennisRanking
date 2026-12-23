// Tornei partita per partita: gironi, tabellone, piazzamenti.
// t.mode: assente = solo piazzamenti scritti a mano in t.results; 'tabellone'; 'girone'; 'misto' (gironi + fase finale)
// t.slots: id nel tabellone (null = turno di riposo); t.groups: gironi; t.q: qualificati per girone; t.third: finale 3° posto
// t.m: partite giocate, per chiave: g<girone>-<i>-<j>, k<turno>-<posto>, k3 (finale 3° posto) -> {win,lose,sets}
const seedPos=n=>{let a=[0];while(a.length<n){const s=a.length*2;a=a.flatMap(x=>[x,s-1-x])}return a};
const pow2=n=>{let p=2;while(p<n)p*=2;return p};
const roundName=s=>({2:'Finale',4:'Semifinali',8:'Quarti',16:'Ottavi',32:'Sedicesimi'}[s]||'Turno a '+s);
// ordine di forza -> tabellone o gironi, e ritorno
const toSlots=o=>seedPos(pow2(o.length)).map(k=>o[k]??null);
const fromSlots=s=>{const o=[];seedPos(s.length).forEach((k,i)=>{if(s[i]!=null)o[k]=s[i]});return o.filter(x=>x!=null)};
const toGroups=(o,n)=>{const g=Array.from({length:n},()=>[]);o.forEach((p,i)=>{const r=Math.floor(i/n),c=i%n;g[r%2?n-1-c:c].push(p)});return g};
const fromGroups=g=>{const n=g.length,o=[];for(let r=0;r<Math.max(...g.map(x=>x.length));r++)for(let c=0;c<n;c++){const p=g[r%2?n-1-c:c][r];if(p!=null)o.push(p)}return o};
const tourPlayers=t=>!t.mode?Object.keys(t.results||{}):t.mode==='tabellone'?(t.slots||[]).filter(x=>x!=null):(t.groups||[]).flat();

function groupTable(t,g,gi){
  const ms=[],st=Object.fromEntries(g.map((id,i)=>[id,{id,i,w:0,l:0,sd:0,gd:0}]));
  // calendario all'italiana: ogni giocatore riposa il meno possibile tra una partita e l'altra
  const c=[...g.keys()];if(c.length%2)c.push(-1);
  for(let r=0;r<c.length-1;r++){for(let k=0;k<c.length/2;k++){let i=c[k],j=c[c.length-1-k];if(i<0||j<0)continue;if(i>j)[i,j]=[j,i];
    const key=`g${gi}-${i}-${j}`,rec=t.m?.[key],a=g[i],b=g[j],ok=rec&&((rec.win===a&&rec.lose===b)||(rec.win===b&&rec.lose===a));
    ms.push({key,a,b,rec:ok?rec:null,w:ok?rec.win:undefined});
    if(ok){const W=st[rec.win],L=st[rec.lose];W.w++;L.l++;for(const [x,y] of rec.sets||[]){const s=Math.sign(x-y);W.sd+=s;L.sd-=s;W.gd+=x-y;L.gd-=x-y}}}
    c.splice(1,0,c.pop())}
  const beat=(x,y)=>ms.some(m=>m.w===x.id&&(m.a===y.id||m.b===y.id));
  const rows=Object.values(st).sort((x,y)=>y.w-x.w||(Object.values(st).filter(z=>z.w===x.w).length===2?beat(y,x)-beat(x,y):0)||y.sd-x.sd||y.gd-x.gd||x.i-y.i);
  return{ids:g,rows,ms,done:ms.every(m=>m.rec)};
}
// qualificati in ordine di forza: tutti i primi, poi i secondi... evitando rivincite tra compagni di girone al primo turno
function qualified(groups,q){
  const o=[];for(let r=0;r<q;r++)groups.forEach((g,gi)=>o.push({id:g.rows[r].id,g:gi,r,label:`${r+1}° ${String.fromCharCode(65+gi)}`}));
  const n=pow2(o.length),clash=()=>{const s=seedPos(n);for(let i=0;i<n;i+=2){const [a,b]=[s[i],s[i+1]].sort((x,y)=>x-y);if(o[b]&&o[a].g===o[b].g)return b}return -1},count=()=>{const s=seedPos(n);let c=0;for(let i=0;i<n;i+=2)if(o[s[i]]&&o[s[i+1]]&&o[s[i]].g===o[s[i+1]].g)c++;return c};
  for(let guard=0;guard<16;guard++){const b=clash();if(b<0)break;const now=count();let fixed=false;
    for(let k=o.length-1;k>=0&&!fixed;k--)if(k!==b&&o[k].r===o[b].r){[o[k],o[b]]=[o[b],o[k]];if(count()<now)fixed=true;else[o[k],o[b]]=[o[b],o[k]]}
    if(!fixed)break}
  return o;
}
function outcome(t){
  const players=tourPlayers(t);
  if(!t.mode)return{players,results:t.results||{},done:true,award:true,groups:[],rounds:[],played:0,total:0};
  const results={},groups=t.mode==='tabellone'?[]:t.groups.map((g,i)=>groupTable(t,g,i));
  let slots=null,labels=null,rounds=[],third=null;const gDone=groups.every(g=>g.done);
  if(t.mode==='girone')groups[0].rows.forEach((r,i)=>results[r.id]=i+1);
  else if(t.mode==='misto'){
    const q=qualified(groups,t.q),k=seedPos(pow2(q.length));
    labels=k.map(i=>q[i]?q[i].label:null);slots=k.map(i=>q[i]?(gDone?q[i].id:undefined):null);
    // eliminati nei gironi: a pari posizione di girone, stesso piazzamento
    let place=q.length+1;for(let r=t.q;r<Math.max(...groups.map(g=>g.rows.length));r++){const l=groups.map(g=>g.rows[r]).filter(Boolean);l.forEach(x=>results[x.id]=place);place+=l.length}
  }else slots=t.slots;
  if(slots){
    let cur=slots,lab=labels;
    for(let r=0;cur.length>1;r++){
      const S=cur.length,ms=[];
      for(let i=0;i<S;i+=2){
        const key=`k${r}-${i/2}`,a=cur[i],b=cur[i+1],bye=r===0&&(a===null||b===null),rec=t.m?.[key],ok=!bye&&a&&b&&rec&&((rec.win===a&&rec.lose===b)||(rec.win===b&&rec.lose===a));
        const w=bye?(a===null?b:a):ok?rec.win:undefined;
        for(const p of[a,b])if(p&&p!==w)results[p]=S/2+1;
        ms.push({key,a,b,la:lab?.[i],lb:lab?.[i+1],bye,rec:ok?rec:null,w});
      }
      rounds.push(ms);cur=ms.map(m=>m.w);lab=r===0&&labels?ms.map(m=>m.bye?(m.la||m.lb):null):null;
    }
    if(cur[0])results[cur[0]]=1;
    if(t.third&&rounds.length>1){
      const [x,y]=rounds.at(-2).map(m=>m.rec?m.rec.lose:undefined),rec=t.m?.k3,ok=x&&y&&rec&&((rec.win===x&&rec.lose===y)||(rec.win===y&&rec.lose===x));
      if(!rounds.at(-2).some(m=>m.bye)){third={key:'k3',a:x,b:y,rec:ok?rec:null,w:ok?rec.win:undefined};if(ok){results[rec.win]=3;results[rec.lose]=4}}
    }
  }
  const all=[...groups.flatMap(g=>g.ms),...rounds.flat().filter(m=>!m.bye),...(third?[third]:[])],played=all.filter(m=>m.rec).length,done=played===all.length;
  const canClose=!done&&played>0&&(t.mode!=='misto'||gDone);
  return{players,groups,rounds,third,results,played,total:all.length,done,canClose,award:done||(!!t.closed&&canClose),all};
}
if(typeof module!=='undefined')module.exports={seedPos,toSlots,fromSlots,toGroups,fromGroups,outcome,qualified,tourPlayers};
