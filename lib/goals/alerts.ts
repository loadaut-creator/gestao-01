import {findEmployeeForSeller,type ImportRecord} from '../bi/model';
import {bridgeFailureLabel,type BridgeState} from '../bi/bridge-status';
import type {Employee} from '../team/model';
import {businessDate,latestDailyImports} from '../sales/dashboard';
import {GOAL_METRICS,sectorGoalMetrics,type MonthlyGoal} from './model';
import type {GoalSnapshot} from './snapshot';
import {dailyPerformance} from './performance';
import {historyDates} from './history';
import type {DailyGoal} from './daily';

export type GoalAlert={id:string;category:'performance'|'data'|'update';severity:'info'|'warning'|'danger';date:string;title:string;detail:string;href:string;action:string;sector?:string;employeeId?:string};
const label=(key:string)=>GOAL_METRICS.find(metric=>metric.key===key)!.label;
const pct=(value:number)=>value<100&&Math.round(value*10)>=1000?'menos de 100%':`${value.toLocaleString('pt-BR',{maximumFractionDigits:1})}%`;
export function goalAlerts(imports:ImportRecord[],goals:MonthlyGoal[],employees:Employee[],date:string,snapshot?:GoalSnapshot,snapshotConfirmed=true,now=new Date(),overrides:DailyGoal[]=[]):GoalAlert[] {
 if(snapshot?.date!==date)snapshot=undefined;
 const alerts:GoalAlert[]=[],{record,rows}=dailyPerformance(imports,goals,employees,date,overrides,snapshot);
 const add=(alert:Omit<GoalAlert,'date'>)=>alerts.push({...alert,date});
 const missingDates=historyDates(date.slice(0,7)+'-01',date).filter(value=>value<date&&value<=businessDate(now)&&!latestDailyImports(imports,value.slice(0,7)).some(item=>item.reference===value));
 if(missingDates.length)add({id:'missing-days',category:'data',severity:'info',title:`${missingDates.length} dias anteriores sem coleta diária salva`,detail:`Datas: ${missingDates.map(value=>value.slice(8)+'/'+value.slice(5,7)).join(', ')}. A ausência de arquivo não é classificada como baixo desempenho.`,href:'/importacao-bi/',action:'Consultar importações'});
 if(!record){add({id:'no-collection',category:'data',severity:'info',title:'Sem coleta diária salva nesta data',detail:'Não há venda medida para comparar. Nenhum colaborador será classificado como abaixo da meta por ausência de coleta.',href:'/importacao-bi/',action:'Consultar importações'});return alerts;}
 if(!snapshot&&snapshotConfirmed)add({id:'no-history',category:'data',severity:'info',title:'Meta histórica não registrada',detail:'As vendas desta data estão disponíveis, mas não há registro das metas do dia. O alerta de baixo atingimento não presume metas antigas.',href:'#performance-history-title',action:'Consultar histórico'});
 const people=rows.map(row=>row.employee),unlinked=record.records.filter(row=>row.sellerUnidentified||!findEmployeeForSeller(row.seller,people));
 if(unlinked.length)add({id:'unlinked',category:'data',severity:'warning',title:`${unlinked.length} vendedores sem vínculo confirmado`,detail:`Confira os identificadores na Equipe e na importação. Exemplos: ${unlinked.slice(0,3).map(row=>row.seller).join('; ')}${unlinked.length>3?'; …':''}. Nenhum vínculo será alterado automaticamente.`,href:'/equipe/',action:'Conferir Equipe'});
 for(const row of rows){
  const context={employeeId:row.employee.id,sector:row.employee.sector};
  if(row.ambiguous){add({...context,id:`ambiguous-${row.employee.id}`,category:'data',severity:'warning',title:`Vínculo duplicado: ${row.employee.name}`,detail:'Mais de uma linha da coleta corresponde a este colaborador. Os valores não foram somados por suposição.',href:'/importacao-bi/',action:'Conferir importação'});continue;}
  const metrics=sectorGoalMetrics(row.employee.sector as 'Balcão'|'Perfumaria'|'Caixa');
  const missing=metrics.filter(metric=>row.cells[metric.key].actual===null);
  if(missing.length)add({...context,id:`missing-${row.employee.id}`,category:'data',severity:'info',title:`Dados não disponíveis: ${row.employee.name}`,detail:row.matched?`Sem valor medido em: ${missing.map(metric=>metric.label).join(', ')}. Ausência de informação não equivale a venda zero.`:'Nenhuma linha foi vinculada a este colaborador na última coleta desta data. Isso não confirma ausência de vendas nem falta ao trabalho.',href:'#daily-performance-title',action:'Consultar painel diário'});
  if(!snapshot)continue;
  const below=metrics.filter(metric=>row.cells[metric.key].percent!==null&&row.cells[metric.key].percent!<100);
  if(below.length)add({...context,id:`below-${row.employee.id}`,category:'performance',severity:'warning',title:`Abaixo da meta na coleta: ${row.employee.name}`,detail:below.map(metric=>`${label(metric.key)}: ${pct(row.cells[metric.key].percent!)} da meta`).join(' · ')+'. O alerta usa a venda e a meta registradas; durante o dia o resultado ainda pode evoluir.',href:'#daily-performance-title',action:'Consultar atingimento'});
  const withoutTarget=metrics.filter(metric=>row.cells[metric.key].actual!==null&&row.cells[metric.key].target===null);
  if(withoutTarget.length)add({...context,id:`target-${row.employee.id}`,category:'data',severity:'info',title:`Meta não definida no registro: ${row.employee.name}`,detail:`Indicadores: ${withoutTarget.map(metric=>metric.label).join(', ')}. Não é possível calcular o atingimento. Metas já registradas só podem ser corrigidas pelo administrador no próprio dia.`,href:date===businessDate(now)?'#snapshot-correction-title':'#performance-history-title',action:date===businessDate(now)?'Consultar correção de hoje':'Consultar histórico'});
 }
 return alerts;
}

