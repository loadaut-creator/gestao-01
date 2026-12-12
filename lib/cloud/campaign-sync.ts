import {z} from 'zod';
import type {CloudEnv} from './auth';
import {campaignSchema,rankingMappingSchema,type Campaign} from '../campaigns/model';
import {normalizeIdentifier} from '../bi/model';
import {bridgeControl,integrationAccess} from './powerbi-monitor';
import {getGitHubDispatchToken} from './github-dispatch-token';

const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const idSchema=z.string().uuid();
const codes=z.enum(['authentication_required','export_unavailable','validation_failed','dispatch_failed','request_expired','campaign_changed','unexpected_error','campaign_period_mismatch','campaign_columns_missing','campaign_totals_mismatch','campaign_sector_missing','campaign_empty','export_timeout','download_timeout','download_incomplete']);
const rowSchema=z.object({seller:z.string().trim().min(1).max(500),value:z.number().finite().nonnegative().max(1e15)}).strict();
const resultSchema=z.object({id:idSchema,capturedAt:z.string().datetime(),rows:z.array(rowSchema).min(1).max(20000),mapping:rankingMappingSchema.optional()}).strict();
type Job={id:string;campaign_id:string;status:string;source:string;requested_at:string;finished_at:string|null;code:string|null;fingerprint:string|null};
export function campaignSource(c:Campaign){return {url:c.powerBiUrl,sector:c.sector,metric:c.metric,startsAt:c.startsAt,endsAt:c.endsAt,updatedAt:c.updatedAt,...c.rankingImport?{mapping:c.rankingImport.mapping}:{}};}
export function validCampaignUrl(value:string){try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='app.powerbi.com'&&!u.username&&!u.password&&!u.port&&/^\/groups\//.test(u.pathname);}catch{return false;}}
const configured=async(env:CloudEnv)=>env.POWERBI_CAMPAIGNS_ENABLED==='1'&&Boolean(await getGitHubDispatchToken(env));

export async function handleCampaignSyncAdmin(request:Request,env:CloudEnv,actor:string,readBody:(request:Request)=>Promise<unknown>,send:typeof fetch=fetch){
 const store=env.STORE_ID||'visao-308',now=new Date().toISOString();
 const q=(sql:string,...values:(string|number|null)[])=>env.DB.prepare(sql).bind(...values);
 if(!await configured(env))return request.method==='GET'?json({enabled:false,jobs:[]}):json({error:'A coleta de campanhas aguarda a configuração do robô.'},503);
 await q("UPDATE campaign_sync_jobs SET status='failed',code='request_expired',finished_at=? WHERE store_id=? AND status IN ('pending','running') AND requested_at<?",now,store,new Date(Date.now()-15*60000).toISOString()).run();
 if(request.method==='GET'){
  const jobs=(await q('SELECT id,campaign_id,status,requested_at,finished_at,code FROM campaign_sync_jobs j WHERE store_id=? AND id=(SELECT id FROM campaign_sync_jobs latest WHERE latest.store_id=j.store_id AND latest.campaign_id=j.campaign_id ORDER BY requested_at DESC,id DESC LIMIT 1) ORDER BY requested_at DESC LIMIT 100',store).all()).results;
  return json({enabled:true,paused:Boolean((await bridgeControl(env)).paused),jobs});
 }
 if(request.method!=='POST')return json({error:'Método não permitido.'},405);
 if((await bridgeControl(env)).paused||env.POWERBI_BRIDGE_ENABLED!=='1')return json({error:'O robô está pausado ou desativado.'},423);
 const parsed=z.object({campaignId:z.string().min(1).max(100)}).strict().safeParse(await readBody(request));
 if(!parsed.success)return json({error:'Campanha inválida.'},400);
 const campaignId=parsed.data.campaignId;
 const document=await q("SELECT data FROM documents WHERE store_id=? AND resource='campaigns' AND id=?",store,campaignId).first<{data:string}>();
 if(!document)return json({error:'Campanha não encontrada.'},404);
 const c=campaignSchema.parse(JSON.parse(document.data));
 if(c.metric==='quantity'&&!c.rankingImport)return json({error:'Importe a primeira planilha e salve as colunas padrão de quantidade nesta campanha.'},400);
 if(!validCampaignUrl(c.powerBiUrl))return json({error:'Salve um link de relatório do Power BI nesta campanha.'},400);
 const active=await q("SELECT id FROM campaign_sync_jobs WHERE store_id=? AND campaign_id=? AND status IN ('pending','running')",store,campaignId).first<{id:string}>();
 if(active)return json({id:active.id,status:'pending',existing:true},202);
 // One dispatch per minute for the store, to limit accidental quota consumption.
 if(await q('SELECT id FROM campaign_sync_jobs WHERE store_id=? AND requested_at>? LIMIT 1',store,new Date(Date.now()-60000).toISOString()).first())return json({error:'Aguarde um minuto antes de solicitar outra coleta.'},429);
 const id=crypto.randomUUID();
 try{await env.DB.batch([
  q("INSERT INTO campaign_sync_jobs VALUES(?,?,?,'pending',?,?,NULL,NULL,NULL)",store,id,campaignId,JSON.stringify(campaignSource(c)),now),
  q('INSERT INTO audit_log VALUES(?,?,?,?,?,?)',crypto.randomUUID(),store,actor,'request-ranking-sync',`campaigns/${campaignId}`,now),
 ]);}catch{return json({error:'Já existe uma solicitação em andamento. Atualize a página.'},409);}
 let dispatchCode='dispatch_failed';
 try{
  const token=await getGitHubDispatchToken(env);
  if(!token)throw Error('token_unavailable');
  // Fixed destination/workflow; no browser token and no user-controlled GitHub URL.
  const response=await send('https://api.github.com/repos/loadaut-creator/powerbi-bridge/actions/workflows/campaign.yml/dispatches',{
   method:'POST',redirect:'manual',signal:AbortSignal.timeout(10000),headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json','User-Agent':'Visao308-Campaign-Bridge'},
   body:JSON.stringify({ref:'main',inputs:{job_id:id}}),
  });
  if(response.status!==204){dispatchCode=`dispatch_http_${response.status}`;throw Error();}
  return json({id,status:'pending'},202);
 }catch(error){
  if(dispatchCode==='dispatch_failed')dispatchCode=error instanceof Error&&['TimeoutError','AbortError'].includes(error.name)?'dispatch_timeout':'dispatch_runtime';
  await q("UPDATE campaign_sync_jobs SET status='failed',code=?,finished_at=? WHERE store_id=? AND id=? AND status='pending'",dispatchCode,new Date().toISOString(),store,id).run();
  return json({error:'Não foi possível iniciar o robô. O ranking anterior foi preservado.'},503);
 }
}

export async function handleCampaignSyncWorker(request:Request,env:CloudEnv,readBody:(request:Request)=>Promise<unknown>){
 const denied=await integrationAccess(request,env);if(denied)return denied;
 if(!await configured(env)||env.POWERBI_BRIDGE_ENABLED!=='1')return json({error:'Coleta desativada.'},503);
 if((await bridgeControl(env)).paused)return json({error:'Robô pausado.'},423);
 const store=env.STORE_ID!,q=(sql:string,...values:(string|number|null)[])=>env.DB.prepare(sql).bind(...values);
 const getJob=(id:string)=>q('SELECT * FROM campaign_sync_jobs WHERE store_id=? AND id=?',store,id).first<Job>();
 const getCampaign=(id:string)=>q("SELECT data FROM documents WHERE store_id=? AND resource='campaigns' AND id=?",store,id).first<{data:string}>();
 if(request.method==='GET'){
  const parsed=idSchema.safeParse(new URL(request.url).searchParams.get('id'));if(!parsed.success)return json({error:'Solicitação inválida.'},400);
  const job=await getJob(parsed.data);if(!job)return json({error:'Solicitação não encontrada.'},404);
  if(!['pending','running'].includes(job.status)||Date.now()-Date.parse(job.requested_at)>15*60000)return json({error:'Solicitação encerrada ou expirada.'},409);
  const doc=await getCampaign(job.campaign_id);
  if(!doc||JSON.stringify(campaignSource(campaignSchema.parse(JSON.parse(doc.data))))!==job.source)return json({error:'Campanha alterada. Solicite novamente.'},409);
  await q("UPDATE campaign_sync_jobs SET status='running' WHERE store_id=? AND id=? AND status='pending'",store,job.id).run();
  return json({id:job.id,campaignId:job.campaign_id,...JSON.parse(job.source)});
 }
 if(request.method!=='POST')return json({error:'Método não permitido.'},405);
 if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return json({error:'Envie JSON.'},415);
 const raw=await readBody(request);
 const failed=z.object({id:idSchema,code:codes}).strict().safeParse(raw);
 if(failed.success){await q("UPDATE campaign_sync_jobs SET status='failed',code=?,finished_at=? WHERE store_id=? AND id=? AND status IN ('pending','running')",failed.data.code,new Date().toISOString(),store,failed.data.id).run();return json({ok:true});}
 const parsed=resultSchema.safeParse(raw);if(!parsed.success)return json({error:'Ranking inválido.'},400);
 const body=parsed.data,job=await getJob(body.id);if(!job)return json({error:'Solicitação não encontrada.'},404);
 const names=body.rows.map(r=>normalizeIdentifier(r.seller));
 if(new Set(names).size!==names.length||names.some(n=>['total','total geral','totais','(em branco)'].includes(n)))return json({error:'Vendedores repetidos ou totalizações inválidas.'},400);
 const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(body))))).map(n=>n.toString(16).padStart(2,'0')).join('');
 if(job.status==='success')return job.fingerprint===fingerprint?json({id:body.id,duplicate:true}):json({error:'Solicitação já confirmada com outro conteúdo.'},409);
 const now=Date.now(),capture=Date.parse(body.capturedAt);
 if(job.status!=='running'||now-Date.parse(job.requested_at)>15*60000||capture<Date.parse(job.requested_at)||capture>now+60000||now-capture>15*60000)return json({error:'Coleta expirada ou não iniciada.'},409);
 // Read revision BEFORE the document, so a concurrent editor cannot be overwritten.
 const version=(await q("SELECT version FROM revisions WHERE store_id=? AND resource='campaigns'",store).first<{version:number}>())?.version||0;
 const doc=await getCampaign(job.campaign_id);if(!doc)return json({error:'Campanha removida.'},409);
 const c=campaignSchema.parse(JSON.parse(doc.data));
 if(c.rankingImport&&JSON.stringify(body.mapping)!==JSON.stringify(c.rankingImport.mapping))return json({error:'O robô não confirmou as colunas padrão desta campanha. Atualize o coletor e solicite novamente.'},409);
 if(JSON.stringify(campaignSource(c))!==job.source)return json({error:'Campanha alterada durante a coleta. Solicite novamente.'},409);
 const next=campaignSchema.parse({...c,updatedAt:body.capturedAt,ranking:{fileName:'Power BI',importedAt:body.capturedAt,rows:body.rows}});
 try{await env.DB.batch([
  q("UPDATE campaign_sync_jobs SET status='success',finished_at=?,fingerprint=? WHERE store_id=? AND id=?",new Date().toISOString(),fingerprint,store,job.id),
  q("INSERT OR IGNORE INTO revisions VALUES(?,'campaigns',0)",store),
  q("UPDATE revisions SET version=? WHERE store_id=? AND resource='campaigns'",version+1,store),
  q("UPDATE documents SET data=? WHERE store_id=? AND resource='campaigns' AND id=?",JSON.stringify(next),store,c.id),
  q('INSERT INTO audit_log VALUES(?,?,?,?,?,?)',crypto.randomUUID(),store,'integration:powerbi','sync-ranking',`campaigns/${c.id}`,new Date().toISOString()),
 ]);}catch{
  const latest=await getJob(job.id);if(latest?.status==='success'&&latest.fingerprint===fingerprint)return json({id:body.id,duplicate:true});
  return json({error:'Ranking não confirmado. Repita a mesma solicitação.'},409);
 }
 return json({id:body.id,duplicate:false},201);
}
