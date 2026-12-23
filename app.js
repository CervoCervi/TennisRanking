{
const $=i=>document.getElementById(i),main=$('main'),dlg=$('dlg');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>Number(n).toLocaleString('it-IT',{useGrouping:'always'});
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const MES=['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'];
const day=d=>+d.slice(8)+' '+MES[+d.slice(5,7)-1];
const D={players:null,matches:null,tours:null,cfg:{}};
let canWrite=false,owner=false,season=null,off=false,cur=null,G=null;
const V={classifica:vRank,risultati:vResults,giocatori:vPlayers,regole:vRules};
const view=()=>V[location.hash.slice(1)]?location.hash.slice(1):'classifica';
const R=()=>({...DEF,...D.cfg});
const pname=id=>D.players.find(p=>p.id===id)?.name||'Giocatore rimosso';
const ready=()=>D.players&&D.matches&&D.tours;
const years=()=>[...new Set([today().slice(0,4),...D.matches.map(m=>m.date.slice(0,4)),...D.tours.map(t=>t.date.slice(0,4))])].sort().reverse();
const viewDate=()=>R().mode==='52'?today():(season||today().slice(0,4))+'-12-31';
const setTxt=m=>(m.sets||[]).map(s=>s.join('-')).join(' ');

function render(){
  const v=view(),a=document.activeElement?.id;
  document.querySelectorAll('nav a').forEach(x=>x.hash==='#'+v?x.setAttribute('aria-current','page'):x.removeAttribute('aria-current'));
  note();
  if(!ready()){if(off)main.innerHTML='<h1>Non riesco a leggere la classifica</h1><p>Controlla la connessione e ricarica la pagina.</p>';return}
  G=replay(D.players,D.matches,D.tours,R());
  main.innerHTML=V[v]();
  if(a&&!dlg.open)$(a)?.focus({preventScroll:true});
}
function note(){
  let t='',b='',f=null;
  if(Store.mode==='copia')t='Archivio non raggiungibile: vedi la copia'+(Store.saved?' del '+day(Store.saved.slice(0,10)):'')+'. Per ora non si possono registrare risultati.';
  else if(off&&ready())t='Connessione interrotta: i dati potrebbero non essere aggiornati.';
  else if(Store.mode==='demo'){t='Versione dimostrativa: quello che scrivi si perde chiudendo la pagina.';b='Prova con i vostri nomi';f=()=>startForm()}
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
  return `${seasonSel()}<div class="top"><div><h1>Classifica</h1><p>${esc(lead)}</p></div>${acts()}</div>`+(rows.length?`
  <div class="court"><div class="lines" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>${rows.map(r=>`<button class="row" id="r-${esc(r.id)}" data-do="player" data-id="${esc(r.id)}"><span class="who"><em>${r.pos||'–'}</em><span><b>${esc(r.name)}</b><small>vale ${num(r.worth)}</small></span></span><span class="lane"><i class="ball" style="--x:${max?r.pts/max:0}"></i></span><span class="pt">${num(r.pts)}</span></button>`).join('')}</div>
  <div class="foot"><span>La pallina avanza con i punti. Sotto ogni nome, quanto vale batterlo. ${hasT?'':'Prima del primo torneo le sfide usano le posizioni iniziali.'}</span><button class="txt" id="cp" data-do="copy">Copia la classifica per il gruppo</button></div>`:'');
}
function vResults(){
  const y=viewDate(),[a,b]=R().mode==='52'?[addDays(y,-363),y]:[y.slice(0,4)+'-01-01',y];
  const ev=G.ev.filter(e=>e.date>=a&&e.date<=b).reverse();
  return `${seasonSel()}<div class="top"><div><h1>Risultati</h1><p>${canWrite?'Tocca un risultato per correggerlo o eliminarlo.':'Sfide e tornei, dal più recente.'}</p></div>${acts()}</div>`+(ev.length?`<ul class="list">${ev.map(e=>{const i=G.info[e.id];
    const body=e.k==='M'?`<span><b>${esc(pname(e.win))}</b> batte ${esc(pname(e.lose))}<small>${esc(setTxt(e))||'Senza punteggio'}${e.by?', inserita da '+esc(e.by):''}</small></span><span class="n">${i.over?'<small>oltre il limite,<br>0 punti</small>':`<b>+${num(i.w)}</b><small>+${num(i.l)}</small>`}</span>`
    :`<span><b>${esc(e.name)}</b><small>${Object.entries(e.results).sort((x,y)=>x[1]-y[1]).slice(0,3).map(([p,n])=>n+'° '+esc(pname(p))).join(', ')}</small></span><span class="n"><b>${CATS[i.cat]}</b><small>${num(R().cats[i.cat])}</small></span>`;
    return `<li><button class="item" id="e-${esc(e.id)}" data-do="${e.k==='M'?'match':'tour'}" data-id="${esc(e.id)}"${canWrite?'':' disabled'}><span>${day(e.date)}</span>${body}</button></li>`}).join('')}</ul>`:'<p>Nessun risultato in questo periodo.</p>');
}
function vPlayers(){
  return `<div class="top"><div><h1>Giocatori</h1><p>Assidui e occasionali giocano con le stesse regole. La posizione iniziale serve solo finché non c'è un primo torneo.</p></div>${canWrite?'<button class="btn go" id="ap" data-do="addp">Aggiungi giocatore</button>':''}</div><ul class="list">${[...D.players].sort((a,b)=>(a.seed||999)-(b.seed||999)||a.name.localeCompare(b.name)).map(p=>`<li><button class="item" id="p-${esc(p.id)}" data-do="addp" data-id="${esc(p.id)}"${canWrite?'':' disabled'}><span>${p.seed||'NC'}</span><b>${esc(p.name)}</b><span class="n">${canWrite?'Modifica':''}</span></button></li>`).join('')}</ul>`;
}
const PL=['Vincitore','Finalista','Terzo','Quarto','Dal 5° all\'8°','Dal 9° in poi'],WL=['Il numero 1','Il numero 2 o 3','Il numero 4 o 5','Dal 6 al 10','Dall\'11 in poi, o senza posizione'],CL=['Slam, 8 o più giocatori','Open, da 5 a 7','Challenger, fino a 4'];
function vRules(){
  const r=R(),t=(h,l,v)=>`<section><h2>${h}</h2><table>${l.map((x,i)=>`<tr><td>${x}</td><td>${v(i)}</td></tr>`).join('')}</table></section>`;
  return `<div class="top"><div><h1>Regole</h1><p>${r.mode==='52'?'Contano gli ultimi 12 mesi, come nel ranking ATP.':'Si riparte tutti da zero punti ogni gennaio.'}</p></div>${owner&&Store.mode!=='copia'?'<div class="acts"><button class="btn" id="er" data-do="rules">Modifica i punti</button><button class="btn" id="rs" data-do="start">Ricomincia da capo</button></div>':''}</div>
  <div class="rules">${t('Chi vince una sfida',WL,i=>num(r.wins[i]))}${t('Chi vince un torneo',CL,i=>num(r.cats[i]))}${t('Quota per piazzamento',PL,i=>r.shares[i]+'%')}</div>
  <div class="text"><p>Per ognuno contano i ${r.bestT} migliori tornei e le ${r.bestM} migliori sfide. A pari punti è davanti chi ne ha di più nei tornei, poi chi ha vinto più sfide.</p><p>Una sfida è ufficiale se i due lo dichiarano nel gruppo prima di giocare. Si gioca al meglio dei 3 set; il terzo può essere un super tie-break a 10.</p><p>Chi perde prende ${r.lose} punti, ${r.loseTight} se arriva al terzo set. Chi si ritira a partita iniziata perde.</p><p>Finché non c'è un torneo valgono le posizioni finali dell'anno prima o, il primo anno, quelle iniziali. Chi non ne ha una vale ${r.wins[4]} punti.</p><p>La posizione dell'avversario è quella del giorno della partita. Correggere un risultato vecchio ricalcola anche quelli successivi.</p><p>La stessa coppia può giocare ${r.pairMax} sfide valide a trimestre: le altre restano nell'elenco con zero punti. Le partite dentro un torneo non valgono come sfide.</p></div>`;
}

// ---- pannelli
function open(kind,id,html,draft){
  cur={kind,id};dlg.innerHTML=html;if(!dlg.open)dlg.showModal();
  if(draft)for(const [k,v] of Object.entries(draft)){const e=$(k);if(e)e.value=v}
}
const headr=t=>`<div class="dh"><h2 id="dlgT">${t}</h2><button type="button" class="txt" data-do="close">Chiudi</button></div>`;
const foot=(lab,del)=>`<p class="err" id="err" role="alert"></p><div class="df"><button class="btn go" id="ok">${lab}</button>${del?'<button type="button" class="txt" id="del" data-do="del">Elimina</button>':''}</div>`;
const opts=v=>'<option value="">Scegli</option>'+[...D.players].sort((a,b)=>a.name.localeCompare(b.name)).map(p=>`<option value="${esc(p.id)}"${p.id===v?' selected':''}>${esc(p.name)}</option>`).join('');
function matchForm(id,draft){
  const m=D.matches.find(x=>x.id===id),s=m?.sets||[],c=(w,i)=>`<input id="s${w}${i}" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="Game di chi ${w?'ha perso':'ha vinto'}, set ${i+1}" value="${s[i]?s[i][w]:''}">`;
  open('match',id,`<form novalidate>${headr(m?'Correggi la sfida':'Registra una sfida')}<label>Data<input type="date" id="date" max="${today()}" value="${m?.date||today()}"></label>
  <div class="sb"><span>Risultato</span><span>1°</span><span>2°</span><span>3°</span><label>Ha vinto<select id="win">${opts(m?.win)}</select></label>${[0,1,2].map(i=>c(0,i)).join('')}<label>Ha perso<select id="lose">${opts(m?.lose)}</select></label>${[0,1,2].map(i=>c(1,i)).join('')}</div>
  <p class="prev" id="prev" aria-live="polite"></p>${foot('Salva la sfida',m)}</form>`,draft);prev();
}
function readMatch(){
  const g=w=>[0,1,2].map(i=>$('s'+w+i).value.trim()),a=g(0),b=g(1),sets=[];let e='';
  for(let i=0;i<3;i++){if(!a[i]&&!b[i])continue;if(!/^\d+$/.test(a[i])||!/^\d+$/.test(b[i])||sets.length!==i){e='Completa i game di ogni set, a partire dal primo.';break}sets.push([+a[i],+b[i]])}
  const m={date:$('date').value,win:$('win').value,lose:$('lose').value,sets};
  if(!m.date)e='Scegli la data.';else if(m.date>today())e='La data è nel futuro.';else if(!m.win||!m.lose)e='Scegli chi ha vinto e chi ha perso.';else if(m.win===m.lose)e='Servono due giocatori diversi.';
  else if(!e&&sets.length){const w=sets.filter(s=>s[0]>s[1]).length,l=sets.filter(s=>s[0]<s[1]).length;if(w+l<sets.length)e='Un set non può finire in parità.';else if(l>=w)e='Con questo punteggio non ha vinto '+pname(m.win)+': controlla i set o scambia i nomi.';else if(sets.length===3&&w!==2)e='Con due set vinti all\'inizio il terzo non si gioca.'}
  return{m,e};
}
function prev(){
  if(cur?.kind==='match'){
    const {m}=readMatch(),p=$('prev');if(!m.win||!m.lose||m.win===m.lose||!m.date){p.textContent='Scegli i giocatori per vedere quanti punti vale.';return}
    const old=D.matches.find(x=>x.id===cur.id),t={...m,id:'_new',at:old?.at||Date.now()},i=replay(D.players,[...D.matches.filter(x=>x.id!==cur.id),t],D.tours,R()).info._new;
    p.textContent=i.over?'Questa coppia ha già giocato le sfide valide del trimestre: varrà zero punti.':`${pname(m.win)} prende ${num(i.w)} punti, ${pname(m.lose)} ne prende ${num(i.l)}.`;
  }else if(cur?.kind==='tour'){
    const n=[...dlg.querySelectorAll('[data-pl]')].filter(e=>e.value).length,c=$('cat').value===''?autoCat(n):+$('cat').value;
    $('prev').textContent=n?`${n} ${n===1?'giocatore':'giocatori'}: ${CATS[c]}, ${num(R().cats[c])} punti a chi vince.`:'Indica il piazzamento di chi ha giocato.';
  }
}
function tourForm(id,draft){
  const t=D.tours.find(x=>x.id===id),n=Math.max(D.players.length,...Object.values(t?.results||{}));
  open('tour',id,`<form novalidate>${headr(t?'Correggi il torneo':'Registra un torneo')}<label>Nome<input id="name" maxlength="60" autocomplete="off" value="${esc(t?.name)}"></label>
  <div class="two"><label>Data<input type="date" id="date" max="${today()}" value="${t?.date||today()}"></label><label>Categoria<select id="cat"><option value="">Automatica</option>${CATS.map((c,i)=>`<option value="${i}"${t?.cat===i?' selected':''}>${c} ${num(R().cats[i])}</option>`).join('')}</select></label></div>
  <p class="mut">Lascia vuoto chi non ha giocato. Chi esce allo stesso turno ha lo stesso piazzamento.</p>
  <div class="pl">${[...D.players].sort((a,b)=>a.name.localeCompare(b.name)).map(p=>`<label for="pl-${esc(p.id)}">${esc(p.name)}</label><select id="pl-${esc(p.id)}" data-pl="${esc(p.id)}"><option value=""></option>${Array.from({length:n},(_,i)=>`<option value="${i+1}"${t?.results[p.id]===i+1?' selected':''}>${i+1}°</option>`).join('')}</select>`).join('')}</div>
  <p class="prev" id="prev" aria-live="polite"></p>${foot('Salva il torneo',t)}</form>`,draft);prev();
}
function playerForm(id,draft){
  const p=D.players.find(x=>x.id===id),used=p&&(D.matches.some(m=>m.win===id||m.lose===id)||D.tours.some(t=>t.results[id]));
  open('addp',id,`<form novalidate>${headr(p?'Modifica giocatore':'Aggiungi giocatore')}<label>Nome<input id="name" maxlength="40" autocomplete="off" value="${esc(p?.name)}"></label><label>Posizione iniziale<input id="seed" inputmode="numeric" maxlength="2" autocomplete="off" value="${p?.seed||''}"><small>Facoltativa. Senza, batterlo vale il minimo fino al primo torneo.</small></label>${used?'<p class="mut">Ha già dei risultati, quindi si può rinominare ma non eliminare.</p>':''}${foot('Salva',p&&!used)}</form>`,draft);
}
function startForm(draft){
  open('start',null,`<form novalidate>${headr('Inizia con i vostri nomi')}<label>Giocatori, uno per riga<textarea id="names" rows="9"></textarea><small>Dal più forte al meno forte: la riga è la posizione iniziale.</small></label><label class="chk"><input type="checkbox" id="pari">Partiamo tutti alla pari, l'ordine non conta</label>${D.players.length?'<p>Si cancellano tutti i giocatori e i risultati presenti ora, per tutti.</p>':''}${foot(D.players.length?'Cancella e inizia':'Inizia')}</form>`,draft?.names!=null?draft:null);
}
function rulesForm(_,draft){
  const r=R(),f=(id,l,v)=>`<label for="${id}">${l}</label><input id="${id}" inputmode="numeric" maxlength="5" autocomplete="off" value="${v}">`,g=(h,k,l)=>`<h2>${h}</h2><div class="pl">${l.map((x,i)=>f(k+i,x,r[k][i])).join('')}</div>`;
  open('rules',null,`<form novalidate>${headr('Modifica i punti')}<label>Periodo<select id="mode"><option value="stagione">Stagione, da gennaio</option><option value="52"${r.mode==='52'?' selected':''}>Ultime 52 settimane</option></select></label><div class="pl">${f('bestT','Tornei che contano',r.bestT)+f('bestM','Sfide che contano',r.bestM)+f('pairMax','Sfide valide per coppia a trimestre',r.pairMax)+f('lose','Punti a chi perde',r.lose)+f('loseTight','Punti a chi perde al terzo set',r.loseTight)}</div>${g('Chi vince una sfida','wins',WL)+g('Chi vince un torneo','cats',CL)+g('Quota % per piazzamento','shares',PL)}<p class="mut">I nuovi valori ricalcolano anche i risultati già inseriti.</p>${foot('Salva le regole')}</form>`,draft);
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
const FORMS={match:matchForm,tour:tourForm,addp:playerForm,start:()=>startForm(),rules:rulesForm,player:playerCard,login:loginForm,access:()=>accessForm()};

// ---- salvataggi
const fail=t=>{const e=$('err');if(e)e.textContent=t};
const ERR={codice_non_valido:'Il codice non è valido o è stato sostituito. Chiedi un nuovo link all\'organizzatore.',solo_organizzatore:'Può farlo solo l\'organizzatore.',nome_gia_usato:'Questo nome è già usato.',giocatore_con_risultati:'Ha dei risultati, quindi non si può eliminare.',non_trovato:'Nel frattempo qualcuno lo ha eliminato. Chiudi e riprova.',dati_non_validi:'Dati non accettati: controlla i campi.',nome_non_valido:'Scrivi un nome, massimo 40 caratteri.'};
const why=x=>ERR[x?.code]||'Non salvato: la connessione non risponde. Riprova.';
async function save(fn){
  const b=$('ok');b.disabled=true;fail('');
  try{await fn();dlg.close();await refresh()}
  catch(x){b.disabled=false;fail(why(x))}
}
dlg.addEventListener('submit',async ev=>{
  ev.preventDefault();const {kind,id}=cur;
  if(kind==='login'){const c=$('code').value.trim().replace(/^.*#entra=/,'');if(!c)return fail('Incolla il codice o il link.');$('ok').disabled=true;try{await Store.login(c);dlg.close();await refresh()}catch(x){$('ok').disabled=false;fail(x?.code==='rete'?'La connessione non risponde. Riprova.':why(x))}return}
  if(kind==='access'){const n=$('name').value.trim();if(!n)return fail('Scrivi il nome.');$('ok').disabled=true;try{const c=await Store.crea(n);accessForm({n,u:location.origin+location.pathname+'#entra='+c})}catch(x){$('ok').disabled=false;fail(why(x))}return}
  if(kind==='match'){
    const {m,e}=readMatch();if(e)return fail(e);
    save(()=>Store.save('matches',id,m));
  }else if(kind==='tour'){
    const res={};dlg.querySelectorAll('[data-pl]').forEach(e=>{if(e.value)res[e.dataset.pl]=+e.value});
    const t={name:$('name').value.trim(),date:$('date').value,cat:$('cat').value===''?-1:+$('cat').value,results:res};
    if(!t.name)return fail('Scrivi il nome del torneo.');if(!t.date||t.date>today())return fail('Controlla la data.');
    if(Object.keys(res).length<3)return fail('Servono almeno 3 giocatori con un piazzamento.');if(Object.values(res).filter(x=>x===1).length!==1)return fail('Serve un solo vincitore.');
    save(()=>Store.save('tournaments',id,t));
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
    for(const k of['bestT','bestM','pairMax','lose','loseTight'])c[k]=v(k);for(const k of['wins','cats','shares'])c[k]=DEF[k].map((_,i)=>v(k+i));
    if(bad.length){$(bad[0]).focus();return fail('Usa solo numeri interi, senza lasciare campi vuoti.')}
    save(()=>Store.save('config',null,c));
  }
});
let armed=0;
async function act(b){
  const k=b.dataset.do,id=b.dataset.id||null;
  if(k==='close')dlg.close();
  else if(k==='del'){if(!armed){armed=1;b.textContent='Tocca ancora per eliminare';return}
    const c={match:'matches',tour:'tournaments',addp:'players'}[cur.kind],i=cur.id;save(()=>Store.del(c,i))}
  else if(k==='copy'){const t=G.table(viewDate()).rows.filter(r=>r.pts).map(r=>`${r.pos}. ${r.name} ${num(r.pts)}`).join('\n');try{await navigator.clipboard.writeText(t);b.textContent='Copiata'}catch{b.textContent='Copia non riuscita'}}
  else if(k==='out'){Store.logout();dlg.close();refresh()}
  else if(k==='cplink'){try{await navigator.clipboard.writeText($('lnk').textContent);b.textContent='Copiato'}catch{b.textContent='Copia non riuscita: selezionalo a mano'}}
  else if(k==='revoke'){if(b.dataset.ok!=='1'){b.dataset.ok='1';b.textContent='Tocca ancora per togliere';return}try{await Store.togli(id);accessForm()}catch(x){fail(why(x))}}
  else{armed=0;if(!canWrite&&['match','tour','addp'].includes(k))return loginForm();if((k==='match'||k==='tour')&&D.players.length<2)return FORMS.addp(null);FORMS[k](id)}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-do]');if(b)act(b);else if(e.target===dlg)dlg.close()});
dlg.addEventListener('input',prev);dlg.addEventListener('close',()=>{cur=null;armed=0;render()});
main.addEventListener('change',e=>{if(e.target.id==='season'){season=e.target.value;render()}});
addEventListener('hashchange',()=>{render();scrollTo(0,0)});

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
