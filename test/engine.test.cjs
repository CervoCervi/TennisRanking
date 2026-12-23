// node --test test/engine.test.cjs
const test=require('node:test'),assert=require('node:assert');
const {DEF,replay}=require('../engine.js');
const P=['a','b','c','d','e','f'].map((id,i)=>({id,name:id,seed:i+1})),M=(date,win,lose,sets=[],at=0)=>({id:date+win+lose+at,date,win,lose,sets,at});
const pts=(r,d)=>Object.fromEntries(r.table(d).rows.map(x=>[x.id,x.pts]));
test('battere il numero 1 vale 100, perdere al terzo set 20',()=>{const r=replay(P,[M('2027-01-10','b','a',[[6,4],[4,6],[10,8]])],[],DEF),p=pts(r,'2027-12-31');assert.equal(p.b,100);assert.equal(p.a,20)});
test('tutti alla pari: ogni vittoria vale 25 fino al primo torneo',()=>{const r=replay(P.map(p=>({...p,seed:null})),[M('2027-01-10','a','b'),M('2027-01-11','c','a')],[],DEF);assert.deepEqual(Object.values(r.info).map(i=>i.w),[25,25])});
test('dopo un torneo contano le posizioni vere',()=>{const t={id:'t',date:'2027-02-01',cat:-1,results:{f:1,e:2,d:3,c:4,b:5}};const m=M('2027-02-02','a','f');const r=replay(P,[m],[t],DEF);assert.equal(r.info[m.id].w,100);assert.equal(pts(r,'2027-12-31').f,510)});
test('terza sfida della coppia nel trimestre: zero punti',()=>{const m=[1,2,3].map(i=>M('2027-01-1'+i,'a','b',[],i)),r=replay(P,[...m,M('2027-04-01','a','b')],[],DEF);assert.ok(r.info[m[2].id].over);assert.equal(pts(r,'2027-12-31').a,240)});
test('contano solo le 8 sfide migliori',()=>{const m=[];for(const q of['01','04','07','10'])for(const l of['b','c','d'])m.push(M(`2027-${q}-05`,'a',l));assert.equal(pts(replay(P,m,[],DEF),'2027-12-31').a,640)});
test('a gennaio si riparte da zero, con le posizioni dell\'anno prima',()=>{const t={id:'t',date:'2026-06-01',cat:-1,results:{f:1,e:2,d:3}},r=replay(P,[],[t],DEF),x=r.table('2027-12-31').rows;assert.ok(x.every(p=>p.pts===0));assert.equal(x[0].id,'f');assert.equal(x[0].worth,100)});
