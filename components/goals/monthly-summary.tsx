"use client";
import {GoalPanelToggle,GoalPanelBody} from './goals-layout';
import {useMemo,useState} from 'react';
import type {ImportRecord} from '@/lib/bi/model';
import type {Employee} from '@/lib/team/model';
import {GOAL_SECTORS,type MonthlyGoal} from '@/lib/goals/model';
import {monthlySummary} from '@/lib/goals/monthly-summary';
import {useGoalSnapshots} from '@/lib/goals/use-snapshots';
import {useBusinessDay} from '@/lib/sales/use-business-day';
import {deliveryBand} from '@/lib/goals/performance';

const money=(value:number|null)=>value===null?'—':value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const percent=(value:number|null)=>value===null?'Sem comparação':`${value.toLocaleString('pt-BR',{maximumFractionDigits:1})}%`;
const searchKey=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
export function MonthlySummary({month,onMonthChange,imports,goals,employees}:{month:string;onMonthChange:(month:string)=>void;imports:ImportRecord[];goals:MonthlyGoal[];employees:Employee[]}) {
 const today=useBusinessDay(),last=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10),end=month===today.slice(0,7)?today:last;
 const {snapshots,loading,error}=useGoalSnapshots(`${month}-01`,end);
 const [sector,setSector]=useState('Todos'),[search,setSearch]=useState('');
 const result=useMemo(()=>monthlySummary(imports,goals,employees,month,end,snapshots),[imports,goals,employees,month,end,snapshots]);
 const rows=result.rows.filter(row=>(sector==='Todos'||row.sector===sector)&&searchKey(`${row.employee.name} ${row.employee.registration}`).includes(searchKey(search)));
 const sectors=result.sectors.filter(row=>sector==='Todos'||row.sector===sector);
 const measured=rows.filter(row=>row.sales!==null),sales=measured.length?measured.reduce((sum,row)=>sum+row.sales!,0):null;
 return <section className="panel monthly-performance" aria-labelledby="monthly-performance-title">
  <div className="daily-performance-heading"><div><span className="panel-kicker">CONSOLIDADO DO MÊS</span><h2 id="monthly-performance-title" tabIndex={-1}>Resumo mensal de desempenho</h2><p>Vendas diárias acumuladas até {end.split('-').reverse().join('/')} e entrega das metas registradas.</p></div><GoalPanelToggle id="monthly-summary" title="Resumo mensal"/></div>
  <GoalPanelBody id="monthly-summary">
  <div className="daily-performance-filters">
   <label className="form-field"><span>Mês do resumo</span><input type="month" className="form-control" value={month} onChange={event=>{if(event.target.value)onMonthChange(event.target.value);}}/></label>
   <label className="form-field"><span>Setor do resumo</span><select className="form-control" value={sector} onChange={event=>setSector(event.target.value)}><option value="Todos">Todos os setores</option>{GOAL_SECTORS.map(value=><option key={value}>{value}</option>)}</select></label>
   <label className="form-field"><span>Colaborador do resumo</span><input type="search" className="form-control" placeholder="Nome ou matrícula" value={search} onChange={event=>setSearch(event.target.value)}/></label>
  </div>
  {error&&<p className="form-error" role="alert">{error}</p>}
  <div className="monthly-summary-stats"><article><span>Vendas vinculadas no filtro</span><strong>{money(sales)}</strong><small>{rows.length} vínculos de colaborador e setor</small></article><article><span>Dias com coleta</span><strong>{result.collectedDays} / {result.days}</strong><small>Uma coleta por dia</small></article><article><span>Dias com metas registradas</span><strong>{loading?'…':`${result.registeredDays} / ${result.days}`}</strong><small>Metas históricas preservadas</small></article></div>
  <p className="form-help" role="status">{loading?'Consultando metas registradas do mês…':`Consolidado de ${result.collectedDays} dias com coleta. Dias sem venda ou meta registrada não contam como abaixo da meta.`}</p>
  {(result.unmatchedRows>0||result.blankSalesRows>0)&&<p className="form-help monthly-coverage">Cobertura da loja: {result.unmatchedRows} registros sem vínculo confirmado, somando {money(result.unmatchedSales)}. {result.blankSalesRows} registros sem valor de venda. Esses registros não são atribuídos aos setores ou colaboradores. Os totais vinculados podem ser parciais.</p>}
  <h3>Desempenho por setor</h3><p className="form-help">O filtro de colaborador afeta somente o resumo individual e o total vinculado acima. A tabela de setores mantém todos os colaboradores do setor selecionado.</p>
  <div className="table-scroll monthly-summary-scroll" role="region" aria-label="Resumo mensal por setor" tabIndex={0}><table className="monthly-summary-table"><thead><tr><th scope="col">Setor</th><th scope="col">Vendas vinculadas</th><th scope="col">Meta mensal configurada</th><th scope="col">Atingimento mensal</th><th scope="col">Dias atingidos</th><th scope="col">Dias abaixo</th><th scope="col">Sem comparação</th></tr></thead><tbody>{sectors.map(row=><tr key={row.sector}><th scope="row">{row.sector}</th><td>{money(row.sales)}</td><td>{money(row.target)}</td><td className={`delivery-${deliveryBand(row.attainment)}`}>{percent(row.attainment)}</td><td>{row.achieved}</td><td>{row.below}</td><td>{row.missing}</td></tr>)}</tbody></table></div>
  <p className="form-help">A meta mensal é a configuração atual do mês, sem rateio estimado. Um dia do setor só é comparável quando todos os colaboradores registrados têm venda e meta disponíveis. Atingido significa 100% ou mais.</p>
  <h3>Desempenho por colaborador</h3><div className="table-scroll monthly-summary-scroll" role="region" aria-label="Resumo mensal por colaborador" tabIndex={0}><table className="monthly-summary-table"><thead><tr><th scope="col">Colaborador / setor</th><th scope="col">Vendas no mês</th><th scope="col">Vendas em dias comparáveis</th><th scope="col">Metas dos dias comparáveis</th><th scope="col">Atingimento comparável</th><th scope="col">Dias atingidos</th><th scope="col">Dias abaixo</th><th scope="col">Sem comparação</th></tr></thead><tbody>{rows.map(row=><tr key={`${row.employee.id}:${row.sector}`}><th scope="row"><strong>{row.employee.name}</strong><small>{row.sector}</small></th><td>{money(row.sales)}</td><td>{money(row.comparableDays?row.comparableSales:null)}</td><td>{money(row.comparableDays?row.comparableTarget:null)}</td><td className={`delivery-${deliveryBand(row.attainment)}`}>{percent(row.attainment)}</td><td>{row.achieved}</td><td>{row.below}</td><td>{row.missing}</td></tr>)}</tbody></table>{!rows.length&&<p className="sales-chart-empty">Nenhum colaborador neste filtro.</p>}</div>
  <p className="form-help">O atingimento individual usa vendas e metas dos mesmos dias comparáveis. Vendas de dias antigos sem meta registrada continuam no acumulado, mas ficam fora desse percentual. Quando há troca de setor, o colaborador aparece em linhas separadas por setor. Vínculos anteriores ao registro histórico usam a equipe atualmente disponível. Não há soma de coletas repetidas, consolidados de períodos, ticket médio ou percentuais.</p>
  </GoalPanelBody>
 </section>;
}
