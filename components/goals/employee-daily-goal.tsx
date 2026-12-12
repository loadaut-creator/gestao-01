"use client";
import {useEffect,useState} from "react";
import {TeamDatePicker} from "../team/team-date-picker";
import {Target} from "lucide-react";
import {cloud,isCloud,refreshCloud} from "@/lib/cloud/client";
import {localDate} from "@/lib/campaigns/model";
import {periodGoalTargets,type DailyGoal} from "@/lib/goals/daily";
import {employeeGoalProgress,employeeMetricTargets} from '@/lib/goals/employee-progress';
import {EmployeeGoalIndicators} from "./employee-goal-indicators";
import {loadDailyGoals,subscribeToDailyGoals} from "@/lib/goals/daily-repository";
import type {ImportRecord} from "@/lib/bi/model";
import {useGoalSnapshots} from '@/lib/goals/use-snapshots';
import {useBusinessDay} from '@/lib/sales/use-business-day';
export function EmployeeDailyGoal({imports}:{imports:ImportRecord[]|null}) {
 const [date,setDate]=useState(localDate),[goals,setGoals]=useState<DailyGoal[]>([]),[error,setError]=useState("");
 const today=useBusinessDay(),{snapshots,error:snapshotError,loading}=useGoalSnapshots(date,date),registered=snapshots.find(item=>item.date===date);
 const frozen=registered?.rows.find(row=>row.employee.id===cloud.session.employeeId);
 useEffect(()=>{let active=true,checking=false;const read=()=>{if(active)try{setGoals(loadDailyGoals());setError("");}catch{setError("Não foi possível carregar sua meta diária.");}};const sync=async()=>{if(!active||checking||document.hidden)return;checking=true;try{if(isCloud())await refreshCloud();read();}catch{if(active)setError("Não foi possível atualizar a meta diária.");}finally{checking=false;}};queueMicrotask(read);const stop=subscribeToDailyGoals(read),timer=setInterval(()=>void sync(),60000);window.addEventListener("focus",sync);document.addEventListener("visibilitychange",sync);return()=>{active=false;stop();clearInterval(timer);window.removeEventListener("focus",sync);document.removeEventListener("visibilitychange",sync);};},[]);
 const manual=goals.find(item=>"date" in item&&item.employeeId===cloud.session.employeeId&&item.date===date);
 const base=cloud.data.dailyGoalBases.find(item=>item.month===date.slice(0,7));
 const goal=registered?(frozen?.targets.sale?{target:frozen.targets.sale}:undefined):date===today?manual??(base?.target!==null&&base?.target!==undefined?{target:base.target}:undefined):undefined;
 const periodTargets=periodGoalTargets(goals,cloud.session.employeeId??"",date);
 const targets={...employeeMetricTargets(frozen?.targets,{...base?.targets,...(goal?{sale:goal.target}:{})},date===today),...periodTargets};
 const indicators=employeeGoalProgress(imports??[],date,targets);
 return <section id="minha-meta" className="panel employee-daily-goal" aria-label="Minha meta diária"><div className="daily-goal-heading"><div><span className="goal-sector-icon"><Target size={20}/></span><h2>Meta diária</h2></div><label className="form-field"><span>Dia da meta</span><TeamDatePicker label="Dia da meta" heading="Minha meta diária" value={date} onChange={setDate}/></label></div>{snapshotError&&<p role="alert">{snapshotError}</p>}{error?<p role="alert">{error}</p>:loading?<p role="status">Carregando suas metas…</p>:<><EmployeeGoalIndicators indicators={indicators} registeredTargets={frozen?.targets} periodTargets={periodTargets} loadingSales={imports===null}/>{!indicators.length&&<p className="form-help">{registered?'Sem metas registradas para você neste dia.':date!==today?'Metas históricas não registradas para este dia.':'As metas do seu setor ainda não foram definidas.'}</p>}{!!indicators.length&&<p className="form-help">{registered?`Metas registradas do dia · versão ${registered.version} · ${frozen?.employee.sector}.`:`Referência provisória · ${base?.days??'—'} dias · ${base?.activeEmployees??'—'} colaboradores ativos no setor.`} Metas manuais valem para todos os dias do mês selecionado. Cliente premium: a diferença é exibida em pontos percentuais.</p>}</>}</section>;
}
