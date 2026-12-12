import {z} from 'zod';
import type {CloudEnv} from './auth';
import {integrationAccess,bridgeControl} from './powerbi-monitor';

const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const accessSchema=z.object({username:z.string().trim().email().max(254),password:z.string().min(1).max(512)}).strict();
const saveSchema=accessSchema.extend({version:z.number().int().nonnegative()}).strict();
const outcomeSchema=z.object({attemptId:z.string().uuid(),outcome:z.enum(['success','verification_required','invalid_credentials','failed'])}).strict();
type Row={ciphertext:string;nonce:string;version:number;updated_at:string;attempt_id:string|null;last_attempt_at:string|null;last_result:string|null};
const toBase64=(bytes:Uint8Array)=>btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''));
const fromBase64=(value:string)=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
async function key(env:CloudEnv){
 const encoded=env.POWERBI_CREDENTIALS_KEY||'';
 if(!/^[A-Za-z0-9+/]{43}=$/.test(encoded))throw Error('key_unavailable');
 const raw=fromBase64(encoded);if(raw.length!==32)throw Error('key_unavailable');
 return crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']);
}
const aad=(store:string)=>new TextEncoder().encode(`visao308:powerbi-credentials:v1:${store}`);
const metadata=(row:Row|null,available:boolean)=>({available,configured:Boolean(row?.ciphertext),version:row?.version||0,updatedAt:row?.updated_at||null,lastAttemptAt:row?.last_attempt_at||null,lastResult:row?.last_result||null});

export async function handlePowerBICredentialsAdmin(request:Request,env:CloudEnv,actor:string,readBody:(r:Request)=>Promise<unknown>){
 try{
  const store=env.STORE_ID||'visao-308',q=(sql:string,...v:(string|number|null)[])=>env.DB.prepare(sql).bind(...v);
  const available=Boolean(env.POWERBI_CREDENTIALS_KEY);
  if(!available)return request.method==='GET'?json(metadata(null,false)):json({error:'A proteção do acesso ainda não foi configurada no servidor.'},503);
  const read=()=>q('SELECT * FROM powerbi_credentials WHERE store_id=?',store).first<Row>();
  if(request.method==='GET')return json(metadata(await read(),true));
  if(!['PUT','DELETE'].includes(request.method))return json({error:'Método não permitido.'},405);
  if(Number(request.headers.get('Content-Length')||0)>8192)return json({error:'Dados de acesso maiores que o permitido.'},413);
  const raw=await readBody(request),now=new Date().toISOString();
  if(request.method==='DELETE'){
   const parsed=z.object({version:z.number().int().nonnegative()}).strict().safeParse(raw);
   if(!parsed.success)return json({error:'Solicitação inválida.'},400);
   const row=await read();if(!row||row.version!==parsed.data.version)return json({error:'O acesso foi alterado. Atualize o painel.'},409);
   try{await env.DB.batch([
    q("UPDATE powerbi_credentials SET ciphertext='',nonce='',version=?,updated_at=?,updated_by=?,attempt_id=NULL,last_attempt_at=NULL,last_result=NULL WHERE store_id=?",parsed.data.version+1,now,actor,store),
    q('INSERT INTO audit_log VALUES(?,?,?,?,?,?)',crypto.randomUUID(),store,actor,'remove-robot-access','integrations/powerbi',now),
   ]);}catch{return json({error:'O acesso foi alterado. Atualize o painel.'},409);}
   return json(metadata(await read(),true));
  }
  const parsed=saveSchema.safeParse(raw);if(!parsed.success)return json({error:'Informe um e-mail válido, a senha e a versão atual do acesso.'},400);
  const {version,username,password}=parsed.data;
  if(((await read())?.version||0)!==version)return json({error:'O acesso foi alterado. Atualize o painel.'},409);
  const nonce=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:aad(store)},await key(env),new TextEncoder().encode(JSON.stringify({username,password})));
  try{await env.DB.batch([
   q(`INSERT INTO powerbi_credentials VALUES(?,?,?,?,?,?,NULL,NULL,'saved')
    ON CONFLICT(store_id) DO UPDATE SET ciphertext=excluded.ciphertext,nonce=excluded.nonce,version=excluded.version,
    updated_at=excluded.updated_at,updated_by=excluded.updated_by,attempt_id=NULL,last_attempt_at=NULL,last_result='saved'`,store,toBase64(new Uint8Array(ciphertext)),toBase64(nonce),version+1,now,actor),
   q('INSERT INTO audit_log VALUES(?,?,?,?,?,?)',crypto.randomUUID(),store,actor,'save-robot-access','integrations/powerbi',now),
  ]);}catch{return json({error:'O acesso foi alterado por outra sessão. Atualize o painel.'},409);}
  return json(metadata(await read(),true));
 }catch{return json({error:'Não foi possível confirmar a operação de acesso. Nenhuma senha será exibida.'},503);}
}

