import type {CloudEnv} from './auth';
import {bridgeControl} from './powerbi-monitor';
import {getGitHubDispatchToken} from './github-dispatch-token';
import type {BridgeRun} from '../bi/bridge-status';

const workflow = 'https://api.github.com/repos/loadaut-creator/powerbi-bridge/actions/workflows/sync.yml/dispatches';
const json = (body: unknown, status = 200) => Response.json(body, {status, headers:{'Cache-Control':'no-store'}});
const timeout = 15 * 60_000;
type Dispatch = {request_id:string; requested_at:string; run_id:string|null; dispatch_error:string|null};

export async function handleDailyDispatch(request:Request, env:CloudEnv, send:typeof fetch = fetch) {
 const token = await getGitHubDispatchToken(env);
 const enabled = env.POWERBI_BRIDGE_ENABLED === '1' && Boolean(token);
 const paused = Boolean((await bridgeControl(env)).paused);
 const store = env.STORE_ID || 'visao-308';
 const q = (sql:string, ...values:string[]) => env.DB.prepare(sql).bind(...values);
 const now = Date.now();
 const dispatch = enabled
  ? await q('SELECT request_id, requested_at, run_id, dispatch_error FROM powerbi_daily_dispatch WHERE store_id=?',store).first<Dispatch>()
  : null;
 const run = dispatch?.run_id
  ? await q("SELECT * FROM powerbi_runs WHERE store_id=? AND run_id=? AND mode='upload' AND event='workflow_dispatch' ORDER BY attempt DESC LIMIT 1",store,dispatch.run_id).first<BridgeRun>()
  : null;
 const expired = Boolean(dispatch && now - Date.parse(dispatch.requested_at) >= timeout);
 const active = Boolean(dispatch && !expired && !dispatch.dispatch_error && (!run || run.status === 'running'));
 if (request.method === 'GET') {
  return json({enabled,paused,active,run,requested:Boolean(dispatch),expired,dispatchError:dispatch?.dispatch_error ?? null});
 }
 if (request.method !== 'POST') return json({error:'Método não permitido.'},405);
 if (!enabled) return json({error:'O disparo de vendas aguarda a configuração da integração.'},503);
 if (paused) return json({error:'Retome a automação em Configurações para atualizar as vendas.'},423);
 if (active || (dispatch && now - Date.parse(dispatch.requested_at) < 60_000)) {
  return json({error:'Já houve uma solicitação recente. Aguarde antes de tentar novamente.'},409);
 }
 const id = crypto.randomUUID();
 const timestamp = new Date(now).toISOString();
 // Compare and swap the per-store reservation so concurrent clicks cannot dispatch twice.
 const reserved = await q(
  'INSERT INTO powerbi_daily_dispatch VALUES(?,?,?,NULL,NULL) ON CONFLICT(store_id) DO UPDATE SET request_id=excluded.request_id, requested_at=excluded.requested_at, run_id=NULL, dispatch_error=NULL WHERE powerbi_daily_dispatch.request_id=? RETURNING request_id',
  store,id,timestamp,dispatch?.request_id ?? '',
 ).first<{request_id:string}>();
 if (!reserved) return json({error:'Outra atualização acabou de ser solicitada.'},409);

 let runId: string | undefined;
 let dispatchError = 'Não foi possível confirmar o disparo. Aguarde antes de tentar novamente.';
 try {
  const response = await send(workflow,{
   method:'POST',redirect:'manual',signal:AbortSignal.timeout(10_000),
   headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json','Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'Visao308-Daily-Bridge'},
   body:JSON.stringify({ref:'main',inputs:{mode:'upload'},return_run_details:true}),
  });
  if (response.status === 200) {
   const result = await response.json() as {workflow_run_id?:unknown};
   if (Number.isSafeInteger(result.workflow_run_id) && Number(result.workflow_run_id) > 0) runId = String(result.workflow_run_id);
  } else if (response.status >= 400 && response.status < 500) {
   dispatchError = 'O GitHub recusou a solicitação. Confira a configuração da integração.';
   await q('UPDATE powerbi_daily_dispatch SET dispatch_error=? WHERE store_id=? AND request_id=?',dispatchError,store,id).run();
  }
 } catch {
  // An uncertain response can still mean GitHub queued the run. Keep the reservation.
 }
 if (!runId) return json({error:dispatchError},503);
 await q('UPDATE powerbi_daily_dispatch SET run_id=? WHERE store_id=? AND request_id=?',runId,store,id).run();
 return json({ok:true},202);
}
