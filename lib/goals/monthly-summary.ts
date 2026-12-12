import type {ImportRecord} from '../bi/model';
import type {Employee} from '../team/model';
import {latestDailyImports} from '../sales/dashboard';
import {GOAL_SECTORS,type MonthlyGoal} from './model';
import type {GoalSnapshot} from './snapshot';
import {dailyPerformance} from './performance';
import {historyDates} from './history';

export function monthlySummary(imports:ImportRecord[],goals:MonthlyGoal[],employees:Employee[],month:string,through:string,snapshots:GoalSnapshot[]=[]) {
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!through.startsWith(month+'-'))throw Error('Selecione um mês e uma data final válidos.');
 const dates=historyDates(`${month}-01`,through),latest=latestDailyImports(imports,month).filter(record=>record.reference<=through);
 type Row={employee:Employee;sector:Employee['sector'];sales:number|null;comparableSales:number;comparableTarget:number;comparableDays:number;achieved:number;below:number;missing:number};
 const grouped=new Map<string,Row>();
 let unmatchedSales=0,unmatchedRows=0,blankSalesRows=0;
 const sectorDays=new Map<string,{achieved:number;below:number;comparable:number}>();
 for(const date of dates){
  const snapshot=snapshots.find(item=>item.date===date),{record,rows}=dailyPerformance(latest,goals,employees,date,[],snapshot);
  let assigned=0,assignedRows=0;
  for(const person of rows){
   const key=`${person.employee.id}:${person.employee.sector}`;
   let row=grouped.get(key);
   if(!row){row={employee:person.employee,sector:person.employee.sector,sales:null,comparableSales:0,comparableTarget:0,comparableDays:0,achieved:0,below:0,missing:0};grouped.set(key,row);}
   // Use the identity saved for that date, including inactive/deleted employees.
   row.employee=person.employee;
   const cell=person.cells.sale;
   if(cell.actual!==null){row.sales=(row.sales??0)+cell.actual;assigned+=cell.actual;assignedRows++;}
   if(record&&snapshot&&cell.actual!==null&&cell.target!==null&&cell.target>0){
    row.comparableSales+=cell.actual;row.comparableTarget+=cell.target;row.comparableDays++;
    if(cell.actual>=cell.target)row.achieved++;else row.below++;
   }
  }
  if(record){
   const known=record.records.filter(row=>!row.saleWasBlank);
   unmatchedSales+=known.reduce((sum,row)=>sum+row.sale,0)-assigned;
   unmatchedRows+=Math.max(0,known.length-assignedRows);blankSalesRows+=record.records.length-known.length;
  }
  for(const sector of GOAL_SECTORS){
   const people=rows.filter(row=>row.employee.sector===sector);
   // Sector day is comparable only when EVERY registered member has a measured sale and target.
   if(!snapshot||!record||!people.length||people.some(row=>row.cells.sale.actual===null||row.cells.sale.target===null||row.cells.sale.target!<=0))continue;
   const actual=people.reduce((sum,row)=>sum+row.cells.sale.actual!,0),target=people.reduce((sum,row)=>sum+row.cells.sale.target!,0);
   const item=sectorDays.get(sector)??{achieved:0,below:0,comparable:0};item.comparable++;if(actual>=target)item.achieved++;else item.below++;sectorDays.set(sector,item);
  }
 }
 const rows=[...grouped.values()].map(row=>({...row,missing:dates.length-row.comparableDays,attainment:row.comparableTarget>0?row.comparableSales/row.comparableTarget*100:null}));
 rows.sort((a,b)=>(b.sales??-Infinity)-(a.sales??-Infinity)||a.employee.name.localeCompare(b.employee.name,'pt-BR')||a.sector.localeCompare(b.sector));
 const sectors=GOAL_SECTORS.map(sector=>{
  const people=rows.filter(row=>row.sector===sector),known=people.filter(row=>row.sales!==null);
  const sales=known.length?known.reduce((sum,row)=>sum+row.sales!,0):null;
  const target=goals.find(goal=>goal.month===month&&goal.sector===sector&&goal.metric==='sale')?.target??null;
  const days=sectorDays.get(sector)??{achieved:0,below:0,comparable:0};
  return {sector,sales,target,attainment:sales!==null&&target!==null&&target>0?sales/target*100:null,...days,missing:dates.length-days.comparable};
 });
 return {rows,sectors,days:dates.length,collectedDays:latest.length,registeredDays:dates.filter(date=>snapshots.some(snapshot=>snapshot.date===date)).length,unmatchedSales,unmatchedRows,blankSalesRows};
}
