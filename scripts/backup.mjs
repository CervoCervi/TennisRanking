// Copia i dati pubblici della classifica in data/backup.json.
import {readFile,writeFile} from 'node:fs/promises';
const c=JSON.parse(await readFile('config.json','utf8'));
if(!c.url){console.log('config.json vuoto: niente da copiare.');process.exit(0)}
const r=await fetch(c.url.replace(/\/+$/,'')+(c.percorso??'/rest/v1')+'/rpc/leggi',{method:'POST',headers:{'Content-Type':'application/json',apikey:c.chiave},body:'{}',signal:AbortSignal.timeout(30000)});
if(!r.ok)throw new Error(`Archivio non raggiungibile (HTTP ${r.status}). Se Supabase ha messo in pausa il progetto, riattivalo dalla sua dashboard.`);
const now=await r.json();
let old={};try{old=JSON.parse(await readFile('data/backup.json','utf8'))}catch{}
const {salvato,...before}=old,age=salvato?(Date.now()-Date.parse(salvato))/864e5:Infinity;
// Senza novita' si riscrive comunque ogni 30 giorni: GitHub spegne le operazioni pianificate dopo 60 giorni di inattivita'.
if(JSON.stringify(before)===JSON.stringify(now)&&age<30)console.log('Nessuna novita\'.');
else{await writeFile('data/backup.json',JSON.stringify({...now,salvato:new Date().toISOString()},null,1)+'\n');console.log('Copia aggiornata.')}
