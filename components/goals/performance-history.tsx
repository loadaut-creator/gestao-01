"use client";
import {GoalPanelToggle,GoalPanelBody} from './goals-layout';
import {useEffect,useMemo,useState} from 'react';
import type {ImportRecord} from '@/lib/bi/model';
import type {Employee} from '@/lib/team/model';
import {GOAL_METRICS,GOAL_SECTORS,type GoalMetric,type MonthlyGoal} from '@/lib/goals/model';
import {performanceHistory} from '@/lib/goals/history';
import {loadDailyGoals,subscribeToDailyGoals} from '@/lib/goals/daily-repository';
import type {DailyGoal} from '@/lib/goals/daily';
import {useBusinessDay} from '@/lib/sales/use-business-day';
import {TeamDatePicker} from '../team/team-date-picker';
import {useGoalSnapshots} from '@/lib/goals/use-snapshots';
import {SnapshotCorrection} from './snapshot-correction';

const pct=(value:number)=>`${value.toLocaleString('pt-BR',{maximumFractionDigits:1})}%`;
const valueText=(value:number,metric:GoalMetric)=>metric==='clientPremium'?pct(value):value.toLocaleString('pt-BR',metric==='clients'?{maximumFractionDigits:2}:{style:'currency',currency:'BRL'});
const folded=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
export function PerformanceHistory({month,imports,goals,employees}:{month:string;imports:ImportRecord[];goals:MonthlyGoal[];employees:Employee[]}) {
 const today=useBusinessDay();
 const last=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);
 const [range,setRange]=useState({month,start:`${month}-01`,end:month===today.slice(0,7)?today:last});
 const start=range.month===month?range.start:`${month}-01`,end=range.month===month?range.end:month===today.slice(0,7)?today:last;
 const {snapshots,loading,error:snapshotError}=useGoalSnapshots(start,end);
 const [metric,setMetric]=useState<GoalMetric>('sale'),[sector,setSector]=useState('Todos'),[search,setSearch]=useState('');
 const [overrides,setOverrides]=useState<DailyGoal[]>([]);
 useEffect(()=>{const read=()=>setOverrides(loadDailyGoals());queueMicrotask(read);return subscribeToDailyGoals(read);},[]);
 const calculation=useMemo(()=>{try{return {result:performanceHistory(imports,goals,employees,start,end,metric,overrides,snapshots),error:''};}catch(cause){return {result:null,error:cause instanceof Error?cause.message:'Não foi possível calcular o histórico.'};}},[imports,goals,employees,start,end,metric,overrides,snapshots]);
 const result=calculation.result;
 const rows=result?.rows.filter(row=>(sector==='Todos'||row.cells.some(cell=>cell.sector===sector))&&folded(`${row.employee.name} ${row.employee.registration} ${row.cells.map(cell=>cell.name??'').join(' ')}`).includes(folded(search)))??[];
 return <section className="panel performance-history" aria-labelledby="performance-history-title">
  <div className="daily-performance-heading"><div><span className="panel-kicker">EVOLUÇÃO POR PERÍODO</span><h2 id="performance-history-title" tabIndex={-1}>Histórico de atingimento diário</h2><p>Uma coluna por dia, usando a última coleta salva de cada data.</p></div><GoalPanelToggle id="history" title="Histórico diário"/></div>
  <GoalPanelBody id="history">
  <div className="daily-performance-filters">
   <label className="form-field"><span>Início do histórico</span><TeamDatePicker label="Início do histórico" heading="Início do histórico" value={start} onChange={value=>setRange({month,start:value,end})}/></label>
   <label className="form-field"><span>Fim do histórico</span><TeamDatePicker label="Fim do histórico" heading="Fim do histórico" value={end} onChange={value=>setRange({month,start,end:value})}/></label>
   <label className="form-field"><span>Indicador do histórico</span><select className="form-control" value={metric} onChange={event=>setMetric(event.target.value as GoalMetric)}>{GOAL_METRICS.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
   <label className="form-field"><span>Setor do histórico</span><select className="form-control" value={sector} onChange={event=>setSector(event.target.value)}><option value="Todos">Todos os setores</option>{GOAL_SECTORS.map(item=><option key={item}>{item}</option>)}</select></label>
   <label className="form-field"><span>Colaborador do histórico</span><input className="form-control" type="search" placeholder="Nome ou matrícula" value={search} onChange={event=>setSearch(event.target.value)}/></label>
  </div>
  <p className="form-help">As metas e os vínculos registrados na primeira coleta do dia são preservados. Dias antigos sem registro mostram as vendas disponíveis, com “Meta histórica não registrada”, sem presumir o atingimento anterior. Cada célula usa o setor e a identificação salvos naquele dia.</p>
  {snapshotError&&<p className="form-error" role="alert">{snapshotError}</p>}
  <ul className="delivery-legend" aria-label="Cores do histórico"><li className="delivery-green">90% ou mais</li><li className="delivery-yellow">50% a menos de 90%</li><li className="delivery-orange">25% a menos de 50%</li><li className="delivery-red">Menos de 25%</li><li className="delivery-unknown">Sem dado ou meta</li></ul>
  {calculation.error?<p role="alert" className="form-error">{calculation.error}</p>:result&&<>
   <p className="form-help" role="status">{loading?'Consultando metas registradas…':`${result.importedDays} de ${result.dates.length} dias com coleta · ${result.snapshotDays} dias com metas registradas · ${rows.length} colaboradores. Meta atingida: 100% ou mais. Dias sem dado ou meta não contam como abaixo.`}</p>
   <div className="table-scroll daily-performance-scroll history-scroll" role="region" aria-label="Histórico de metas por colaborador e dia" tabIndex={0}><table className="daily-performance-table history-table"><thead><tr><th scope="col">Colaborador</th><th scope="col">Resumo dos dias</th>{result.dates.map(date=><th scope="col" key={date}>{date.slice(8)}/{date.slice(5,7)}<small>{date.slice(0,4)}</small></th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.employee.id}><th scope="row"><strong>{row.employee.name}</strong><small>{row.employee.sector}</small></th><td className="history-summary"><strong>{row.achieved} atingidos</strong><span>{row.below} abaixo</span><small>{row.missing} sem dado ou meta</small></td>{row.cells.map(cell=><td key={cell.date} className={`delivery-${cell.band}`}><strong>{cell.actual===null?'—':valueText(cell.actual,metric)}</strong><span>{cell.percent===null?(cell.actual===null?'Sem dado':'Sem meta'):`${pct(cell.percent)} da meta`}</span><small>{cell.hasPeriodGoal?`Meta do período: ${valueText(cell.target!,metric)}`:!cell.historical?'Meta histórica não registrada':cell.target===null?'Meta não definida':`Meta: ${valueText(cell.target,metric)}`}</small><small>{cell.sector}{cell.name&&cell.name!==row.employee.name?` · ${cell.name}`:''}</small>{cell.percent!==null&&<small>{cell.percent>=100?'Meta atingida':'Abaixo da meta'}</small>}{!cell.importedAt&&<small>Sem coleta</small>}</td>)}</tr>)}</tbody></table>{!rows.length&&<p className="sales-chart-empty">Nenhum colaborador ativo neste filtro.</p>}</div>
   <p className="form-help">Consulte até 62 dias. Coletas repetidas do mesmo dia não são somadas. Percentuais de Cliente premium e ticket médio são comparados dia a dia, sem soma entre datas. As cores seguem a mesma legenda do painel diário.</p>
  </>}
  <SnapshotCorrection today={today} snapshot={snapshots.find(snapshot=>snapshot.date===today)}/>
  </GoalPanelBody>
 </section>;
}
