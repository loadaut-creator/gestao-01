"use client";
import {GoalPanelToggle,GoalPanelBody} from './goals-layout';
import {useEffect,useMemo,useState} from 'react';
import {RefreshCw} from 'lucide-react';
import {TeamDatePicker} from '../team/team-date-picker';
import {api,isCloud,refreshCloud} from '@/lib/cloud/client';
import type {ImportRecord} from '@/lib/bi/model';
import type {Employee} from '@/lib/team/model';
import {GOAL_METRICS,GOAL_SECTORS,type GoalMetric,type MonthlyGoal} from '@/lib/goals/model';
import {loadDailyGoals,subscribeToDailyGoals} from '@/lib/goals/daily-repository';
import type {DailyGoal} from '@/lib/goals/daily';
import {dailyPerformance,PERFORMANCE_METRICS} from '@/lib/goals/performance';
import {latestDailyImports} from '@/lib/sales/dashboard';
import {useBusinessDay} from '@/lib/sales/use-business-day';
import {useGoalSnapshots} from '@/lib/goals/use-snapshots';

const percent=(value:number)=>`${value.toLocaleString('pt-BR',{maximumFractionDigits:1})}%`;
function valueText(value:number,metric:GoalMetric,target=false) {
 if(metric==='clientPremium')return percent(value);
 return value.toLocaleString('pt-BR',metric==='clients'?{maximumFractionDigits:target?2:0}:{style:'currency',currency:'BRL'});
}
const normalized=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');

