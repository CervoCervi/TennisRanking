// Dove stanno i dati. Tre situazioni:
//  demo   -> config.json vuoto: dati di esempio, restano nella pagina
//  online -> archivio PostgreSQL raggiunto con le funzioni di database/schema.sql
//  copia  -> archivio non raggiungibile: ultima copia salvata nel repository, in sola lettura
const KEY='ranking-codice:'+location.pathname;
const Store={
  mode:'demo',v:2,me:null,code:'',saved:'',cfg:{url:'',chiave:''},mem:null,
  async init(){
    try{this.cfg=await (await fetch('config.json',{cache:'no-cache'})).json()}catch{}
    if(!this.cfg.url){this.mem=await (await fetch('data/esempio.json')).json();this.me={nome:'Demo',admin:true};return}
    this.mode='online';
    const h=location.hash.match(/^#entra=([\w-]+)/);
    if(h)history.replaceState(null,'',location.pathname+'#classifica');
    let c=h?.[1]||'';try{c=c||localStorage.getItem(KEY)||''}catch{}
    if(c)try{await this.login(c)}catch(e){if(e.code!=='rete')this.logout();else this.code=c}
  },
  async rpc(fn,args={}){
    let r;
    try{r=await fetch(this.cfg.url.replace(/\/+$/,'')+(this.cfg.percorso??'/rest/v1')+'/rpc/'+fn,{method:'POST',headers:{'Content-Type':'application/json',apikey:this.cfg.chiave},body:JSON.stringify(args),signal:AbortSignal.timeout(12000)})}
    catch{throw{code:'rete'}}
    const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}
    if(!r.ok)throw{code:/^[a-z_]+$/.test(j?.message||'')?j.message:r.status<500&&j?.code?'dati_non_validi':'rete'};
    return j;
  },
  async load(){
    if(this.mode==='demo')return structuredClone(this.mem);
    try{const d=await this.rpc('leggi');this.mode='online';this.v=d.versione||1;if(this.code&&!this.me)await this.login(this.code).catch(()=>{});return d}
    catch(e){
      const [u,p]=[location.hostname.match(/^(.+)\.github\.io$/),location.pathname.split('/')[1]];
      const src=[...(u?[`https://raw.githubusercontent.com/${u[1]}/${p||location.hostname}/HEAD/data/backup.json`]:[]),'data/backup.json'];
      for(const s of src)try{const r=await fetch(s,{cache:'no-cache'});if(!r.ok)continue;const d=await r.json();this.mode='copia';this.saved=d.salvato||'';return d}catch{}
      throw e;
    }
  },
  async login(c){this.me=await this.rpc('entra',{p_codice:c});this.code=c;try{localStorage.setItem(KEY,c)}catch{}},
  logout(){this.me=null;this.code='';try{localStorage.removeItem(KEY)}catch{}},
  async save(tipo,id,d){
    if(this.mode!=='demo')return this.rpc('salva',{p_codice:this.code,p_tipo:tipo,p_id:id,p_dati:d});
    if(tipo==='config'){this.mem.config=d;return}
    const l=this.mem[tipo],o=l.find(x=>x.id===id);if(o){Object.assign(o,d);return id}
    const n='n'+Date.now()+Math.random().toString(36).slice(2,6);l.push({...d,id:n,at:Date.now()});return n;
  },
  // una partita di torneo alla volta, cosi' due campi possono registrare insieme senza sovrascriversi
  async saveGame(id,key,d){
    if(this.mode!=='demo')return this.rpc('salva_partita',{p_codice:this.code,p_torneo:id,p_chiave:key,p_dati:d});
    const t=this.mem.tournaments.find(x=>x.id===id);t.m={...t.m};if(d)t.m[key]=d;else delete t.m[key];
  },
  async del(tipo,id){if(this.mode!=='demo')return this.rpc('elimina',{p_codice:this.code,p_tipo:tipo,p_id:id});this.mem[tipo]=this.mem[tipo].filter(x=>x.id!==id)},
  async restart(nomi,pari){
    if(this.mode!=='demo')return this.rpc('ricomincia',{p_codice:this.code,p_nomi:nomi,p_alla_pari:pari});
    Object.assign(this.mem,{players:nomi.map((name,i)=>({id:'g'+i,name,seed:pari?null:i+1})),matches:[],tournaments:[]});
  },
  accessi(){return this.rpc('accessi',{p_codice:this.code})},
  crea(n){return this.rpc('crea_accesso',{p_codice:this.code,p_nome:n})},
  togli(id){return this.rpc('togli_accesso',{p_codice:this.code,p_id:id})}
};
