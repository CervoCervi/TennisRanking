// node --test test/engine.test.cjs
const test=require('node:test'),assert=require('node:assert');
const {DEF,replay}=require('../engine.js');
const P=['a','b','c','d','e','f'].map((id,i)=>({id,name:id,seed:i+1})),M=(date,win,lose,sets=[],at=0)=>({id:date+win+lose+at,date,win,lose,sets,at});
const pts=(r,d)=>Object.fromEntries(r.table(d).rows.map(x=>[x.id,x.pts]));
test('la lunghezza della partita non cambia i punti',()=>{for(const sets of[[],[[6,4]],[[6,4],[4,6],[10,8]],[[6,4],[4,6],[6,2],[3,6],[7,5]]]){const p=pts(replay(P,[M('2027-01-10','b','a',sets)],[],DEF),'2027-12-31');assert.equal(p.b,100);assert.equal(p.a,10)}});
test('tutti alla pari: ogni vittoria vale 25 fino al primo torneo',()=>{const r=replay(P.map(p=>({...p,seed:null})),[M('2027-01-10','a','b'),M('2027-01-11','c','a')],[],DEF);assert.deepEqual(Object.values(r.info).map(i=>i.w),[25,25])});
test('dopo un torneo contano le posizioni vere',()=>{const t={id:'t',date:'2027-02-01',cat:-1,results:{f:1,e:2,d:3,c:4,b:5}};const m=M('2027-02-02','a','f');const r=replay(P,[m],[t],DEF);assert.equal(r.info[m.id].w,100);assert.equal(pts(r,'2027-12-31').f,510)});
test('terza sfida della coppia nel trimestre: zero punti',()=>{const m=[1,2,3].map(i=>M('2027-01-1'+i,'a','b',[],i)),r=replay(P,[...m,M('2027-04-01','a','b')],[],DEF);assert.ok(r.info[m[2].id].over);assert.equal(pts(r,'2027-12-31').a,240)});
test('contano solo le 8 sfide migliori',()=>{const m=[];for(const q of['01','04','07','10'])for(const l of['b','c','d'])m.push(M(`2027-${q}-05`,'a',l));assert.equal(pts(replay(P,m,[],DEF),'2027-12-31').a,640)});
test('a gennaio si riparte da zero, con le posizioni dell\'anno prima',()=>{const t={id:'t',date:'2026-06-01',cat:-1,results:{f:1,e:2,d:3}},r=replay(P,[],[t],DEF),x=r.table('2027-12-31').rows;assert.ok(x.every(p=>p.pts===0));assert.equal(x[0].id,'f');assert.equal(x[0].worth,100)});

// ---- tornei
const {outcome,toSlots,fromSlots,toGroups,fromGroups}=require('../tornei.js');
const playAll=(t,better=(x,y)=>x<y)=>{t.m={};for(let k=0;k<99;k++){const o=outcome(t),m=o.all.find(m=>!m.rec&&m.a&&m.b);if(!m)return o;const w=better(m.a,m.b)?m.a:m.b;t.m[m.key]={win:w,lose:w===m.a?m.b:m.a,sets:[[6,3]]}}};
const N=n=>Array.from({length:n},(_,i)=>String.fromCharCode(97+i));
test('ordine -> tabellone o gironi e ritorno',()=>{for(let n=3;n<=20;n++){assert.deepEqual(fromSlots(toSlots(N(n))),N(n));for(let g=1;g<=n/2;g++)assert.deepEqual(fromGroups(toGroups(N(n),g)),N(n))}});
test('tabellone a 8 con finale per il terzo posto',()=>{const o=playAll({mode:'tabellone',third:true,slots:toSlots(N(8))});assert.ok(o.done);assert.equal(o.total,8);assert.deepEqual(o.results,{a:1,b:2,c:3,d:4,e:5,f:5,g:5,h:5})});
test('tabellone: ogni numero di giocatori da 3 a 20 arriva in fondo con un solo vincitore',()=>{for(let n=3;n<=20;n++)for(const third of[true,false]){const o=playAll({mode:'tabellone',third,slots:toSlots(N(n))});assert.ok(o.done);assert.equal(Object.keys(o.results).length,n);assert.equal(Object.values(o.results).filter(x=>x===1).length,1);assert.ok(o.total>=n-1)}});
test('gironi e fase finale: tutti piazzati, nessuna rivincita al primo turno',()=>{for(let n=6;n<=20;n++)for(let g=2;g<=Math.floor(n/2)&&g<=8;g++)for(let q=1;q<=Math.min(4,Math.floor(n/g));q++){const t={mode:'misto',q,third:true,groups:toGroups(N(n),g)},o=playAll(t);assert.ok(o.done,`${n} ${g} ${q}`);assert.equal(Object.keys(o.results).length,n);assert.equal(o.results.a,1);
  if(q===2&&g>2)for(const m of o.rounds[0])if(!m.bye)assert.ok(!t.groups.some(x=>x.includes(m.a)&&x.includes(m.b)),`rivincita ${n} ${g} ${q}`)}});
test('girone unico: a pari vittorie in due conta lo scontro diretto',()=>{const t={mode:'girone',groups:[['a','b','c','d']],m:{'g0-0-1':{win:'b',lose:'a',sets:[[6,4]]},'g0-0-2':{win:'a',lose:'c',sets:[[6,0]]},'g0-0-3':{win:'a',lose:'d',sets:[[6,0]]},'g0-1-2':{win:'b',lose:'c',sets:[[6,4]]},'g0-1-3':{win:'d',lose:'b',sets:[[6,4]]},'g0-2-3':{win:'c',lose:'d',sets:[[6,4]]}}};const o=outcome(t);assert.equal(o.total,6);assert.equal(o.results.b,1);assert.equal(o.results.a,2);assert.equal(o.results.c,3)});
test('torneo in corso: niente punti finche\' non finisce o viene chiuso',()=>{const t={id:'t',date:'2027-03-01',cat:-1,mode:'tabellone',slots:toSlots(P.slice(0,4).map(p=>p.id)),m:{'k0-0':{win:'a',lose:'d',sets:[]}}};assert.equal(pts(replay(P,[],[t],DEF),'2027-12-31').a,0);const p=pts(replay(P,[],[{...t,closed:true}],DEF),'2027-12-31');assert.equal(p.a,150);assert.equal(p.d,100)});
test('correggere una semifinale annulla la finale gia\' giocata',()=>{const t={mode:'tabellone',slots:toSlots(N(4))};playAll(t);t.m['k0-0']={win:'d',lose:'a',sets:[]};const o=outcome(t);assert.ok(!o.done);assert.equal(o.rounds[1][0].a,'d');assert.equal(o.rounds[1][0].rec,null)});
