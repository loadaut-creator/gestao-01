import type {ImportRecord} from '../bi/model';
import type {Employee} from '../team/model';
import {periodGoalTargets,type DailyGoal} from './daily';
import type {GoalMetric,MonthlyGoal} from './model';
import {dailyPerformance,delivery} from './performance';
import type {GoalSnapshot} from './snapshot';

export function historyDates(start:string,end:string):string[] {
 const valid=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
 if(!valid(start)||!valid(end)||end<start)throw Error('Informe um período válido, com o início antes do fim.');
 const length=(Date.parse(end)-Date.parse(start))/86400000+1;
 if(length>62)throw Error('Selecione até 62 dias por consulta.');
 return Array.from({length},(_,index)=>new Date(Date.parse(start)+index*86400000).toISOString().slice(0,10));
}
export function performanceHistory(imports:ImportRecord[],goals:MonthlyGoal[],employees:Employee[],start:string,end:string,metric:GoalMetric,overrides:DailyGoal[]=[],snapshots:GoalSnapshot[]=[]) {
 const dates=historyDates(start,end);
 const days=dates.map(date=>{const snapshot=snapshots.find(item=>item.date===date);return {date,snapshot,...dailyPerformance(imports,goals,employees,date,overrides,snapshot)};});
 const people=new Map<string,Employee>();for(const day of days)for(const row of day.rows)people.set(row.employee.id,row.employee);
 const rows=[...people.values()].map(employee=>{
  const cells=days.map(day=>{
   const row=day.rows.find(row=>row.employee.id===employee.id),cell=row?.cells[metric]??delivery(null,null);
   const hasPeriodGoal=!!row&&periodGoalTargets(overrides,employee.id,day.date)[metric]!==undefined;
   return {date:day.date,importedAt:day.record?.importedAt??null,historical:!!day.snapshot,hasPeriodGoal,sector:row?.employee.sector??null,name:row?.employee.name??null,...(day.snapshot||hasPeriodGoal?cell:delivery(cell.actual,null))};
  });
  const measured=cells.filter(cell=>cell.percent!==null);
  const achieved=measured.filter(cell=>cell.percent!>=100).length;
  return {employee,cells,achieved,below:measured.length-achieved,missing:cells.length-measured.length,measured:measured.length};
 });
 rows.sort((a,b)=>b.achieved-a.achieved||a.employee.name.localeCompare(b.employee.name,'pt-BR'));
 return {dates,rows,importedDays:days.filter(day=>day.record).length,snapshotDays:days.filter(day=>day.snapshot).length};
}
