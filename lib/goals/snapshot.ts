import type {Employee} from '../team/model';
import {isSalesRole} from '../team/model';
import type {MonthlyGoal,GoalMetric} from './model';
import {GOAL_SECTORS} from './model';
import {goalDays,type DailyGoal} from './daily';
import {individualTarget,PERFORMANCE_METRICS} from './performance';

export type GoalSnapshot={date:string;version:number;createdAt:string;updatedAt:string;sourceImportId:string;days:number;activeCounts:Record<string,number>;goals:MonthlyGoal[];overrides:DailyGoal[];rows:{employee:Employee;targets:Record<GoalMetric,number|null>}[]};
export function createGoalSnapshot(date:string,goals:MonthlyGoal[],employees:Employee[],overrides:DailyGoal[],sourceImportId:string,now:string):GoalSnapshot {
 const monthly=goals.filter(goal=>goal.month===date.slice(0,7)).map(goal=>({...goal}));
 const manual=overrides.filter(goal=>"date" in goal&&goal.date===date).map(goal=>({...goal}));
 return {date,version:1,createdAt:now,updatedAt:now,sourceImportId,days:goalDays(monthly,date.slice(0,7)),activeCounts:Object.fromEntries(GOAL_SECTORS.map(sector=>[sector,employees.filter(employee=>employee.status==='ativo'&&employee.sector===sector).length])),goals:monthly,overrides:manual,
  rows:employees.filter(employee=>employee.status==='ativo'&&isSalesRole(employee.role)&&GOAL_SECTORS.some(sector=>sector===employee.sector)).map(employee=>({employee:{...employee},targets:Object.fromEntries(PERFORMANCE_METRICS.map(metric=>[metric,individualTarget(monthly,employees,employee,date,metric,manual)])) as Record<GoalMetric,number|null>}))};
}
