import {findEmployeeForSeller,type ImportRecord,type NormalizedRow} from '../bi/model';
import {isSalesRole,type Employee} from '../team/model';
import {latestImportForDay} from '../sales/dashboard';
import {goalDays,periodGoalTargets,sectorDailyBase,type DailyGoal} from './daily';
import {GOAL_SECTORS,type GoalMetric,type MonthlyGoal} from './model';
import type {GoalSnapshot} from './snapshot';

export const PERFORMANCE_METRICS:readonly GoalMetric[]=['sale','ticket','genSim','mp','clients','clientPremium'];
export type DeliveryBand='green'|'yellow'|'orange'|'red'|'unknown';
export function deliveryBand(percent:number|null):DeliveryBand {
 if(percent===null||!Number.isFinite(percent))return 'unknown';
 return percent>=90?'green':percent>=50?'yellow':percent>=25?'orange':'red';
}
export function delivery(actual:number|null,target:number|null) {
 const percent=actual===null||target===null||target<=0?null:actual/target*100;
 return {actual,target,percent,band:deliveryBand(percent)};
}
export function individualTarget(goals:MonthlyGoal[],employees:Employee[],employee:Employee,date:string,metric:GoalMetric,overrides:DailyGoal[]=[]) {
 if(metric==='sale') {
  const manual=overrides.find(goal=>"date" in goal&&goal.employeeId===employee.id&&goal.date===date);
  return manual?.target??sectorDailyBase(goals,employees,date.slice(0,7),employee.sector).target;
 }
 const goal=goals.find(goal=>goal.month===date.slice(0,7)&&goal.sector===employee.sector&&goal.metric===metric);
 if(!goal||goal.target<=0)return null;
 if(metric==='ticket'||metric==='clientPremium')return goal.target;
 const people=employees.filter(person=>person.status==='ativo'&&person.sector===employee.sector).length;
 if(!people)return null;
 const target=goal.target/(goal.days??goalDays(goals,date.slice(0,7)))/people;
 return metric==='clients'?target:Math.round((target+Number.EPSILON)*100)/100;
}
export type PerformanceRow={employee:Employee;matched:boolean;ambiguous:boolean;cells:Record<GoalMetric,ReturnType<typeof delivery>>};
export function employeeDailyMetricBases(goals:MonthlyGoal[],employees:Employee[],employee:Employee) {
 return [...new Set(goals.map(goal=>goal.month))].map(month=>({...sectorDailyBase(goals,employees,month,employee.sector),targets:Object.fromEntries(PERFORMANCE_METRICS.map(metric=>[metric,individualTarget(goals,employees,employee,`${month}-01`,metric)]))}));
}
export function dailyPerformance(imports:ImportRecord[],goals:MonthlyGoal[],employees:Employee[],date:string,overrides:DailyGoal[]=[],snapshot?:GoalSnapshot):{record:ImportRecord|null;rows:PerformanceRow[]} {
 if(snapshot?.date!==date)snapshot=undefined;
 if(snapshot)employees=snapshot.rows.map(row=>row.employee);
 const record=latestImportForDay(imports,date),matches=new Map<string,NormalizedRow[]>();
 for(const row of record?.records??[]) {
  if(row.sellerUnidentified)continue;
  const person=findEmployeeForSeller(row.seller,employees);
  if(person){const rows=matches.get(person.id)??[];rows.push(row);matches.set(person.id,rows);}
 }
 const rows=employees.filter(person=>person.status==='ativo'&&isSalesRole(person.role)&&GOAL_SECTORS.some(sector=>sector===person.sector)).map(employee=>{
  const found=matches.get(employee.id)??[],source=found.length===1?found[0]:null;
  const periodTargets=periodGoalTargets(overrides,employee.id,date);
  const cells=Object.fromEntries(PERFORMANCE_METRICS.map(metric=>{
   const actual=source&&(metric!=='sale'||!source.saleWasBlank)?source[metric]:null;
   return [metric,delivery(actual,periodTargets[metric]??(snapshot?snapshot.rows.find(row=>row.employee.id===employee.id)!.targets[metric]:individualTarget(goals,employees,employee,date,metric,overrides)))];
  })) as PerformanceRow['cells'];
  return {employee,matched:found.length===1,ambiguous:found.length>1,cells};
 });
 rows.sort((a,b)=>(b.cells.sale.actual??-Infinity)-(a.cells.sale.actual??-Infinity)||a.employee.name.localeCompare(b.employee.name,'pt-BR'));
 return {record,rows};
}
