{
const $=i=>document.getElementById(i),main=$('main'),dlg=$('dlg');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>Number(n).toLocaleString('it-IT',{useGrouping:'always'});
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const MES=['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'];
const day=d=>+d.slice(8)+' '+MES[+d.slice(5,7)-1];
const D={players:null,matches:null,tours:null,cfg:{}};
let canWrite=false,owner=false,season=null,off=false,cur=null,G=null;
const V={classifica:vRank,risultati:vResults,giocatori:vPlayers,regole:vRules,torneo:vTour};
const tid=()=>location.hash.match(/^#torneo-(.+)/)?.[1];
const view=()=>tid()?'torneo':V[location.hash.slice(1)]?location.hash.slice(1):'classifica';
const R=()=>({...DEF,...D.cfg});
const pname=id=>D.players.find(p=>p.id===id)?.name||'Giocatore rimosso';
const ready=()=>D.players&&D.matches&&D.tours;
const years=()=>[...new Set([today().slice(0,4),...D.matches.map(m=>m.date.slice(0,4)),...D.tours.map(t=>t.date.slice(0,4))])].sort().reverse();
const viewDate=()=>R().mode==='52'?today():(season||today().slice(0,4))+'-12-31';
const setTxt=m=>(m.sets||[]).map(s=>s.join('-')).join(' ');

function render(){
  const v=view(),a=document.activeElement?.id;
  document.querySelectorAll('nav a').forEach(x=>x.hash==='#'+(v==='torneo'?'risultati':v)?x.setAttribute('aria-current','page'):x.removeAttribute('aria-current'));
  note();
  if(!ready()){if(off)main.innerHTML='<h1>Non riesco a leggere la classifica</h1><p>Controlla la connessione e ricarica la pagina.</p>';return}
  G=replay(D.players,D.matches,D.tours,R());
  const sc=document.querySelector('.bk')?.scrollLeft||0;main.innerHTML=V[v]();if(sc&&$('bk'))$('bk').scrollLeft=sc;
  if(a&&!dlg.open)$(a)?.focus({preventScroll:true});
}
function note(){
  let t='',b='',f=null;
  if(Store.mode==='copia')t='Archivio non raggiungibile: vedi la copia'+(Store.saved?' del '+day(Store.saved.slice(0,10)):'')+'. Per ora non si possono registrare risultati.';
  else if(off&&ready())t='Connessione interrotta: i dati potrebbero non essere aggiornati.';
  else if(Store.mode==='demo'){t='Versione dimostrativa: quello che scrivi si perde chiudendo la pagina.';b='Prova con i vostri nomi';f=()=>startForm()}
  else if(ready()&&Store.v<2&&owner){t='Per i tornei partita per partita serve aggiornare l\'archivio: due minuti, una volta sola.';b='Come si fa';f=upgradeForm}
  else if(ready()&&!D.players.length&&owner){t='Non ci sono ancora giocatori.';b='Inserisci i nomi';f=()=>startForm()}
  $('note').hidden=!t;$('noteT').textContent=t;$('noteB').hidden=!b;$('noteB').textContent=b;$('noteB').onclick=f;
  $('me').hidden=Store.mode!=='online';$('me').textContent=Store.me?Store.me.nome:'Entra';
}
const acts=()=>`${Store.mode==='copia'?'':`<div class="acts"><button class="btn go" id="aM" data-do="match">Registra sfida</button><button class="btn" id="aT" data-do="tour">Registra torneo</button></div>`}`;
const seasonSel=()=>R().mode==='52'?'':`<select class="season" id="season" aria-label="Stagione">${years().map(y=>`<option value="${y}"${y===viewDate().slice(0,4)?' selected':''}>Stagione ${y}</option>`).join('')}</select>`;

function vRank(){
  const {rows,hasT}=G.table(viewDate()),max=rows[0]?.pts||0;
  let lead=!rows.length?'Aggiungi i giocatori per cominciare.':!max?'Nessun risultato ancora: la prima sfida apre la stagione.':rows[1]?`${rows[0].name} guida con ${num(max)} punti, ${rows[0].pts===rows[1].pts?'gli stessi':num(max-rows[1].pts)+' più'} di ${rows[1].name}.`:`${rows[0].name} guida con ${num(max)} punti.`;
  if(rows[1]&&max&&rows[0].pts===rows[1].pts)lead=`${rows[0].name} e ${rows[1].name} sono in testa con ${num(max)} punti.`;
  return `${seasonSel()}<div class="top"><div><h1>Classifica</h1><p>${esc(lead)}</p>${G.ev.filter(e=>G.info[e.id].open).map(e=>`<p><a class="live" href="#torneo-${esc(e.id)}">${esc(e.name)}: giocate ${G.info[e.id].o.played} partite su ${G.info[e.id].o.total}</a></p>`).join('')}</div>${acts()}</div>`+(rows.length?`
  <div class="court"><div class="lines" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>${rows.map(r=>`<button class="row" id="r-${esc(r.id)}" data-do="player" data-id="${esc(r.id)}"><span class="who"><em>${r.pos||'–'}</em><span><b>${esc(r.name)}</b><small>vale ${num(r.worth)}</small></span></span><span class="lane"><i class="ball" style="--x:${max?r.pts/max:0}"></i></span><span class="pt">${num(r.pts)}</span></button>`).join('')}</div>
  <div class="foot"><span>La pallina avanza con i punti. Sotto ogni nome, quanto vale batterlo. ${hasT?'':'Prima del primo torneo le sfide usano le posizioni iniziali.'}</span><button class="txt" id="cp" data-do="copy">Copia la classifica per il gruppo</button></div>`:'');
}
function vResults(){
  const y=viewDate(),[a,b]=R().mode==='52'?[addDays(y,-363),y]:[y.slice(0,4)+'-01-01',y];
  const ev=G.ev.filter(e=>e.date>=a&&(e.date<=b||e.mode&&R().mode==='52')).reverse();
  return `${seasonSel()}<div class="top"><div><h1>Risultati</h1><p>${canWrite?'Tocca una sfida per correggerla, un torneo per vedere le partite.':'Sfide e tornei, dal più recente.'}</p></div>${acts()}</div>`+(ev.length?`<ul class="list">${ev.map(e=>{const i=G.info[e.id];
    const body=e.k==='M'?`<span><b>${esc(pname(e.win))}</b> batte ${esc(pname(e.lose))}<small>${esc(setTxt(e))||'Senza punteggio'}${e.by?', inserita da '+esc(e.by):''}</small></span><span class="n">${i.over?'<small>oltre il limite,<br>0 punti</small>':`<b>+${num(i.w)}</b><small>+${num(i.l)}</small>`}</span>`
    :`<span><b>${esc(e.name)}</b><small>${i.open?`In corso, giocate ${i.o.played} partite su ${i.o.total}`:Object.entries(i.o.results).sort((x,y)=>x[1]-y[1]).slice(0,3).map(([p,n])=>n+'° '+esc(pname(p))).join(', ')}</small></span><span class="n"><b>${CATS[i.cat]}</b><small>${num(R().cats[i.cat])}</small></span>`;
    return `<li><button class="item" id="e-${esc(e.id)}" data-do="${e.k==='M'?'match':e.mode?'goto':'tour'}" data-id="${esc(e.id)}"${canWrite||e.mode?'':' disabled'}><span>${day(e.date)}</span>${body}</button></li>`}).join('')}</ul>`:'<p>Nessun risultato in questo periodo.</p>');
}
function vPlayers(){
  return `<div class="top"><div><h1>Giocatori</h1><p>Assidui e occasionali giocano con le stesse regole. La posizione iniziale serve solo finché non c'è un primo torneo.</p></div>${canWrite?'<button class="btn go" id="ap" data-do="addp">Aggiungi giocatore</button>':''}</div><ul class="list">${[...D.players].sort((a,b)=>(a.seed||999)-(b.seed||999)||a.name.localeCompare(b.name)).map(p=>`<li><button class="item" id="p-${esc(p.id)}" data-do="addp" data-id="${esc(p.id)}"${canWrite?'':' disabled'}><span>${p.seed||'NC'}</span><b>${esc(p.name)}</b><span class="n">${canWrite?'Modifica':''}</span></button></li>`).join('')}</ul>`;
}
const PL=['Vincitore','Finalista','Terzo','Quarto','Dal 5° all\'8°','Dal 9° in poi'],WL=['Il numero 1','Il numero 2 o 3','Il numero 4 o 5','Dal 6 al 10','Dall\'11 in poi, o senza posizione'],CL=['Slam, 8 o più giocatori','Open, da 5 a 7','Challenger, fino a 4'];
function vRules(){
  const r=R(),t=(h,l,v)=>`<section><h2>${h}</h2><table>${l.map((x,i)=>`<tr><td>${x}</td><td>${v(i)}</td></tr>`).join('')}</table></section>`;
  return `<div class="top"><div><h1>Regole</h1><p>${r.mode==='52'?'Contano gli ultimi 12 mesi, come nel ranking ATP.':'Si riparte tutti da zero punti ogni gennaio.'}</p></div>${owner&&Store.mode!=='copia'?'<div class="acts"><button class="btn" id="er" data-do="rules">Modifica i punti</button><button class="btn" id="rs" data-do="start">Ricomincia da capo</button></div>':''}</div>
  <div class="rules">${t('Chi vince una sfida',WL,i=>num(r.wins[i]))}${t('Chi vince un torneo',CL,i=>num(r.cats[i]))}${t('Quota per piazzamento',PL,i=>r.shares[i]+'%')}</div>
  <div class="text"><p>Per ognuno contano i ${r.bestT} migliori tornei e le ${r.bestM} migliori sfide. A pari punti è davanti chi ne ha di più nei tornei, poi chi ha vinto più sfide.</p><p>Una sfida è ufficiale se i due lo dichiarano nel gruppo prima di giocare. La durata la decidete voi: un set, due, tre o più, i punti non cambiano.</p><p>Chi perde prende comunque ${r.lose} punti. Chi si ritira a partita iniziata perde.</p><p>Finché non c'è un torneo valgono le posizioni finali dell'anno prima o, il primo anno, quelle iniziali. Chi non ne ha una vale ${r.wins[4]} punti.</p><p>La posizione dell'avversario è quella del giorno della partita. Correggere un risultato vecchio ricalcola anche quelli successivi.</p><p>La stessa coppia può giocare ${r.pairMax} sfide valide a trimestre: le altre restano nell'elenco con zero punti. </p><p>Nei tornei conta il piazzamento finale, non le singole partite. I punti arrivano quando il torneo è finito. Chi esce allo stesso turno ha lo stesso piazzamento. Nei gironi contano le vittorie, poi lo scontro diretto se sono pari in due, la differenza set e la differenza game.</p></div>`;
}

// ---- pannelli
function open(kind,id,html,draft){
  cur={kind,id};dlg.innerHTML=html;if(!dlg.open)dlg.showModal();
  if(draft)for(const [k,v] of Object.entries(draft)){const e=$(k);if(e)e.value=v}
}
const headr=t=>`<div class="dh"><h2 id="dlgT">${t}</h2><button type="button" class="txt" data-do="close">Chiudi</button></div>`;
const foot=(lab,del)=>`<p class="err" id="err" role="alert"></p><div class="df"><button class="btn go" id="ok">${lab}</button>${del?'<button type="button" class="txt" id="del" data-do="del">Elimina</button>':''}</div>`;
const opts=v=>'<option value="">Scegli</option>'+[...D.players].sort((a,b)=>a.name.localeCompare(b.name)).map(p=>`<option value="${esc(p.id)}"${p.id===v?' selected':''}>${esc(p.name)}</option>`).join('');
const tour=()=>D.tours.find(t=>t.id===tid());
const setCell=(w,i,v='')=>`<input id="s${w}${i}" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="Game di chi ${w?'ha perso':'ha vinto'}, set ${i+1}" value="${v}">`;
function board(m,n,win,lose){
  const s=m?.sets||[];n=Math.max(n,s.length);const R=[...Array(n).keys()];
  return `<div class="sb" id="sb" style="--n:${n}"><span>Set</span>${R.map(i=>`<span>${i+1}°</span>`).join('')}<label>Ha vinto<select id="win">${win}</select></label>${R.map(i=>setCell(0,i,s[i]?.[0])).join('')}<label>Ha perso<select id="lose">${lose}</select></label>${R.map(i=>setCell(1,i,s[i]?.[1])).join('')}</div>
  <div class="df"><button type="button" class="txt" data-do="addset"${n>=5?' hidden':''}>Aggiungi un set</button><span class="mut">Il punteggio è facoltativo.</span></div>`;
}
function addSet(){
  const v=Object.fromEntries([...$('sb').querySelectorAll('input,select')].map(e=>[e.id,e.value])),n=$('sb').querySelectorAll('input').length/2+1,w=$('win').innerHTML,l=$('lose').innerHTML;
  const d=document.createElement('div');d.innerHTML=board(null,n,w,l);$('sb').nextElementSibling.replaceWith(d.children[1]);$('sb').replaceWith(d.children[0]);
  for(const k in v)$(k).value=v[k];$('s0'+(n-1)).focus();
}
function matchForm(id){
  const m=D.matches.find(x=>x.id===id);
  open('match',id,`<form novalidate>${headr(m?'Correggi la sfida':'Registra una sfida')}<label>Data<input type="date" id="date" max="${today()}" value="${m?.date||today()}"></label>${board(m,3,opts(m?.win),opts(m?.lose))}
  <p class="prev" id="prev" aria-live="polite"></p>${foot('Salva la sfida',m)}</form>`);prev();
}
function gameForm(key){
  const t=tour(),g=outcome(t).all.find(x=>x.key===key);if(!g?.a||!g?.b)return;
  const o=(sel,first)=>`<option value="">${first}</option>`+[g.a,g.b].map(p=>`<option value="${esc(p)}"${p===sel?' selected':''}>${esc(pname(p))}</option>`).join('');
  open('game',key,`<form novalidate>${headr(esc(pname(g.a))+' – '+esc(pname(g.b)))}${t.note?`<p class="mut">${esc(t.note)}</p>`:''}${board(g.rec,1,o(g.rec?.win,'Scegli'),o(g.rec?.lose,'Scegli'))}${foot('Salva la partita',g.rec)}</form>`);
}
function readMatch(){
  const n=$('sb').querySelectorAll('input').length/2,sets=[];let e='';
  for(let i=0;i<n;i++){const a=$('s0'+i).value.trim(),b=$('s1'+i).value.trim();if(!a&&!b)continue;if(!/^\d+$/.test(a)||!/^\d+$/.test(b)||sets.length!==i){e='Completa i game di ogni set, a partire dal primo.';break}sets.push([+a,+b])}
  const m={date:$('date')?.value,win:$('win').value,lose:$('lose').value,sets};
  if($('date')&&!m.date)e='Scegli la data.';else if($('date')&&m.date>today())e='La data è nel futuro.';else if(!m.win||!m.lose)e='Scegli chi ha vinto e chi ha perso.';else if(m.win===m.lose)e='Servono due giocatori diversi.';
  else if(!e&&sets.filter(s=>s[0]<s[1]).length>sets.filter(s=>s[0]>s[1]).length)e='Con questo punteggio non ha vinto '+pname(m.win)+': controlla i game o scambia i nomi.';
  return{m,e};
}
function prev(){
  if(cur?.kind==='match'){
    const {m}=readMatch(),p=$('prev');if(!m.win||!m.lose||m.win===m.lose||!m.date){p.textContent='Scegli i giocatori per vedere quanti punti vale.';return}
    const old=D.matches.find(x=>x.id===cur.id),t={...m,id:'_new',at:old?.at||Date.now()},i=replay(D.players,[...D.matches.filter(x=>x.id!==cur.id),t],D.tours,R()).info._new;
    p.textContent=i.over?'Questa coppia ha già giocato le sfide valide del trimestre: varrà zero punti.':`${pname(m.win)} prende ${num(i.w)} punti, ${pname(m.lose)} ne prende ${num(i.l)}.`;
  }
}
// ---- creazione e modifica di un torneo
const MODES={tabellone:'Eliminazione diretta',misto:'Gironi e fase finale',girone:'Girone unico','':'Solo piazzamenti finali'};
let T=null;
const rankOrder=l=>{const o=G.table(today()).rows.sort((a,b)=>(a.ch||999)-(b.ch||999)).map(x=>x.id);return[...l].sort((a,b)=>o.indexOf(a)-o.indexOf(b))};
function tourForm(id){
  const t=D.tours.find(x=>x.id===id);
  T={id,mode:t?t.mode||'':Store.v<2?'':'tabellone',res:{...t?.results},ng:t?.mode==='misto'?t.groups.length:2,q:t?.q||2,third:t?!!t.third:true,lock:!!t?.mode&&outcome(t).played>0,pick:null,closed:!!t?.closed,
    order:!t?[]:t.mode==='tabellone'?fromSlots(t.slots):t.mode?fromGroups(t.groups):[]};
  if(t?.mode==='misto'){T.ngW=T.ng;T.qW=T.q}
  open('tour',id,`<form novalidate>${headr(t?'Modifica il torneo':'Registra un torneo')}<label>Nome<input id="name" maxlength="60" autocomplete="off" value="${esc(t?.name)}"></label>
  <div class="two"><label>Data<input type="date" id="date" value="${t?.date||today()}"></label><label>Categoria<select id="cat"><option value="">Automatica</option>${CATS.map((c,i)=>`<option value="${i}"${t?.cat===i?' selected':''}>${c} ${num(R().cats[i])}</option>`).join('')}</select></label></div>
  <label>Formato<select id="mode"${T.lock||Store.v<2?' disabled':''}>${Object.entries(MODES).map(([k,l])=>`<option value="${k}"${k===T.mode?' selected':''}>${l}</option>`).join('')}</select></label>
  <label id="noteL">Formula di gioco<input id="tnote" maxlength="120" autocomplete="off" list="fg" placeholder="Set singolo, killer point sul 40-40" value="${esc(t?.note)}"><datalist id="fg"><option value="Set singolo, killer point sul 40-40"><option value="Al meglio dei 3 set"></datalist></label>
  <div id="tf" class="box"></div><p class="prev" id="prev" aria-live="polite"></p>${foot(t?'Salva':'Crea il torneo',t)}</form>`);drawTour();
}
function drawTour(){
  const f=$('tf'),n=T.order.length,byName=[...D.players].sort((a,b)=>a.name.localeCompare(b.name));$('noteL').hidden=!T.mode;
  if(!T.mode){const mx=Math.max(D.players.length,...Object.values(T.res));
    f.innerHTML=`<p class="mut">Lascia vuoto chi non ha giocato. Chi esce allo stesso turno ha lo stesso piazzamento.</p><div class="pl">${byName.map(p=>`<label for="pl-${esc(p.id)}">${esc(p.name)}</label><select id="pl-${esc(p.id)}" data-pl="${esc(p.id)}"><option value=""></option>${Array.from({length:mx},(_,i)=>`<option value="${i+1}"${T.res[p.id]===i+1?' selected':''}>${i+1}°</option>`).join('')}</select>`).join('')}</div>`;
  }else{
    const third=`<label class="chk"><input type="checkbox" id="third"${T.third?' checked':''}>Finale per il terzo posto</label>`;
    if(T.lock)f.innerHTML=(T.mode==='girone'?'':third)+'<p class="mut">Ci sono già partite registrate, quindi giocatori e abbinamenti non si possono più cambiare.</p>';
    else{
      const mg=Math.max(2,Math.min(8,Math.floor(n/2)));T.ng=Math.min(T.ngW||T.ng,mg);const mq=Math.max(1,Math.min(4,Math.floor(n/T.ng)));T.q=Math.min(T.qW||2,mq);
      const sel=(i,l,a,b,v)=>`<label>${l}<select id="${i}">${Array.from({length:b-a+1},(_,k)=>`<option${k+a===v?' selected':''}>${k+a}</option>`).join('')}</select></label>`,slot=p=>`<button type="button" class="slot${T.pick===p?' on':''}" data-do="pick" data-id="${esc(p)}">${esc(pname(p))}</button>`;
      const ok=n>=3&&(T.mode!=='misto'||n>=4);
      f.innerHTML=`<fieldset><legend>Chi gioca${n?`: ${n}`:''}</legend><div class="who2">${byName.map(p=>`<label class="chk"><input type="checkbox" data-in="${esc(p.id)}"${T.order.includes(p.id)?' checked':''}>${esc(p.name)}</label>`).join('')}</div><button type="button" class="txt" data-do="all">${n===D.players.length?'Togli tutti':'Seleziona tutti'}</button></fieldset>
      <div class="addn"><label>Manca qualcuno?<input id="newp" maxlength="40" autocomplete="off" placeholder="Nome"></label><button type="button" class="btn" data-do="newp">Aggiungi</button></div>
      ${T.mode==='misto'&&ok?`<div class="two">${sel('ng','Gironi',2,mg,T.ng)}${sel('q','Passano per girone',1,mq,T.q)}</div>`:''}${T.mode==='girone'?'':third}
      ${ok?`<div><h3>${T.mode==='girone'?'Calendario':'Abbinamenti'}</h3>${T.mode==='girone'?'<p class="mut">Ognuno gioca contro tutti gli altri.</p>':`<p class="mut">Tocca due nomi per scambiarli.</p><div class="df"><button type="button" class="txt" data-do="draw">Sorteggia</button><button type="button" class="txt" data-do="seeds">Teste di serie dalla classifica</button></div>
      <div class="comp">${T.mode==='tabellone'?(s=>s.map((_,i)=>i%2?'':`<div>${s[i]?slot(s[i]):''}<small>${s[i]&&s[i+1]?'contro':'riposa al primo turno'}</small>${s[i+1]?slot(s[i+1]):''}</div>`).join(''))(toSlots(T.order)):toGroups(T.order,T.ng).map((g,i)=>`<div class="gr"><b>Girone ${String.fromCharCode(65+i)}</b>${g.map(slot).join('')}</div>`).join('')}</div>`}</div>`:''}`;
    }
  }
  tourPrev();
}
function tourPrev(){
  const n=T.mode?T.order.length:Object.keys(T.res).length,c=$('cat').value===''?autoCat(n):+$('cat').value;let g='';
  if(T.mode&&n>=3&&!T.lock){const t=tourData();if(!t.e)g=` Da giocare: ${outcome(t.t).total} partite.`}
  $('prev').textContent=n?`${n} ${n===1?'giocatore':'giocatori'}: ${CATS[c]}, ${num(R().cats[c])} punti a chi vince.${g}`:T.mode?'Scegli chi gioca.':'Indica il piazzamento di chi ha giocato.';
}
function tourData(){
  const t={name:$('name').value.trim(),date:$('date').value,cat:$('cat').value===''?-1:+$('cat').value},n=T.order.length;
  if(!T.mode){const v=Object.values(T.res);return{t:{...t,results:T.res},e:v.length<3?'Servono almeno 3 giocatori con un piazzamento.':v.filter(x=>x===1).length!==1?'Serve un solo vincitore.':t.date>today()?'La data è nel futuro.':''}}
  const old=D.tours.find(x=>x.id===T.id);Object.assign(t,{mode:T.mode,note:$('tnote').value.trim(),third:T.mode!=='girone'&&T.third,closed:T.closed});
  if(T.lock)Object.assign(t,old.slots?{slots:old.slots}:{groups:old.groups,q:old.q});
  else if(n<3||(T.mode==='misto'&&n<4))return{t,e:`Servono almeno ${T.mode==='misto'?4:3} giocatori.`};
  else if(n>64||(T.mode==='girone'&&n>12))return{t,e:T.mode==='girone'?'In un girone unico al massimo 12 giocatori.':'Al massimo 64 giocatori.'};
  else if(T.mode==='tabellone')t.slots=toSlots(T.order);else{t.groups=T.mode==='girone'?[T.order]:toGroups(T.order,T.ng);t.q=T.mode==='girone'?1:T.q}
  return{t,e:''};
}
async function addNew(){
  const e=$('newp'),n=e.value.trim();if(!n)return e.focus();
  const have=D.players.find(p=>p.name.toLowerCase()===n.toLowerCase());
  if(have){if(!T.order.includes(have.id))T.order.push(have.id);drawTour();return $('newp').focus()}
  e.disabled=true;fail('');
  try{const id=await Store.save('players',null,{name:n,seed:null});D.players=[...D.players,{id,name:n,seed:null}];G=replay(D.players,D.matches,D.tours,R());T.order.push(id);drawTour();$('newp').focus()}catch(x){e.disabled=false;fail(why(x))}
}
// ---- pagina di un torneo
function vTour(){
  const t=tour();if(!t)return '<h1>Torneo non trovato</h1><p><a class="live" href="#risultati">Torna ai risultati</a></p>';
  const i=G.info[t.id],o=i.o,w=canWrite,nm=(id,l)=>id?esc(pname(id)):`<span class="tbd">${esc(l||'da definire')}</span>`;
  const sc=(m,p)=>m.rec?m.rec.sets.map(s=>`<i>${m.rec.win===p?s[0]:s[1]}</i>`).join('')||(m.w===p?'<i>V</i>':''):'';
  const box=m=>m.bye?`<div class="gm bye"><span>${nm(m.a||m.b,m.la||m.lb)}</span><small>riposa</small></div>`:`<button class="gm" id="g-${m.key}" data-do="game" data-id="${m.key}"${w&&m.a&&m.b?'':' disabled'}>${[[m.a,m.la],[m.b,m.lb]].map(([p,l])=>`<span class="${m.w&&m.w===p?'w':''}"><span>${nm(p,l)}</span><span class="sc">${p?sc(m,p):''}</span></span>`).join('')}</button>`;
  const res=Object.entries(o.results).sort((a,b)=>a[1]-b[1]||pname(a[0]).localeCompare(pname(b[0])));
  const lead=i.open?`In corso: giocate ${o.played} partite su ${o.total}. I punti arrivano alla fine.`:o.done?`Ha vinto ${pname(res[0][0])}.`:'Chiuso prima della fine: chi era ancora in gioco ha il piazzamento raggiunto.';
  return `<div class="top"><div><p><a class="live" href="#risultati">Risultati</a></p><h1>${esc(t.name)}</h1><p>${day(t.date)} ${t.date.slice(0,4)}, ${CATS[i.cat]} con ${o.players.length} giocatori${t.note?`. ${esc(t.note)}`:''}</p><p>${esc(lead)}</p></div>${w?`<div class="acts"><button class="btn" id="te" data-do="tour" data-id="${esc(t.id)}">Modifica</button>${o.canClose?`<button class="btn" id="tc" data-do="close-t">${t.closed?'Riapri':'Chiudi adesso'}</button>`:''}</div>`:''}</div>
  ${w&&i.open?'<p class="hint">Tocca una partita per scrivere il risultato.</p>':''}
  ${o.groups.length?`<div class="grs">${o.groups.map((g,k)=>`<section><h2>${o.groups.length>1?'Girone '+String.fromCharCode(65+k):'Classifica del girone'}</h2><table class="gt"><thead><tr><th></th><th>Giocatore</th><th>V</th><th>P</th><th>Set</th><th>Game</th></tr></thead><tbody>${g.rows.map((r,n)=>`<tr${o.groups.length>1&&n<t.q?' class="in"':''}><td>${n+1}</td><td>${esc(pname(r.id))}</td><td>${r.w}</td><td>${r.l}</td><td>${r.sd>0?'+':''}${r.sd}</td><td>${r.gd>0?'+':''}${r.gd}</td></tr>`).join('')}</tbody></table><div class="gl">${g.ms.map(box).join('')}</div></section>`).join('')}</div>`:''}
  ${o.rounds.length?`${o.groups.length?'<h2 class="ff">Fase finale</h2>':''}<div class="bk" id="bk" tabindex="0" aria-label="Tabellone">${o.rounds.map((r,k)=>`<div class="rd"><h3>${roundName(r.length*2)}</h3><div class="ms${k?' nx':''}">${r.reduce((a,m,x)=>(x%2?a.at(-1).push(m):a.push([m]),a),[]).map(p=>`<div class="pr${p.length>1?' two2':''}">${p.map(m=>`<div class="ce">${box(m)}</div>`).join('')}</div>`).join('')}</div></div>`).join('')}</div>${o.third?`<div class="th"><h3>Finale per il terzo posto</h3>${box(o.third)}</div>`:''}`:''}
  ${i.open?'':`<h2 class="ff">Punti assegnati</h2><ul class="list">${res.map(([p,n])=>`<li class="fin"><span>${n}°</span><b>${esc(pname(p))}</b><b>${num(i.pts[p])}</b></li>`).join('')}</ul>`}`;
}
function upgradeForm(){
  let sql='';fetch('database/schema.sql',{cache:'no-cache'}).then(r=>r.ok?r.text():'').then(t=>{sql=t;const b=$('cs');if(b){b.disabled=!t;b.textContent=t?'Copia il testo':'Testo non disponibile'}});
  open('up',null,`<div class="box">${headr('Aggiorna l\'archivio')}<p>I giocatori e i risultati restano al loro posto, e i codici già dati continuano a valere.</p><button class="btn go" id="cs" disabled>Preparo il testo…</button><ol><li>Copia il testo con il pulsante qui sopra.</li><li>Apri il tuo progetto su Supabase, poi <b>SQL Editor</b> e una pagina vuota.</li><li>Incolla e premi <b>Run</b>. Alla fine deve dire che esiste già un organizzatore: va bene così.</li><li>Torna qui e ricarica la pagina.</li></ol></div>`);
  $('cs').onclick=async()=>{try{await navigator.clipboard.writeText(sql);$('cs').textContent='Copiato'}catch{$('cs').textContent='Copia non riuscita'}};
}
function playerForm(id,draft){
  const p=D.players.find(x=>x.id===id),used=p&&(D.matches.some(m=>m.win===id||m.lose===id)||D.tours.some(t=>tourPlayers(t).includes(id)));
  open('addp',id,`<form novalidate>${headr(p?'Modifica giocatore':'Aggiungi giocatore')}<label>Nome<input id="name" maxlength="40" autocomplete="off" value="${esc(p?.name)}"></label><label>Posizione iniziale<input id="seed" inputmode="numeric" maxlength="2" autocomplete="off" value="${p?.seed||''}"><small>Facoltativa. Senza, batterlo vale il minimo fino al primo torneo.</small></label>${used?'<p class="mut">Ha già dei risultati, quindi si può rinominare ma non eliminare.</p>':''}${foot('Salva',p&&!used)}</form>`,draft);
}
function startForm(draft){
  open('start',null,`<form novalidate>${headr('Inizia con i vostri nomi')}<label>Giocatori, uno per riga<textarea id="names" rows="9"></textarea><small>Dal più forte al meno forte: la riga è la posizione iniziale.</small></label><label class="chk"><input type="checkbox" id="pari">Partiamo tutti alla pari, l'ordine non conta</label>${D.players.length?'<p>Si cancellano tutti i giocatori e i risultati presenti ora, per tutti.</p>':''}${foot(D.players.length?'Cancella e inizia':'Inizia')}</form>`,draft?.names!=null?draft:null);
}
function rulesForm(_,draft){
  const r=R(),f=(id,l,v)=>`<label for="${id}">${l}</label><input id="${id}" inputmode="numeric" maxlength="5" autocomplete="off" value="${v}">`,g=(h,k,l)=>`<h2>${h}</h2><div class="pl">${l.map((x,i)=>f(k+i,x,r[k][i])).join('')}</div>`;
  open('rules',null,`<form novalidate>${headr('Modifica i punti')}<label>Periodo<select id="mode"><option value="stagione">Stagione, da gennaio</option><option value="52"${r.mode==='52'?' selected':''}>Ultime 52 settimane</option></select></label><div class="pl">${f('bestT','Tornei che contano',r.bestT)+f('bestM','Sfide che contano',r.bestM)+f('pairMax','Sfide valide per coppia a trimestre',r.pairMax)+f('lose','Punti a chi perde',r.lose)}</div>${g('Chi vince una sfida','wins',WL)+g('Chi vince un torneo','cats',CL)+g('Quota % per piazzamento','shares',PL)}<p class="mut">I nuovi valori ricalcolano anche i risultati già inseriti.</p>${foot('Salva le regole')}</form>`,draft);
}
function playerCard(id){
  const r=G.table(viewDate()).rows.find(x=>x.id===id);if(!r)return;
  open('player',id,`<div class="box">${headr(esc(r.name))}<p>${num(r.pts)} punti: ${num(r.tp)} dai tornei, ${num(r.mp)} dalle sfide.<br>Sfide: ${r.w} vinte, ${r.l} perse. Batterlo oggi vale ${num(r.worth)} punti.</p>${r.list.length?`<ul class="res">${r.list.map(s=>{const e=G.ev.find(x=>x.id===s.e);return `<li${s.used?'':' class="no"'}><span>${s.k==='T'?`${esc(e.name)}, ${s.pl}°`:s.won?'Batte '+esc(pname(e.lose)):'Perde con '+esc(pname(e.win))}<br><small>${day(s.d)}${s.used?'':', non conta: ha risultati migliori'}</small></span><b>${num(s.pts)}</b></li>`}).join('')}</ul>`:'<p class="mut">Nessun risultato in questo periodo.</p>'}</div>`);
}
function loginForm(){
  if(!Store.me)return open('login',null,`<form novalidate>${headr('Entra')}<label>Il tuo codice<input id="code" autocomplete="off" autocapitalize="off" spellcheck="false"><small>È nel link personale che ti ha mandato l'organizzatore: basta aprirlo una volta su questo dispositivo.</small></label>${foot('Entra')}</form>`);
  open('me',null,`<div class="box">${headr(esc(Store.me.nome))}<p>Puoi registrare e correggere i risultati da questo dispositivo.</p>${owner?'<button class="btn go" data-do="access">Gestisci gli accessi</button>':''}<button class="txt" data-do="out">Esci da questo dispositivo</button></div>`);
}
async function accessForm(fresh){
  open('access',null,`<form novalidate>${headr('Accessi')}<p>Ogni giocatore riceve un link personale. Chi lo apre può registrare risultati, quindi mandalo in privato.</p><label>Nome<input id="name" maxlength="40" autocomplete="off"><small>Se il nome c'è già, il vecchio link smette di funzionare.</small></label>${foot('Crea il link')}</form><div class="box" style="margin-top:20px">${fresh?`<div class="prev"><b>Link di ${esc(fresh.n)}</b><p class="link" id="lnk">${esc(fresh.u)}</p><button class="txt" data-do="cplink">Copia il link</button><p class="mut">Copialo adesso: dopo non sarà più visibile.</p></div>`:''}<ul class="res" id="acl"></ul></div>`);
  try{const l=await Store.accessi();if($('acl'))$('acl').innerHTML=l.map(a=>`<li><span>${esc(a.nome)}</span>${a.admin?'<small>organizzatore</small>':`<button class="txt" data-do="revoke" data-id="${esc(a.id)}">Togli</button>`}</li>`).join('')}catch(x){fail(why(x))}
}
const FORMS={game:gameForm,match:matchForm,tour:tourForm,addp:playerForm,start:()=>startForm(),rules:rulesForm,player:playerCard,login:loginForm,access:()=>accessForm()};

// ---- salvataggi
const fail=t=>{const e=$('err');if(e)e.textContent=t};
const ERR={codice_non_valido:'Il codice non è valido o è stato sostituito. Chiedi un nuovo link all\'organizzatore.',solo_organizzatore:'Può farlo solo l\'organizzatore.',nome_gia_usato:'Questo nome è già usato.',giocatore_con_risultati:'Ha dei risultati, quindi non si può eliminare.',non_trovato:'Nel frattempo qualcuno lo ha eliminato. Chiudi e riprova.',dati_non_validi:'Dati non accettati: controlla i campi.',nome_non_valido:'Scrivi un nome, massimo 40 caratteri.'};
const why=x=>ERR[x?.code]||'Non salvato: la connessione non risponde. Riprova.';
async function save(fn,after){
  const b=$('ok');b.disabled=true;fail('');
  try{await fn();dlg.close();await refresh();after?.()}
  catch(x){b.disabled=false;fail(why(x))}
}
dlg.addEventListener('submit',async ev=>{
  ev.preventDefault();const {kind,id}=cur;
  if(kind==='login'){const c=$('code').value.trim().replace(/^.*#entra=/,'');if(!c)return fail('Incolla il codice o il link.');$('ok').disabled=true;try{await Store.login(c);dlg.close();await refresh()}catch(x){$('ok').disabled=false;fail(x?.code==='rete'?'La connessione non risponde. Riprova.':why(x))}return}
  if(kind==='access'){const n=$('name').value.trim();if(!n)return fail('Scrivi il nome.');$('ok').disabled=true;try{const c=await Store.crea(n);accessForm({n,u:location.origin+location.pathname+'#entra='+c})}catch(x){$('ok').disabled=false;fail(why(x))}return}
  if(kind==='match'){
    const {m,e}=readMatch();if(e)return fail(e);
    save(()=>Store.save('matches',id,m));
  }else if(kind==='game'){
    const {m,e}=readMatch();if(e)return fail(e);delete m.date;save(()=>Store.saveGame(tid(),id,m));
  }else if(kind==='tour'){
    const {t,e}=tourData();if(!t.name)return fail('Scrivi il nome del torneo.');if(!t.date)return fail('Scegli la data.');if(e)return fail(e);
    let nid;save(async()=>{nid=await Store.save('tournaments',id,t)},()=>{if(!id&&t.mode)location.hash='torneo-'+nid});
  }else if(kind==='addp'){
    const name=$('name').value.trim(),seed=$('seed').value.trim();
    if(!name)return fail('Scrivi il nome.');if(D.players.some(p=>p.id!==id&&p.name.toLowerCase()===name.toLowerCase()))return fail('C\'è già un giocatore con questo nome.');
    if(seed&&!(+seed>=1))return fail('La posizione è un numero da 1 in su.');if(seed&&D.players.some(p=>p.id!==id&&p.seed===+seed))return fail('Questa posizione iniziale è già occupata.');
    save(()=>Store.save('players',id,{name,seed:seed?+seed:null}));
  }else if(kind==='start'){
    const n=$('names').value.split('\n').map(s=>s.trim().slice(0,40)).filter(Boolean);
    if(n.length>60)return fail('Al massimo 60 giocatori.');if(n.length<2)return fail('Scrivi almeno due nomi, uno per riga.');if(new Set(n.map(s=>s.toLowerCase())).size<n.length)return fail('C\'è un nome ripetuto.');
    const pari=$('pari').checked;save(()=>Store.restart(n,pari));
  }else if(kind==='rules'){
    const c={mode:$('mode').value},bad=[];const v=k=>{const x=$(k).value.trim();if(!/^\d+$/.test(x))bad.push(k);return +x};
    for(const k of['bestT','bestM','pairMax','lose'])c[k]=v(k);for(const k of['wins','cats','shares'])c[k]=DEF[k].map((_,i)=>v(k+i));
    if(bad.length){$(bad[0]).focus();return fail('Usa solo numeri interi, senza lasciare campi vuoti.')}
    save(()=>Store.save('config',null,c));
  }
});
let armed=0;
async function act(b){
  const k=b.dataset.do,id=b.dataset.id||null;
  if(k==='close')dlg.close();
  else if(k==='del'){if(!armed){armed=1;b.textContent='Tocca ancora per eliminare';return}
    const c={match:'matches',tour:'tournaments',addp:'players'}[cur.kind],i=cur.id;if(cur.kind==='game')save(()=>Store.saveGame(tid(),i,null));else save(()=>Store.del(c,i),()=>{if(tid())location.hash='risultati'})}
  else if(k==='copy'){const t=G.table(viewDate()).rows.filter(r=>r.pts).map(r=>`${r.pos}. ${r.name} ${num(r.pts)}`).join('\n');try{await navigator.clipboard.writeText(t);b.textContent='Copiata'}catch{b.textContent='Copia non riuscita'}}
  else if(k==='goto')location.hash='torneo-'+id;
  else if(k==='addset')addSet();
  else if(k==='all'){T.order=T.order.length===D.players.length?[]:rankOrder(D.players.map(p=>p.id));T.pick=null;drawTour()}
  else if(k==='draw'){for(let i=T.order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[T.order[i],T.order[j]]=[T.order[j],T.order[i]]}T.pick=null;drawTour()}
  else if(k==='seeds'){T.order=rankOrder(T.order);T.pick=null;drawTour()}
  else if(k==='pick'){if(T.pick&&T.pick!==id){const a=T.order.indexOf(T.pick),c=T.order.indexOf(id);[T.order[a],T.order[c]]=[T.order[c],T.order[a]];T.pick=null}else T.pick=T.pick===id?null:id;drawTour()}
  else if(k==='newp')addNew();
  else if(k==='close-t'){const t=tour(),{id:i,by,at,m,results,...d}=t;b.disabled=true;try{await Store.save('tournaments',i,{...d,closed:!t.closed})}catch(x){b.textContent='Non salvato, riprova'}refresh()}
  else if(k==='out'){Store.logout();dlg.close();refresh()}
  else if(k==='cplink'){try{await navigator.clipboard.writeText($('lnk').textContent);b.textContent='Copiato'}catch{b.textContent='Copia non riuscita: selezionalo a mano'}}
  else if(k==='revoke'){if(b.dataset.ok!=='1'){b.dataset.ok='1';b.textContent='Tocca ancora per togliere';return}try{await Store.togli(id);accessForm()}catch(x){fail(why(x))}}
  else{armed=0;if(!canWrite&&['match','tour','addp','game'].includes(k))return loginForm();if((k==='match'||k==='tour')&&D.players.length<2)return FORMS.addp(null);FORMS[k](id)}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-do]');if(b)act(b);else if(e.target===dlg)dlg.close()});
dlg.addEventListener('input',e=>{if(cur?.kind==='match')prev();
  if(cur?.kind==='game'){const w=$('win'),l=$('lose'),s=e.target===w?[w,l]:e.target===l?[l,w]:null;if(s)s[1].value=s[0].value?[...s[1].options].find(o=>o.value&&o.value!==s[0].value).value:''}});
dlg.addEventListener('change',e=>{const x=e.target;if(cur?.kind!=='tour'||!T)return;
  if(x.id==='mode'){T.mode=x.value;T.pick=null;drawTour()}else if(x.id==='ng'||x.id==='q'){T[x.id+'W']=+x.value;T.pick=null;drawTour()}else if(x.id==='third'){T.third=x.checked;tourPrev()}else if(x.id==='cat')tourPrev();
  else if(x.dataset.in){const p=x.dataset.in,y=dlg.scrollTop;T.order=x.checked?rankOrder([...T.order,p]):T.order.filter(q=>q!==p);T.pick=null;drawTour();dlg.scrollTop=y;dlg.querySelector(`[data-in="${CSS.escape(p)}"]`)?.focus({preventScroll:true})}
  else if(x.dataset.pl){if(x.value)T.res[x.dataset.pl]=+x.value;else delete T.res[x.dataset.pl];tourPrev()}});
dlg.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='newp'){e.preventDefault();addNew()}});dlg.addEventListener('close',()=>{cur=null;armed=0;render()});
main.addEventListener('change',e=>{if(e.target.id==='season'){season=e.target.value;render()}});
addEventListener('hashchange',()=>{render();if(tid()&&ready()&&!tour())refresh();scrollTo(0,0)});

// ---- caricamento: all'apertura, dopo ogni modifica, al ritorno sulla pagina e ogni minuto
async function refresh(){
  try{const d=await Store.load();D.players=d.players;D.matches=d.matches;D.tours=d.tournaments;D.cfg=d.config||{};off=false}catch{off=true}
  canWrite=Store.mode==='demo'||(Store.mode==='online'&&!!Store.me);owner=canWrite&&!!Store.me?.admin;
  if(!dlg.open)render();else note();
}
addEventListener('visibilitychange',()=>{if(!document.hidden&&Store.mode!=='demo')refresh()});
setInterval(()=>{if(!document.hidden&&Store.mode!=='demo')refresh()},60000);
Store.init().then(refresh,()=>{off=true;render()});
}