export function DailyPerformance({month,onMonthChange,goals,employees,imports,onDailyImport,selectedDate,onDateChange}:{month:string;onMonthChange:(month:string)=>void;goals:MonthlyGoal[];employees:Employee[];imports:ImportRecord[];onDailyImport:(record:ImportRecord)=>void;selectedDate?:string;onDateChange?:(value:string)=>void}) {
 const today=useBusinessDay();
 const [internalDate,setInternalDate]=useState(''),[sector,setSector]=useState('Todos'),[search,setSearch]=useState('');
 const requestedDate=selectedDate??internalDate,setDate=(value:string)=>{setInternalDate(value);onDateChange?.(value);};
 const date=requestedDate.startsWith(month)?requestedDate:today.startsWith(month)?today:latestDailyImports(imports,month).at(-1)?.reference??`${month}-01`;
 const {snapshots,error:snapshotError}=useGoalSnapshots(date,date),registered=snapshots.find(snapshot=>snapshot.date===date);
 const [snapshot,setSnapshot]=useState<{date:string;record:ImportRecord|null}|null>(null);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0),[overrides,setOverrides]=useState<DailyGoal[]>([]);
 useEffect(()=>{const read=()=>setOverrides(loadDailyGoals());queueMicrotask(read);return subscribeToDailyGoals(read);},[]);
 useEffect(()=>{
  if(!isCloud())return;
  let active=true,pending=false;
  const read=async(force=false)=>{
   if(pending||(!force&&document.hidden))return;pending=true;if(active)setBusy(true);
   try {
    const [record]=await Promise.all([api<ImportRecord|null>(`daily-sales?date=${encodeURIComponent(date)}`),refreshCloud()]);
    if(active){setSnapshot({date,record});if(record)onDailyImport(record);setError('');}
   }catch{if(active)setError('Não foi possível atualizar o painel. A última coleta confirmada continua identificada abaixo.');}
   finally{pending=false;if(active)setBusy(false);}
  };
  const focus=()=>void read(),timer=window.setInterval(()=>void read(),60000);
  void read(true);window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);
  return()=>{active=false;window.clearInterval(timer);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);};
 },[date,revision,onDailyImport]);
 const cloudRecord=snapshot?.date===date?snapshot.record:undefined;
 const source=isCloud()?(cloudRecord?[cloudRecord]:[]):imports;
 const result=useMemo(()=>dailyPerformance(source,goals,employees,date,overrides,registered),[source,goals,employees,date,overrides,registered]);
 const filtered=result.rows.filter(row=>(sector==='Todos'||row.employee.sector===sector)&&normalized(`${row.employee.name} ${row.employee.registration}`).includes(normalized(search)));
 const loading=isCloud()&&cloudRecord===undefined;
 return <section className="panel daily-performance" aria-labelledby="daily-performance-title">
  <div className="daily-performance-heading"><div><span className="panel-kicker">ENTREGA POR COLABORADOR</span><h2 id="daily-performance-title" tabIndex={-1}>Acompanhamento das metas diárias</h2><p>Última coleta do dia, comparada à meta individual de cada indicador.</p></div><div className="goal-panel-actions"><button className="button button-neutral" type="button" disabled={busy} onClick={()=>setRevision(value=>value+1)}><RefreshCw size={16}/>{busy?'Atualizando…':'Atualizar painel'}</button><GoalPanelToggle id="daily-performance" title="Acompanhamento diário"/></div></div>
  <GoalPanelBody id="daily-performance">
  <div className="daily-performance-filters">
   <label className="form-field"><span>Dia das vendas</span><TeamDatePicker label="Dia das vendas" heading="Acompanhamento diário" value={date} onChange={value=>{setDate(value);onMonthChange(value.slice(0,7));}}/></label>
   <label className="form-field"><span>Setor</span><select className="form-control" value={sector} onChange={event=>setSector(event.target.value)}><option value="Todos">Todos os setores</option>{GOAL_SECTORS.map(value=><option value={value} key={value}>{value}</option>)}</select></label>
   <label className="form-field"><span>Colaborador</span><input className="form-control" type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Nome ou matrícula"/></label>
  </div>
  <ul className="delivery-legend" aria-label="Cores de atingimento"><li className="delivery-green">90% ou mais</li><li className="delivery-yellow">50% a menos de 90%</li><li className="delivery-orange">25% a menos de 50%</li><li className="delivery-red">Menos de 25%</li><li className="delivery-unknown">Sem dado ou meta</li></ul>
  {error&&<p role="alert" className="form-error">{error}</p>}
  {snapshotError&&<p role="alert" className="form-error">{snapshotError}</p>}
  <p className="form-help">{registered?`Metas registradas do dia · versão ${registered.version}. Setores e valores preservados na coleta.`:'Meta histórica não registrada: este painel usa as configurações atuais como referência provisória. O histórico não presume metas antigas.'}</p>
  <p className="form-help" role="status">{loading?'Carregando a coleta selecionada…':result.record?`Coleta de ${date.split('-').reverse().join('/')} · atualizada em ${new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(result.record.importedAt))} · Brasília · ${filtered.length} colaboradores`:'Nenhuma coleta diária salva para esta data. Não são estimadas vendas a partir de períodos consolidados.'}</p>
  {!loading&&<div className="table-scroll daily-performance-scroll" role="region" aria-label="Entrega das metas diárias por colaborador" tabIndex={0}><table className="daily-performance-table"><thead><tr><th scope="col">Colaborador</th>{PERFORMANCE_METRICS.map(metric=><th scope="col" key={metric}>{GOAL_METRICS.find(value=>value.key===metric)!.label}</th>)}</tr></thead><tbody>{filtered.map(row=><tr key={row.employee.id}><th scope="row"><strong>{row.employee.name}</strong><small>{row.employee.sector}{row.ambiguous?' · vínculo duplicado na importação':!row.matched?' · sem registro nesta coleta':''}</small></th>{PERFORMANCE_METRICS.map(metric=>{
   const cell=row.cells[metric],label=GOAL_METRICS.find(value=>value.key===metric)!.label;
   return <td key={metric} data-metric={metric} className={`delivery-${cell.band}`}><strong>{cell.actual===null?'—':valueText(cell.actual,metric)}</strong><span>{cell.percent===null?(cell.actual===null?'Sem dado': 'Sem meta'):percent(cell.percent)+' da meta'}</span><small>{cell.target===null?'Meta não definida':`Meta: ${valueText(cell.target,metric,true)}`}</small><span className="sr-only">{label}</span></td>;
  })}</tr>)}</tbody></table>{!filtered.length&&<p className="sales-chart-empty">Nenhum colaborador ativo neste filtro.</p>}</div>}
  <p className="form-help">Totais, MP, Gen/Sim e Clientes: meta do setor ÷ dias informados ÷ colaboradores ativos. Ticket médio e Cliente premium usam diretamente a meta cadastrada. Ajustes individuais de Totais têm prioridade. A cor considera a porcentagem de entrega; acima de 100% continua verde.</p>
  </GoalPanelBody>
 </section>;
}
