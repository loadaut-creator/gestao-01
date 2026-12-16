"use client";
import {useEffect,useState} from 'react';
import {Pause,Play,RefreshCw,Activity} from 'lucide-react';
import {api} from '@/lib/cloud/client';
import {bridgeFailureLabel,bridgeRunLabel,bridgeStatus,type BridgeState} from '@/lib/bi/bridge-status';
import {PowerBICredentials} from './powerbi-credentials';
import {GitHubDispatchToken} from './github-dispatch-token';
import {DailyReportSource} from '../bi/daily-report-source';
const date=(value:string|null|undefined)=>value?new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(value)):'Ainda não registrada';
export function PowerBISettings() {
 const [state,setState]=useState<BridgeState|null>(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[now,setNow]=useState(Date.now());
 useEffect(()=>{
  let active=true,pending=false;
  const read=async()=>{if(pending||document.hidden)return;pending=true;try{const result=await api<BridgeState>('integrations/powerbi');if(active){setState(current=>current&&current.version>result.version?current:result);setError('');setNow(Date.now());}}catch{if(active)setError('Não foi possível consultar a integração. Atualize o status para tentar novamente.');}finally{pending=false;}};
  void read();const timer=window.setInterval(()=>void read(),30000);window.addEventListener('focus',read);
  return()=>{active=false;window.clearInterval(timer);window.removeEventListener('focus',read);};
 },[]);
 async function refresh(){setBusy(true);setError('');try{const result=await api<BridgeState>('integrations/powerbi');setState(current=>current&&current.version>result.version?current:result);setNow(Date.now());}catch{setError('Não foi possível atualizar o status.');}finally{setBusy(false);}}
 async function toggle(){if(!state)return;setBusy(true);setError('');setMessage('');try{const result=await api<BridgeState>('integrations/powerbi',{method:'POST',body:JSON.stringify({paused:!state.paused,version:state.version})});setState(result);setMessage(result.paused?'Automação pausada. As vendas salvas foram preservadas.':'Automação retomada. A próxima coleta seguirá o horário programado.');}catch(error){setError(error instanceof Error?error.message:'Não foi possível alterar a automação.');}finally{setBusy(false);}}
 const status=state?bridgeStatus(state,now):null,lastResult=state?.runs.find(run=>run.status!=='paused');
 return <section className="panel bridge-settings" aria-labelledby="bridge-settings-title">
  <div className="bridge-heading"><div><span className="panel-kicker">INTEGRAÇÃO DE VENDAS</span><h2 id="bridge-settings-title"><Activity size={22} aria-hidden="true"/>Power BI Bridge</h2><p>Coleta automática das vendas do próprio dia.</p></div>{status&&<span className={`bridge-badge ${status.warning?'bridge-warning':''}`}>{status.label}</span>}</div>
  {error&&<p role="alert" className="bridge-alert">{error}</p>}
  {!state?<p role="status">{error?'Consulte novamente para carregar os controles.':'Carregando integração…'}</p>:<>
   <dl className="bridge-metrics"><div><dt>Última sincronização concluída</dt><dd>{date(state.lastSync?.captured_at)}</dd></div><div><dt>Dia da venda salva</dt><dd>{state.lastSync?.reference.split('-').reverse().join('/')||'—'}</dd></div><div><dt>Horários · Brasília</dt><dd>08h às 23h · a cada hora</dd></div></dl>
   {status?.needsLogin&&<p role="alert" className="bridge-alert">O robô precisa entrar novamente no Power BI. Confira o acesso salvo abaixo. Se a Microsoft pedir confirmação adicional, renove a sessão pelo assistente. A retomada será confirmada após uma nova coleta bem-sucedida.</p>}
   {lastResult?.status==='failed'&&!status?.needsLogin&&<p className="bridge-alert" role="status">{bridgeFailureLabel(lastResult.code)}</p>}
   {status?.label==='Sem confirmação'&&<p className="bridge-alert" role="status">A execução ultrapassou o tempo previsto sem confirmar o resultado. As vendas anteriores continuam salvas.</p>}
   <div className="cloud-actions"><button type="button" className="button button-primary" onClick={()=>void toggle()} disabled={busy||!state.enabled}>{state.paused?<Play size={16}/>:<Pause size={16}/>} {state.paused?'Continuar automação':'Pausar automação'}</button></div>
   <p className="form-help">A pausa impede novas coletas e bloqueia novos envios, inclusive de uma coleta em andamento. Os disparos pausados fazem somente uma verificação curta, que ainda pode consumir minutos gratuitos. O GitHub pode atrasar os horários programados.</p>
   <PowerBICredentials/>
   <DailyReportSource/>
   <GitHubDispatchToken/>
   <details><summary>Como renovar o acesso</summary><p>O robô reutiliza a sessão autenticada e pode tentar entrar com o acesso salvo nesta área. Se a Microsoft pedir confirmação adicional, o responsável deve entrar na janela do assistente de renovação. A sessão protegida precisa ser enviada ao robô e uma nova coleta deve confirmar o acesso. Entrar no Power BI em uma aba comum não renova automaticamente a sessão do coletor.</p></details>
   <h3>Histórico de execuções</h3>
   {state.runs.length?<div className="table-scroll" role="region" aria-label="Histórico da integração Power BI" tabIndex={0}><table className="bi-history-table"><thead><tr><th scope="col">Início · Brasília</th><th scope="col">Resultado</th><th scope="col">Duração</th><th scope="col">Disparo</th></tr></thead><tbody>{state.runs.map(run=><tr key={`${run.run_id}-${run.attempt}`}><td>{date(run.started_at)}</td><td>{bridgeRunLabel(run,now)}{run.status==='failed'&&<small className="bridge-run-detail">{bridgeFailureLabel(run.code)}</small>}</td><td>{run.finished_at?`${Math.max(0,Math.round((Date.parse(run.finished_at)-Date.parse(run.started_at))/1000))} s`:'—'}</td><td>{run.event==='schedule'?'Agendado':'Painel ou agendador'}{run.mode==='dry-run'?' · validação':''}</td></tr>)}</tbody></table></div>:<p className="form-help">As próximas execuções aparecerão aqui. As vendas já recebidas continuam disponíveis no sistema.</p>}
   <p className="form-help">Últimas 20 execuções. “Vendas recebidas” exige confirmação de recebimento pelo sistema; uma validação não envia dados. O histórico ainda não distingue um clique no painel de um disparo pelo agendador externo.</p>
  </>}
  <div className="cloud-actions"><button type="button" className="button button-neutral" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={16}/> {busy?'Aguarde…':'Atualizar status'}</button></div>
  {message&&<p role="status">{message}</p>}
 </section>;
}
