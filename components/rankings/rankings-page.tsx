"use client";
import {useEffect,useMemo,useState} from 'react';
import {Search} from 'lucide-react';
import {subscribeToImports} from '@/lib/bi/repository';
import type {ImportRecord} from '@/lib/bi/model';
import {loadEmployees,subscribeToEmployeeChanges} from '@/lib/team/repository';
import type {Employee} from '@/lib/team/model';
import {loadDailySectorGoals,subscribeToGoals} from '@/lib/goals/repository';
import type {MonthlyGoal} from '@/lib/goals/model';
import {loadDailyGoals,subscribeToDailyGoals} from '@/lib/goals/daily-repository';
import type {DailyGoal} from '@/lib/goals/daily';
import {calendarDays} from '@/lib/goals/daily';
import {businessDate,monthKeys} from '@/lib/sales/dashboard';
import {integrationPerformance} from '@/lib/integration/performance';

const money=(value:number|null)=>value===null?'—':value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const percent=(value:number|null)=>value===null?'—':`${value.toLocaleString('pt-BR',{maximumFractionDigits:1})}%`;
const band=(value:number|null)=>value===null?'unknown':value>=100?'green':value>=80?'yellow':value>=50?'orange':'red';
const monthLabel=(month:string)=>new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${month}-01T12:00:00Z`));

export function RankingsPage(){
 const today=businessDate();
 const [month,setMonth]=useState(today.slice(0,7)),[days,setDays]=useState(Number(today.slice(8))),[search,setSearch]=useState('');
 const [imports,setImports]=useState<ImportRecord[]|null>(null),[employees,setEmployees]=useState<Employee[]>([]),[goals,setGoals]=useState<MonthlyGoal[]>([]),[overrides,setOverrides]=useState<DailyGoal[]>([]),[error,setError]=useState('');
 useEffect(()=>{
  const read=()=>{try{setEmployees(loadEmployees());setGoals(loadDailySectorGoals());setOverrides(loadDailyGoals());}catch{setError('Não foi possível carregar as metas ou a equipe. Atualize a página.');}};
  queueMicrotask(read);
  const unsubs=[subscribeToImports(records=>{setImports(records);setError('');},()=>setError('Não foi possível carregar as vendas. Atualize a página.')),subscribeToEmployeeChanges(read),subscribeToGoals(read),subscribeToDailyGoals(read)];
  return()=>unsubs.forEach(unsub=>unsub());
 },[]);
 const months=[...new Set([today.slice(0,7),...monthKeys(imports??[]),...goals.map(goal=>goal.month)])].sort().reverse();
 const maxDays=calendarDays(month),count=Math.max(1,Math.min(maxDays,days||1));
 const result=useMemo(()=>integrationPerformance(imports??[],employees,goals,overrides,month,count),[imports,employees,goals,overrides,month,count]);
 const filtered=result.rows.filter(row=>row.employee.name.toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR')));
 return <div className="integration-page">
  <section className="panel integration-controls" aria-labelledby="integration-window-title">
   <div><h2 id="integration-window-title">Desempenho por colaborador</h2><p>Vendas diárias comparadas com as metas individuais. O acumulado usa os dias 1 até o dia escolhido.</p></div>
   <div className="integration-filters">
    <label className="form-field"><span>Mês</span><select className="form-control" value={month} onChange={event=>{const next=event.target.value;setMonth(next);setDays(next===today.slice(0,7)?Number(today.slice(8)):calendarDays(next));}}>{months.map(value=><option key={value} value={value}>{monthLabel(value)}</option>)}</select></label>
    <label className="form-field"><span>Quantidade de dias</span><input className="form-control" type="number" min="1" max={maxDays} inputMode="numeric" value={days} onChange={event=>setDays(Math.max(1,Math.min(maxDays,Number(event.target.value)||1)))}/></label>
    <label className="form-field"><span>Colaborador</span><span className="integration-search"><Search size={17} aria-hidden="true"/><input className="form-control" type="search" placeholder="Buscar pelo nome" value={search} onChange={event=>setSearch(event.target.value)}/></span></label>
   </div>
   <p className="form-help" role="status">{imports===null?'Carregando vendas…':`${result.availableDays} de ${count} dias com coleta · Acumulado de 01 a ${String(count).padStart(2,'0')}/${month.slice(5)}/${month.slice(0,4)}`}</p>
  </section>
  <ul className="delivery-legend" aria-label="Faixas de atingimento"><li className="delivery-green">100% ou mais</li><li className="delivery-yellow">80% a menos de 100%</li><li className="delivery-orange">50% a menos de 80%</li><li className="delivery-red">Menos de 50%</li><li className="delivery-unknown">Sem dado ou meta</li></ul>
  {error&&<p className="team-notice error" role="alert">{error}</p>}
  {imports!==null&&!result.availableDays&&<p className="panel integration-empty">Nenhuma venda diária encontrada neste intervalo. As metas continuam disponíveis para consulta.</p>}
  <section className="panel integration-results" aria-labelledby="integration-results-title"><h2 id="integration-results-title">Resultado da equipe</h2>
   <div className="table-scroll integration-table-scroll" role="region" aria-label="Resultados individuais e metas" tabIndex={0}><table className="integration-table"><thead><tr><th scope="col">Colaborador</th><th scope="col">Meta acumulada</th><th scope="col">Vendido no período</th><th scope="col">Atingimento</th><th scope="col">No dia {String(count).padStart(2,'0')}</th></tr></thead><tbody>{filtered.map(row=><tr key={row.employee.id}><th scope="row"><strong>{row.employee.name}</strong><small>{row.employee.sector} · {row.actualDays} {row.actualDays===1?'dia com venda':'dias com venda'}</small></th><td>{money(row.total.target)}</td><td>{money(row.total.actual)}</td><td><span className={`integration-badge delivery-${band(row.total.percent)}`}>{percent(row.total.percent)}</span></td><td><strong>{money(row.day.actual)}</strong><small>Meta {money(row.day.target)} · <span className={`integration-badge delivery-${band(row.day.percent)}`}>{percent(row.day.percent)}</span></small></td></tr>)}</tbody></table></div>
   {!filtered.length&&<p className="integration-empty">{employees.length?'Nenhum colaborador encontrado.':'Nenhum colaborador ativo com função de vendas.'}</p>}
   <p className="form-help">Meta acumulada = meta diária individual × quantidade de dias. O valor vendido soma apenas a última coleta de cada dia. Dias sem coleta não são estimados.</p>
  </section>
 </div>;
}

