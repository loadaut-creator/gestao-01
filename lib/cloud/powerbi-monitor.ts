import {z} from 'zod';
import type {CloudEnv} from './auth';
import {dailyReportSource} from './powerbi-source';

const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function integrationAccess(request:Request,env:CloudEnv) {
 const url=new URL(request.url);
 if(!env.DB||!env.STORE_ID||!env.POWERBI_IMPORT_HOST||!/^[a-f0-9]{64}$/.test(env.POWERBI_IMPORT_TOKEN_SHA256||''))return json({error:'Integração não configurada.'},503);
 if(url.protocol!=='https:'||url.hostname!==env.POWERBI_IMPORT_HOST||request.headers.has('Origin'))return json({error:'Origem não permitida.'},403);
 const token=/^Bearer ([A-Za-z0-9_-]{43,128})$/i.exec(request.headers.get('Authorization')||'')?.[1];
 if(!token)return json({error:'Autenticação necessária.'},401);
 const actual=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
 const expected=Uint8Array.from(env.POWERBI_IMPORT_TOKEN_SHA256!.match(/../g)!,byte=>parseInt(byte,16));
 const subtle=crypto.subtle as SubtleCrypto & {timingSafeEqual(a:ArrayBuffer,b:Uint8Array):boolean};
 return subtle.timingSafeEqual(actual,expected)?null:json({error:'Credencial inválida.'},401);
}
export async function bridgeControl(env:CloudEnv) {
 return await env.DB.prepare('SELECT paused,version,updated_at FROM powerbi_control WHERE store_id=?').bind(env.STORE_ID||'visao-308').first<{paused:number;version:number;updated_at:string}>()||{paused:0,version:0,updated_at:null};
}
const eventSchema=z.object({runId:z.string().regex(/^\d{1,20}$/),attempt:z.number().int().min(1).max(1000),event:z.enum(['schedule','workflow_dispatch']),mode:z.enum(['dry-run','upload','backfill']),status:z.enum(['running','success','validated','failed','paused']),elapsedSeconds:z.number().finite().min(0).max(600).optional(),code:z.enum(['authentication_required','session_missing_or_invalid','export_unavailable','export_timeout','download_timeout','daily_report_date_or_freshness_not_confirmed','no_sales_available_for_day','daily_store_not_confirmed','upload_unavailable','upload_rejected','integration_paused','execution_interrupted','validation_failed','unexpected_error']).optional()}).strict();

export async function handleBridgeWorker(request:Request,env:CloudEnv,readBody:(request:Request)=>Promise<unknown>) {
 try {
  const denied=await integrationAccess(request,env);if(denied)return denied;
  if(request.method==='GET') {
   const state=await bridgeControl(env),source=await dailyReportSource(env);return json({paused:Boolean(state.paused),enabled:env.POWERBI_BRIDGE_ENABLED==='1',dailyReportUrl:source.url||null,expectedAccountLabel:env.POWERBI_EXPECTED_ACCOUNT_LABEL||null});
  }
  if(request.method!=='POST')return json({error:'Método não permitido.'},405);
  if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json'||Number(request.headers.get('Content-Length')||0)>4096)return json({error:'Formato inválido.'},400);
  const result=eventSchema.safeParse(await readBody(request));if(!result.success)return json({error:'Evento inválido.'},400);
  const body=result.data,store=env.STORE_ID!,now=new Date().toISOString();
  const q=(sql:string,...values:(string|number|null)[])=>env.DB.prepare(sql).bind(...values);
  const existing=await q('SELECT status,started_at,mode,event FROM powerbi_runs WHERE store_id=? AND run_id=? AND attempt=?',store,body.runId,body.attempt).first<{status:string;started_at:string;mode:string;event:string}>();
  if(existing&&(existing.mode!==body.mode||existing.event!==body.event))return json({error:'Execução incompatível.'},409);
  if(existing?.status!=='running'&&existing)return json({ok:true,terminal:true});
  if(body.status==='running'||body.status==='paused') {
   if(body.status==='running'&&(env.POWERBI_BRIDGE_ENABLED!=='1'||(await bridgeControl(env)).paused))return json({error:'Integração pausada.'},423);
   await q('INSERT OR IGNORE INTO powerbi_runs VALUES(?,?,?,?,?,?,?,?,?,?)',store,body.runId,body.attempt,body.event,body.mode,body.status,now,body.status==='paused'?now:null,null,null).run();
  } else {
   if(!existing)return json({error:'Início não confirmado.'},409);
   if(body.status==='success') {
    const receipt=await q("SELECT received_at FROM powerbi_sync WHERE store_id=? AND source='daily-sales'",store).first<{received_at:string}>();
    if(body.mode==='dry-run'||!receipt||receipt.received_at<existing.started_at)return json({error:'Envio não confirmado.'},409);
   }
   if(body.status==='validated'&&body.mode!=='dry-run')return json({error:'Modo incompatível.'},409);
   await q("UPDATE powerbi_runs SET status=?,finished_at=?,elapsed_seconds=?,code=? WHERE store_id=? AND run_id=? AND attempt=? AND status='running'",body.status,now,body.elapsedSeconds??null,body.code??null,store,body.runId,body.attempt).run();
  }
  return json({ok:true});
 } catch {return json({error:'Evento não confirmado.'},503);}
}

export async function handleBridgeAdmin(request:Request,env:CloudEnv,email:string,readBody:(request:Request)=>Promise<unknown>) {
 const store=env.STORE_ID||'visao-308',q=(sql:string,...values:(string|number|null)[])=>env.DB.prepare(sql).bind(...values);
 if(request.method==='POST') {
  const body=z.object({paused:z.boolean(),version:z.number().int().nonnegative()}).strict().parse(await readBody(request));
  const now=new Date().toISOString();
  await env.DB.batch([
   q('INSERT OR IGNORE INTO powerbi_control VALUES(?,0,0,?,?)',store,now,email),
   q('UPDATE powerbi_control SET paused=?,version=?,updated_at=?,updated_by=? WHERE store_id=?',Number(body.paused),body.version+1,now,email,store),
   q('INSERT INTO audit_log VALUES(?,?,?,?,?,?)',crypto.randomUUID(),store,email,body.paused?'pause':'resume','integrations/powerbi',now),
  ]);
 } else if(request.method!=='GET')return json({error:'Método não permitido.'},405);
 const state=await bridgeControl(env);
 const receipt=await q("SELECT p.captured_at,p.received_at,json_extract(i.data,'$.reference') AS reference FROM powerbi_sync p JOIN imports i ON p.store_id=i.store_id AND p.import_id=i.id WHERE p.store_id=? AND p.source='daily-sales'",store).first();
 const runs=(await q('SELECT run_id,attempt,event,mode,status,started_at,finished_at,elapsed_seconds,code FROM powerbi_runs WHERE store_id=? ORDER BY started_at DESC LIMIT 20',store).all()).results;
 return json({enabled:env.POWERBI_BRIDGE_ENABLED==='1',paused:Boolean(state.paused),version:state.version,updatedAt:state.updated_at,lastSync:receipt,runs});
}
