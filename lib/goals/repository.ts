import { allocateMonthlyGoal, GOAL_SECTORS, validGoal, type AllocationMode, type MonthlyGoal, type GoalSector } from "./model";

import { cloud, isCloud, saveCloud, refreshCloud } from "../cloud/client";
import {goalDays,withGoalDays} from "./daily";

const KEY = "visao308:monthly-goals:v1";
const DAILY_KEY = "visao308:daily-sector-goals:v1";
const EVENT = "visao308:goals-changed";
function notifyGoalsChanged() {
  window.dispatchEvent(new Event(EVENT));
  if(typeof BroadcastChannel!=="undefined") {const channel=new BroadcastChannel(EVENT);channel.postMessage("changed");channel.close();}
}
export function loadGoals(): MonthlyGoal[] {
  if (isCloud()) return cloud.data.goals;
  const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
  if (!Array.isArray(data) || !data.every((item) => item && validGoal(item))) throw new Error("Não foi possível ler as metas salvas.");
  return data;
}
export function loadDailySectorGoals(): MonthlyGoal[] {
  if (isCloud()) return cloud.data.dailySectorGoals;
  const saved = localStorage.getItem(DAILY_KEY);
  if (saved === null) return loadGoals();
  const data: unknown = JSON.parse(saved);
  if (!Array.isArray(data) || !data.every(item => item && validGoal(item))) throw new Error("Não foi possível ler a base das metas diárias.");
  return data;
}

async function saveGoalSet(resource: "goals" | "dailySectorGoals", goals: MonthlyGoal[]) {
  if (isCloud()) {
    await saveCloud(resource, goals);
  } else {
    if (resource === "goals" && localStorage.getItem(DAILY_KEY) === null) {
      localStorage.setItem(DAILY_KEY, JSON.stringify(loadGoals()));
    }
    localStorage.setItem(resource === "goals" ? KEY : DAILY_KEY, JSON.stringify(goals));
  }
  notifyGoalsChanged();
}

export async function saveSectorGoals(month: string, sector: GoalSector, goals: MonthlyGoal[], resource: "goals" | "dailySectorGoals" = "goals") {
  if (goals.some((goal) => !validGoal(goal) || goal.month !== month || goal.sector !== sector) || new Set(goals.map((goal) => goal.metric)).size !== goals.length) throw new Error("Confira os valores das metas.");
  const previous = resource === "goals" ? loadGoals() : loadDailySectorGoals();
  const next = [...previous.filter((goal) => goal.month !== month || goal.sector !== sector), ...goals];
  await saveGoalSet(resource, next);
  return next;
}
export function subscribeToGoals(onChange: () => void) {
  let active=true,pending=false;
  const sync=async()=>{if(!active||pending||document.hidden||!isCloud())return;pending=true;try{await refreshCloud();}catch{/* Preserve the last confirmed goals; saving still uses revision checks. */}finally{pending=false;}};
  const listener = (event: StorageEvent) => { if (event.key === KEY || event.key === DAILY_KEY || event.key === null) onChange(); };
  const channel=typeof BroadcastChannel!=="undefined"?new BroadcastChannel(EVENT):null;
  if(channel)channel.onmessage=()=>void sync();
  window.addEventListener("storage", listener);
  window.addEventListener(EVENT, onChange);
  window.addEventListener("focus",sync);document.addEventListener("visibilitychange",sync);
  void sync();
  return () => { active=false;channel?.close();window.removeEventListener("storage", listener);window.removeEventListener(EVENT, onChange);window.removeEventListener("focus",sync);document.removeEventListener("visibilitychange",sync); };
}

export async function saveMonthlyAllocation(month: string, total: number, mode: AllocationMode, values: number[]) {
  const amounts = allocateMonthlyGoal(total, mode, values);
  const days=goalDays(loadGoals(),month);
  const goals: MonthlyGoal[] = GOAL_SECTORS.map((sector, index) => ({ month, sector, metric: "sale", target: amounts[index],days }));
  if (!goals.every(validGoal)) throw new Error("Informe um mês válido.");
  const next = [...loadGoals().filter((goal) => goal.month !== month || goal.metric !== "sale"), ...goals];
  await saveGoalSet("goals", next);
  return next;
}

export async function saveGoalDays(month:string,days:number) {
 const current=loadDailySectorGoals();
 if(!current.some(goal=>goal.month===month))throw Error("Cadastre a base das metas diárias antes de salvar os dias.");
 const next=withGoalDays(current,month,days);
 await saveGoalSet("dailySectorGoals",next);
}
