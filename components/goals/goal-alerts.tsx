"use client";
import {useEffect,useMemo,useState} from 'react';
import {RefreshCw,ChevronUp,ChevronDown} from 'lucide-react';
import type {ImportRecord} from '@/lib/bi/model';
import type {Employee} from '@/lib/team/model';
import type {MonthlyGoal} from '@/lib/goals/model';
import {goalAlerts,collectionAlerts,type GoalAlert} from '@/lib/goals/alerts';
import {useGoalSnapshots} from '@/lib/goals/use-snapshots';
import {useBusinessDay} from '@/lib/sales/use-business-day';
import {latestDailyImports} from '@/lib/sales/dashboard';
import {api,cloud,isCloud} from '@/lib/cloud/client';
import type {BridgeState} from '@/lib/bi/bridge-status';
import {listImports} from '@/lib/bi/repository';
import {TeamDatePicker} from '../team/team-date-picker';
import {usePanelCollapsed} from './goals-layout';
import {loadDailyGoals,subscribeToDailyGoals} from '@/lib/goals/daily-repository';
import type {DailyGoal} from '@/lib/goals/daily';

const categories={performance:'Atingimento',data:'Dados',update:'Atualização'};
export function GoalAlerts({month,onMonthChange,selectedDate,onDateChange,goals,employees,imports,importsReady,onImports}:{month:string;onMonthChange:(value:string)=>void;selectedDate:string;onDateChange:(value:string)=>void;goals:MonthlyGoal[];employees:Employee[];imports:ImportRecord[];importsReady:boolean;onImports:(records:ImportRecord[])=>void}) {
 const today=useBusinessDay(),date=selectedDate.startsWith(month)?selectedDate:today.startsWith(month)?today:latestDailyImports(imports,month).at(-1)?.reference??`${month}-01`;
 const {snapshots,loading,error:snapshotError,refresh}=useGoalSnapshots(date,date);
 const [bridge,setBridge]=useState<BridgeState|null>(null),[bridgeError,setBridgeError]=useState(''),[readError,setReadError]=useState(''),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[now,setNow]=useState(()=>new Date());
 const [category,setCategory]=useState('all'),[limit,setLimit]=useState(12);
 const [collapsed,setCollapsed]=usePanelCollapsed('alerts');
 const [overrides,setOverrides]=useState<DailyGoal[]>([]);
 useEffect(()=>{const read=()=>setOverrides(loadDailyGoals());queueMicrotask(read);return subscribeToDailyGoals(read);},[]);
 const canMonitor=isCloud()&&cloud.session.role==='admin'&&date===today;
 useEffect(()=>{
  if(!canMonitor)return;let active=true,pending=false;
  const read=async(force=false)=>{if(pending||(!force&&document.hidden))return;pending=true;try{const state=await api<BridgeState>('integrations/powerbi');if(active){setBridge(state);setBridgeError('');setNow(new Date());}}catch{if(active)setBridgeError('Não foi possível consultar a integração. Isso não confirma falha na coleta.');}finally{pending=false;}};
  const focus=()=>void read(),timer=window.setInterval(focus,60000);void read(true);window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);
  return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);};
 },[canMonitor,revision]);
 const alerts=useMemo(()=>{
  if(!importsReady)return [];
  const result=goalAlerts(imports,goals,employees,date,snapshots.find(snapshot=>snapshot.date===date),!loading&&!snapshotError,now,overrides);
  if(canMonitor&&bridge&&!bridgeError)result.push(...collectionAlerts(bridge,date,now));
  const rank={danger:0,warning:1,info:2};return result.sort((a,b)=>rank[a.severity]-rank[b.severity]||a.category.localeCompare(b.category)||a.id.localeCompare(b.id));
 },[importsReady,imports,goals,employees,date,snapshots,loading,snapshotError,now,canMonitor,bridge,bridgeError,overrides]);
 const filtered=alerts.filter(alert=>category==='all'||alert.category===category),pending=!importsReady||(loading&&!snapshotError);
 const reload=async()=>{if(busy)return;setBusy(true);setReadError('');try{onImports(await listImports());refresh();setRevision(value=>value+1);setNow(new Date());}catch{setReadError('Não foi possível atualizar as vendas salvas. Os dados anteriores continuam disponíveis.');}finally{setBusy(false);}};
 return <section className="panel goal-alerts" aria-labelledby="goal-alerts-title"><div className="daily-performance-heading"><div><span className="panel-kicker">PONTOS DE ATENÇÃO</span><h2 id="goal-alerts-title" tabIndex={-1}>Alertas de acompanhamento</h2>{!collapsed&&<p>Ocorrências da data selecionada e cobertura das coletas anteriores do mês.</p>}</div><div className="goal-alert-actions">{!collapsed&&<button type="button" className="button button-neutral" disabled={busy} onClick={()=>void reload()}><RefreshCw size={16}/>{busy?'Atualizando…':'Atualizar alertas'}</button>}<button type="button" className="button button-neutral" aria-expanded={!collapsed} aria-controls="goal-alerts-content" onClick={()=>setCollapsed(value=>!value)}>{collapsed?<ChevronDown size={16} aria-hidden="true"/>:<ChevronUp size={16} aria-hidden="true"/>}{collapsed?'Expandir painel':'Recolher painel'}</button></div></div>
  <div className="goal-alert-counts" aria-label="Contagem de alertas">{Object.entries(categories).map(([key,label])=><span key={key}><strong>{alerts.filter(alert=>alert.category===key).length}</strong> {label}</span>)}</div>
  <div id="goal-alerts-content" hidden={collapsed}>
  <div className="daily-performance-filters"><label className="form-field"><span>Data dos alertas</span><TeamDatePicker label="Data dos alertas" heading="Alertas de acompanhamento" value={date} onChange={value=>{onDateChange(value);onMonthChange(value.slice(0,7));setLimit(12);}}/></label><label className="form-field"><span>Tipo de alerta</span><select className="form-control" value={category} onChange={event=>{setCategory(event.target.value);setLimit(12);}}><option value="all">Todos os tipos</option>{Object.entries(categories).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label></div>
  {[readError,snapshotError,canMonitor?bridgeError:''].filter(Boolean).map(text=><p key={text} className="form-error" role="alert">{text}</p>)}
  <p className="form-help" role="status">{pending?'Consultando vendas e metas registradas…':`${filtered.length} alertas neste filtro. Os resultados refletem a última coleta salva, sem concluir ausência de vendas ou de trabalho.`}</p>
  {!pending&&!filtered.length&&<p className="goal-alert-empty">Nenhum alerta identificado nos dados disponíveis para este filtro.</p>}
  {!pending&&<ul className="goal-alert-list">{filtered.slice(0,limit).map((alert:GoalAlert)=><li className={`goal-alert-item goal-alert-${alert.severity}`} key={alert.id}><div className="goal-alert-meta"><span>{categories[alert.category]}</span><time dateTime={alert.date}>{alert.date.split('-').reverse().join('/')}</time>{alert.sector&&<span>{alert.sector}</span>}</div><h3>{alert.title}</h3><p>{alert.detail}</p><a className="button button-neutral" href={alert.href==='#snapshot-correction-title'&&cloud.session.role!=='admin'?'#daily-performance-title':alert.href}>{alert.href==='#snapshot-correction-title'&&cloud.session.role!=='admin'?'Consultar meta':alert.action}</a></li>)}</ul>}
  {!pending&&filtered.length>limit&&<button type="button" className="button button-neutral" onClick={()=>setLimit(value=>value+12)}>Mostrar mais {Math.min(12,filtered.length-limit)} alertas</button>}
  <p className="form-help">Atualizar alertas consulta os dados já salvos; não dispara uma exportação no Power BI. O painel diário abaixo acompanha a mesma data. Os alertas desaparecem quando os dados atualizados deixam de atender à condição. O status automático de hoje é consultado apenas pelo administrador.</p>
  </div>
 </section>;
}
