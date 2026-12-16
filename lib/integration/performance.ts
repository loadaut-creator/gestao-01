import type {ImportRecord} from '../bi/model';
import type {Employee} from '../team/model';
import {isSalesRole} from '../team/model';
import type {MonthlyGoal} from '../goals/model';
import type {DailyGoal} from '../goals/daily';
import {calendarDays,periodGoalTargets} from '../goals/daily';
import {delivery,individualTarget} from '../goals/performance';
import {classifyRows,latestDailyImports} from '../sales/dashboard';

export function integrationPerformance(imports:ImportRecord[],employees:Employee[],goals:MonthlyGoal[],overrides:DailyGoal[],month:string,requestedDays:number){
 const days=Math.max(1,Math.min(calendarDays(month),Math.trunc(requestedDays)||1));
 const end=`${month}-${String(days).padStart(2,'0')}`;
 const selected=latestDailyImports(imports,month).filter(record=>record.reference<=end);
 const daily=selected.find(record=>record.reference===end)??null;
 const sellers=employees.filter(person=>person.status==='ativo'&&isSalesRole(person.role));
 const rows=sellers.map(employee=>{
  const manual=periodGoalTargets(overrides,employee.id,`${month}-01`).sale;
  const dailyTarget=manual??individualTarget(goals,employees,employee,`${month}-01`,'sale',overrides);
  const totalTarget=dailyTarget===null?null:dailyTarget*days;
  const byDay=selected.map(record=>({date:record.reference,entries:classifyRows([record],employees).filter(entry=>entry.employeeId===employee.id&&!entry.row.saleWasBlank)}));
  const actualDays=byDay.filter(item=>item.entries.length).length;
  const totalActual=actualDays?byDay.reduce((sum,item)=>sum+item.entries.reduce((value,entry)=>value+entry.sale,0),0):null;
  const todayEntries=daily?classifyRows([daily],employees).filter(entry=>entry.employeeId===employee.id&&!entry.row.saleWasBlank):[];
  const todayActual=todayEntries.length?todayEntries.reduce((sum,entry)=>sum+entry.sale,0):null;
  return {employee,dailyTarget,total:delivery(totalActual,totalTarget),day:delivery(todayActual,dailyTarget),actualDays};
 }).sort((a,b)=>(b.total.actual??-Infinity)-(a.total.actual??-Infinity)||a.employee.name.localeCompare(b.employee.name,'pt-BR'));
 return {days,end,availableDays:selected.length,daily,rows};
}