export async function handlePowerBICredentialsWorker(request:Request,env:CloudEnv,readBody:(r:Request)=>Promise<unknown>){
 try{
  const denied=await integrationAccess(request,env);if(denied)return denied;
  if(env.POWERBI_BRIDGE_ENABLED!=='1'||(await bridgeControl(env)).paused)return json({error:'Integração desativada ou pausada.'},423);
  if(request.method!=='POST')return json({error:'Método não permitido.'},405);
  if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json'||Number(request.headers.get('Content-Length')||0)>4096)return json({error:'Formato inválido.'},400);
  if(!env.POWERBI_CREDENTIALS_KEY)return json({error:'Acesso não configurado.'},404);
  const raw=await readBody(request),store=env.STORE_ID!,q=(sql:string,...v:(string|number|null)[])=>env.DB.prepare(sql).bind(...v);
  const outcome=outcomeSchema.safeParse(raw);
  if(outcome.success){
   await q('UPDATE powerbi_credentials SET last_result=? WHERE store_id=? AND attempt_id=?',outcome.data.outcome,store,outcome.data.attemptId).run();
   return json({ok:true});
  }
  if(!z.object({action:z.literal('claim')}).strict().safeParse(raw).success)return json({error:'Solicitação inválida.'},400);
  const row=await q('SELECT * FROM powerbi_credentials WHERE store_id=?',store).first<Row>();
  if(!row?.ciphertext)return json({error:'Acesso não configurado.'},404);
  // Wrong credentials/MFA stop unattended retries until the administrator saves again.
  if(['verification_required','invalid_credentials'].includes(row.last_result||''))return json({error:'O acesso exige intervenção do administrador.'},423);
  if(row.last_attempt_at&&Date.now()-Date.parse(row.last_attempt_at)<30*60000)return json({error:'Aguarde antes de uma nova tentativa de login.'},429);
  const attemptId=crypto.randomUUID(),now=new Date().toISOString();
  const changed=await q("UPDATE powerbi_credentials SET attempt_id=?,last_attempt_at=?,last_result='pending' WHERE store_id=? AND version=? AND last_attempt_at IS ?",attemptId,now,store,row.version,row.last_attempt_at).run();
  if((changed.meta?.changes??(changed as unknown as {changes:number}).changes)!==1)return json({error:'Outra tentativa já está em andamento.'},409);
  try{
   const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromBase64(row.nonce),additionalData:aad(store)},await key(env),fromBase64(row.ciphertext));
   const access=accessSchema.parse(JSON.parse(new TextDecoder().decode(plain)));
   // This response goes only to the authenticated runner, never to the browser.
   return json({attemptId,...access});
  }catch{
   await q("UPDATE powerbi_credentials SET last_result='failed' WHERE store_id=? AND attempt_id=?",store,attemptId).run();
   return json({error:'Acesso protegido indisponível.'},503);
  }
 }catch{return json({error:'Não foi possível confirmar a tentativa de acesso.'},503);}
}
