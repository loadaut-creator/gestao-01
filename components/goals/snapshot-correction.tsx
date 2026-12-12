"use client";
import {useState,type FormEvent} from 'react';
import {api,cloud,isCloud} from '@/lib/cloud/client';
import {GOAL_METRICS} from '@/lib/goals/model';
import type {GoalSnapshot} from '@/lib/goals/snapshot';
import {notifySnapshotChanged} from '@/lib/goals/use-snapshots';
export function SnapshotCorrection({snapshot,today}:{snapshot:GoalSnapshot|undefined;today:string}) {
 const [employeeId,setEmployee]=useState(''),[metric,setMetric]=useState('sale'),[target,setTarget]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 if(!isCloud()||cloud.session.role!=='admin')return null;
 const save=async(event:FormEvent)=>{event.preventDefault();if(!snapshot||busy)return;setBusy(true);setMessage('');setError('');try{
  await api('goal-snapshots',{method:'PUT',body:JSON.stringify({date:today,version:snapshot.version,employeeId,metric,target:Number(target)})});
  setMessage('Correção registrada. As próximas coletas manterão esta meta.');setTarget('');notifySnapshotChanged();
 }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível registrar a correção.');notifySnapshotChanged();}finally{setBusy(false);}};
 return <details className="daily-override snapshot-correction"><summary id="snapshot-correction-title">Corrigir meta registrada de hoje</summary>{!snapshot?<p className="form-help">A correção exige o registro da primeira coleta de hoje e um período que inclua {today.split('-').reverse().join('/')}.</p>:<form onSubmit={save}><p className="form-help">Altera somente a meta individual registrada de hoje. As configurações mensais e os dias anteriores serão preservados. Versão {snapshot.version}.</p><div className="daily-performance-filters">
  <label className="form-field"><span>Colaborador da correção</span><select className="form-control" required value={employeeId} onChange={event=>setEmployee(event.target.value)}><option value="">Selecione</option>{snapshot.rows.map(row=><option key={row.employee.id} value={row.employee.id}>{row.employee.name} · {row.employee.sector}</option>)}</select></label>
  <label className="form-field"><span>Indicador da correção</span><select className="form-control" value={metric} onChange={event=>setMetric(event.target.value)}>{GOAL_METRICS.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
  <label className="form-field"><span>Nova meta individual de hoje</span><input className="form-control" type="number" step="0.01" min="0.01" max={metric==='clientPremium'?100:1000000000} required value={target} onChange={event=>setTarget(event.target.value)}/></label>
 </div><p className="form-help">O novo valor é a meta individual final; não será dividido novamente.</p><button className="button button-primary" type="submit" disabled={busy}>{busy?'Registrando…':'Registrar correção de hoje'}</button></form>}{error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="goal-success" role="status">{message}</p>}</details>;
}
