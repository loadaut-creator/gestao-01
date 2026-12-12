import {createGoalSnapshot,type GoalSnapshot} from '../goals/snapshot';
import {businessDate} from '../sales/dashboard';
import {historyDates} from '../goals/history';
import type {CloudEnv} from './auth';
import type {ImportRecord} from '../bi/model';
import type {Employee} from '../team/model';
import type {MonthlyGoal} from '../goals/model';
import {dailyGoalKey,type DailyGoal} from '../goals/daily';
import {z} from 'zod';
import {scopeEmployeeImports} from './employee-scope';

// Legacy stores use their existing targets until a separate daily baseline is saved or seeded.
const dailySource = `CASE WHEN EXISTS (
  SELECT 1 FROM revisions WHERE store_id=d.store_id AND resource='dailySectorGoals'
) THEN 'dailySectorGoals' ELSE 'goals' END`;

export async function readDailySectorGoals(env: CloudEnv): Promise<MonthlyGoal[]> {
 const result = await env.DB.prepare(`SELECT data FROM documents d WHERE d.store_id=? AND d.resource=(${dailySource}) ORDER BY d.id`)
  .bind(env.STORE_ID || 'visao-308').all<{data:string}>();
 return result.results.map(row => JSON.parse(row.data));
}

export async function scopeRecordedImports(env:CloudEnv,imports:ImportRecord[],employeeId:string,employees:Employee[]) {
 const dates=imports.filter(record=>record.periodKind==='day').map(record=>record.reference).sort();
 if(!dates.length)return scopeEmployeeImports(imports,employeeId,employees);
 const stored=(await env.DB.prepare("SELECT date,json_extract(data,'$.rows') AS people FROM goal_snapshots WHERE store_id=? AND date>=? AND date<=?").bind(env.STORE_ID||'visao-308',dates[0],dates.at(-1)!).all<{date:string;people:string}>()).results;
 const registered=Object.fromEntries(stored.map(row=>[row.date,(JSON.parse(row.people) as GoalSnapshot['rows']).map(item=>item.employee)]));
 return scopeEmployeeImports(imports,employeeId,employees,registered);
}

// Called only on the server. This statement belongs to the same atomic batch as the import.
export async function goalSnapshotStatements(env:CloudEnv,record:Pick<ImportRecord,'id'|'periodKind'|'reference'>):Promise<D1PreparedStatement[]> {
 if(record.periodKind!=='day'||record.reference!==businessDate())return [];
 const store=env.STORE_ID||'visao-308';
 if(await env.DB.prepare('SELECT date FROM goal_snapshots WHERE store_id=? AND date=?').bind(store,record.reference).first())return [];
 const documents=(await env.DB.prepare(`SELECT resource,data FROM documents d WHERE d.store_id=? AND (d.resource IN ('employees','dailyGoals') OR d.resource=(${dailySource})) ORDER BY resource,id`).bind(store).all<{resource:string;data:string}>()).results;
 const resource=(name:string)=>documents.filter(row=>row.resource===name).map(row=>JSON.parse(row.data));
 const baseline=documents.filter(row=>row.resource==='goals'||row.resource==='dailySectorGoals').map(row=>JSON.parse(row.data)) as MonthlyGoal[];
 const snapshot=createGoalSnapshot(record.reference,baseline,resource('employees') as Employee[],resource('dailyGoals') as DailyGoal[],record.id,new Date().toISOString());
 // Concurrent first imports keep the first committed snapshot, never overwrite it.
 return [env.DB.prepare('INSERT INTO goal_snapshots(store_id,date,version,data) VALUES(?,?,1,?) ON CONFLICT(store_id,date) DO NOTHING').bind(store,record.reference,JSON.stringify(snapshot))];
}
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function handleGoalSnapshots(request:Request,env:CloudEnv,role:string,actor:string,employeeId:string|undefined,readBody:(request:Request)=>Promise<unknown>) {
 const store=env.STORE_ID||'visao-308',q=(sql:string,...values:(string|number)[])=>env.DB.prepare(sql).bind(...values);
 if(request.method==='GET') {
  const url=new URL(request.url),start=url.searchParams.get('start')||'',end=url.searchParams.get('end')||'';
  try{historyDates(start,end);}catch{return json({error:'Selecione um período válido de até 62 dias.'},400);}
  const rows=(await q('SELECT data FROM goal_snapshots WHERE store_id=? AND date>=? AND date<=? ORDER BY date',store,start,end).all<{data:string}>()).results.map(row=>JSON.parse(row.data) as GoalSnapshot);
  return json(employeeId?rows.map(snapshot=>({...snapshot,goals:[],activeCounts:{},overrides:snapshot.overrides.filter(goal=>goal.employeeId===employeeId),rows:snapshot.rows.filter(row=>row.employee.id===employeeId)})):rows);
 }
 if(request.method!=='PUT')return json({error:'Método não permitido.'},405);
 if(role!=='admin')return json({error:'Apenas o administrador corrige metas registradas.'},403);
 const body=z.object({date:z.string(),version:z.number().int().positive(),employeeId:z.string().min(1).max(500),metric:z.enum(['sale','ticket','mp','genSim','clients','clientPremium']),target:z.number().finite().positive().max(1000000000),reason:z.string().trim().max(500).optional()}).parse(await readBody(request));
 if(body.date!==businessDate())return json({error:'Somente as metas registradas de hoje podem ser corrigidas.'},400);
 const periodKey=dailyGoalKey({employeeId:body.employeeId,metric:body.metric,month:body.date.slice(0,7)});
 if(await q("SELECT id FROM documents WHERE store_id=? AND resource='dailyGoals' AND id=?",store,periodKey).first()){
  return json({error:'Este indicador tem uma meta manual para o mês. Edite o valor no painel do vendedor, em Planejamento.'},400);
 }
 if((body.metric==='clientPremium'&&body.target>100)||(body.metric!=='clients'&&Math.abs(body.target*100-Math.round(body.target*100))>0.00001))return json({error:'Revise o valor da meta. Use até duas casas decimais e percentual de até 100%.'},400);
 const stored=await q('SELECT version,data FROM goal_snapshots WHERE store_id=? AND date=?',store,body.date).first<{version:number;data:string}>();
 if(!stored)return json({error:'A primeira coleta do dia ainda não registrou as metas.'},404);
 if(stored.version!==body.version)return json({error:'Outra pessoa alterou este registro. Atualize e revise antes de corrigir.'},409);
 const snapshot=JSON.parse(stored.data) as GoalSnapshot,row=snapshot.rows.find(item=>item.employee.id===body.employeeId);
 if(!row)return json({error:'Colaborador não pertence ao registro deste dia.'},404);
 const before=row.targets[body.metric];
 if(before===body.target)return json({error:'A meta informada é igual à registrada.'},400);
 row.targets[body.metric]=body.target;snapshot.version++;snapshot.updatedAt=new Date().toISOString();
 await env.DB.batch([
  q('UPDATE goal_snapshots SET version=?,data=? WHERE store_id=? AND date=?',snapshot.version,JSON.stringify(snapshot),store,body.date),
  q('INSERT INTO goal_snapshot_changes VALUES(?,?,?,?,?,?,?,?)',crypto.randomUUID(),store,body.date,snapshot.version,actor,body.reason??'',JSON.stringify({employeeId:body.employeeId,metric:body.metric,before,after:body.target}),snapshot.updatedAt),
  q('INSERT INTO audit_log VALUES(?,?,?,?,?,?)',crypto.randomUUID(),store,actor,'correct-goal',`goal-snapshots/${body.date}`,snapshot.updatedAt),
 ]);
 return json({snapshot});
}
