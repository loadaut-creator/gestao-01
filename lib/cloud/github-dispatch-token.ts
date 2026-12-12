import {z} from 'zod';
import type {CloudEnv} from './auth';

const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const saveSchema=z.object({token:z.string().regex(/^(?:github_pat_[A-Za-z0-9_]{20,255}|ghp_[A-Za-z0-9]{36,255})$/),version:z.number().int().nonnegative()}).strict();
type Row={ciphertext:string;nonce:string;version:number;updated_at:string;updated_by:string;expires_at:string|null};
const storeId=(env:CloudEnv)=>env.STORE_ID||'visao-308';
const q=(env:CloudEnv,sql:string,...values:(string|number)[])=>env.DB.prepare(sql).bind(...values);
const toBase64=(bytes:Uint8Array)=>btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''));
const fromBase64=(value:string)=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
const aad=(store:string)=>new TextEncoder().encode(`visao308:github-dispatch-token:v1:${store}`);

async function encryptionKey(env:CloudEnv){
 const encoded=env.POWERBI_CREDENTIALS_KEY||'';
 if(!/^[A-Za-z0-9+/]{43}=$/.test(encoded))throw Error('key_unavailable');
 const raw=fromBase64(encoded);
 if(raw.length!==32)throw Error('key_unavailable');
 return crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']);
}

async function read(env:CloudEnv){
 return q(env,'SELECT * FROM github_dispatch_token WHERE store_id=?',storeId(env)).first<Row>();
}

export async function getGitHubDispatchToken(env:CloudEnv):Promise<string|null>{
 const row=await read(env);
 if(!row)return env.POWERBI_CAMPAIGN_DISPATCH_TOKEN||null;
 try{
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromBase64(row.nonce),additionalData:aad(storeId(env))},await encryptionKey(env),fromBase64(row.ciphertext));
  const token=new TextDecoder().decode(plain);
  return saveSchema.shape.token.safeParse(token).success?token:null;
 }catch{return null;}
}

const metadata=(row:Row|null,env:CloudEnv)=>({available:Boolean(env.POWERBI_CREDENTIALS_KEY),configured:Boolean(row||env.POWERBI_CAMPAIGN_DISPATCH_TOKEN),source:row?'panel':env.POWERBI_CAMPAIGN_DISPATCH_TOKEN?'server':'none',version:row?.version||0,updatedAt:row?.updated_at||null,expiresAt:row?.expires_at||null});

export async function handleGitHubDispatchToken(request:Request,env:CloudEnv,actor:string,readBody:(request:Request)=>Promise<unknown>,send:typeof fetch=fetch){
 try{
  const current=await read(env);
  if(request.method==='GET')return json(metadata(current,env));
  if(request.method!=='PUT')return json({error:'Método não permitido.'},405);
  if(!env.POWERBI_CREDENTIALS_KEY)return json({error:'A proteção do token ainda não foi configurada no servidor.'},503);
  if(Number(request.headers.get('Content-Length')||0)>4096)return json({error:'Token maior que o permitido.'},413);
  const parsed=saveSchema.safeParse(await readBody(request));
  if(!parsed.success)return json({error:'Informe um token pessoal válido e a versão atual.'},400);
  const {token,version}=parsed.data;
  if((current?.version||0)!==version)return json({error:'O token foi alterado. Atualize o painel.'},409);
  // Check the fixed repository and workflow before replacing the working credential.
  let valid=false,expiresAt:string|null=null;
  try{
   const response=await send('https://api.github.com/repos/loadaut-creator/powerbi-bridge/actions/workflows/sync.yml',{
    method:'GET',redirect:'manual',signal:AbortSignal.timeout(10000),
    headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'Visao308-Bridge-Token'},
   });
   valid=response.status===200;
   const expiry=response.headers.get('github-authentication-token-expiration');
   if(expiry&&Number.isFinite(Date.parse(expiry)))expiresAt=new Date(expiry).toISOString();
  }catch{ return json({error:'Não foi possível validar o token no GitHub. O acesso anterior foi preservado.'},503); }
  if(!valid)return json({error:'O GitHub recusou o token ou o acesso ao workflow. O acesso anterior foi preservado.'},422);
  const nonce=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:aad(storeId(env))},await encryptionKey(env),new TextEncoder().encode(token));
  const now=new Date().toISOString(),store=storeId(env);
  try{await env.DB.batch([
   q(env,`INSERT INTO github_dispatch_token VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(store_id) DO UPDATE SET ciphertext=excluded.ciphertext,nonce=excluded.nonce,version=excluded.version,updated_at=excluded.updated_at,updated_by=excluded.updated_by,expires_at=excluded.expires_at`,store,toBase64(new Uint8Array(encrypted)),toBase64(nonce),version+1,now,actor,expiresAt||''),
   q(env,'INSERT INTO audit_log VALUES(?,?,?,?,?,?)',crypto.randomUUID(),store,actor,'renew-github-token','integrations/powerbi/github-token',now),
  ]);}catch{return json({error:'O token foi alterado por outra sessão. Atualize o painel.'},409);}
  return json(metadata(await read(env),env));
 }catch{return json({error:'Não foi possível atualizar o token. O acesso anterior foi preservado.'},503);}
}