export function collectionAlerts(state:BridgeState,date:string,now=new Date()):GoalAlert[] {
 if(date!==businessDate(now))return [];
 const base={category:'update' as const,href:'/configuracoes/#bridge-settings-title',action:'Consultar integração'};
 const alert=(id:string,severity:GoalAlert['severity'],title:string,detail:string,at=date):GoalAlert[]=>[{...base,id,severity,title,detail,date:at}];
 if(!state.enabled)return alert('disabled','info','Automação desativada','A coleta automática está desativada. As vendas já salvas continuam disponíveis.');
 if(state.paused)return alert('paused','info','Automação pausada pelo administrador','A pausa é uma configuração intencional e não será tratada como falha de coleta.');
 const latest=[...state.runs].filter(run=>run.mode!=='dry-run'&&run.status!=='paused').sort((a,b)=>b.started_at.localeCompare(a.started_at))[0];
 if(latest?.status==='running'&&(!state.lastSync||Date.parse(state.lastSync.received_at)<Date.parse(latest.started_at)))return now.getTime()-Date.parse(latest.started_at)>6*60000?alert('unconfirmed','warning','Coleta sem confirmação','A execução ultrapassou seis minutos sem confirmar o resultado. Confira o status antes de repetir a operação.',businessDate(new Date(latest.started_at))):alert('running','info','Coleta em andamento','A execução ainda está em andamento. Aguarde a confirmação de recebimento das vendas.',businessDate(new Date(latest.started_at)));
 if(latest?.status==='failed'&&(!state.lastSync||Date.parse(state.lastSync.received_at)<Date.parse(latest.started_at))){
  const login=['authentication_required','session_missing_or_invalid'].includes(latest.code||'');
  return alert('failed',login?'danger':latest.code==='no_sales_available_for_day'?'info':'warning',login?'Login do Power BI precisa ser renovado':'Última coleta automática não confirmada',bridgeFailureLabel(latest.code),businessDate(new Date(latest.finished_at??latest.started_at)));
 }
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
 const minutes=Number(parts.find(part=>part.type==='hour')!.value)*60+Number(parts.find(part=>part.type==='minute')!.value);
 // The hourly schedule is approximate. Allow 90 minutes and do not flag off-hours.
 if(minutes>=9*60+30&&minutes<=23*60+59&&(!state.lastSync||state.lastSync.reference!==date||now.getTime()-Date.parse(state.lastSync.captured_at)>90*60000))return alert('stale','warning','Coleta automática sem confirmação recente','Não há confirmação de uma coleta automática atual dentro da margem de 90 minutos. O agendamento das 08h às 23h pode atrasar; consulte a integração. Isso não invalida vendas já importadas manualmente.');
 return [];
}
