import type {ImportRecord} from '../bi/model';
import {latestImportForDay} from '../sales/dashboard';
import {GOAL_METRICS,type GoalMetric} from './model';

export function employeeMetricTargets(registered:Partial<Record<GoalMetric,number|null>>|undefined,current:Partial<Record<GoalMetric,number|null>>,isToday:boolean) {
 return {...(isToday?current:{}),...Object.fromEntries(Object.entries(registered??{}).filter(([,target])=>target!=null))} as Partial<Record<GoalMetric,number|null>>;
}

export function employeeGoalProgress(imports:ImportRecord[],date:string,targets:Partial<Record<GoalMetric,number|null>>) {
 const record=latestImportForDay(imports,date),rows=record?.records??[];
 return GOAL_METRICS.filter(({key})=>targets[key]!=null&&targets[key]! > 0).map(metric=>{
  const target=targets[metric.key]!;
  let actual:number|null=null;
  if(rows.length===1)actual=metric.key==='sale'&&rows[0].saleWasBlank?null:rows[0][metric.key];
  else if(rows.length&&['sale','mp','genSim','clients'].includes(metric.key)&&rows.every(row=>row[metric.key]!=null&&(metric.key!=='sale'||!row.saleWasBlank)))actual=rows.reduce((sum,row)=>sum+row[metric.key]!,0);
  else if(rows.length&&metric.key==='ticket'&&rows.every(row=>row.clients!=null&&!row.saleWasBlank)){
   const clients=rows.reduce((sum,row)=>sum+row.clients!,0);actual=clients>0?rows.reduce((sum,row)=>sum+row.sale,0)/clients:null;
  }
  return {...metric,target,actual,remaining:actual===null?null:Math.max(0,target-actual),percent:actual===null?null:actual/target*100};
 });
}
