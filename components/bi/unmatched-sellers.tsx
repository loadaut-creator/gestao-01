"use client";
import {useState} from 'react';
import {TeamDatePicker} from '../team/team-date-picker';
import {cloud,isCloud} from '@/lib/cloud/client';
import {normalizeIdentifier} from '@/lib/bi/model';
import {assignableSeller} from '@/lib/sales/others';
import {saveOtherSellers,useOtherSellers} from '@/lib/sales/others-repository';
import {loadEmployees,saveEmployees} from '@/lib/team/repository';
import {ROLES,EMPTY_EMPLOYEE,cleanEmployeeInput,validateEmployee,type Employee,type EmployeeInput} from '@/lib/team/model';

export function UnmatchedSellers({names,employees}:{names:string[];employees:Employee[]}){
 const others=useOtherSellers(),[editing,setEditing]=useState<{name:string;mode:'new'|'link'}|null>(null),[draft,setDraft]=useState<EmployeeInput>(EMPTY_EMPLOYEE),[employeeId,setEmployeeId]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const canManage=!isCloud()||cloud.session.role==='admin';
 const entries=[...new Map([...others.map(item=>item.name),...names].filter(assignableSeller).map(name=>[normalizeIdentifier(name),name])).values()];
 async function run(action:()=>Promise<void>){setBusy(true);setError('');setMessage('');try{await action();}catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível salvar.');}finally{setBusy(false);}}
 const begin=(name:string,mode:'new'|'link')=>{setEditing({name,mode});setDraft({...EMPTY_EMPLOYEE,name,biIdentifier:name});setEmployeeId('');setError('');setMessage('');};
 async function save(){
  if(!editing)return;
  const current=loadEmployees();
  if(editing.mode==='link'){
   const person=current.find(item=>item.id===employeeId&&item.status==='ativo');if(!person)throw Error('Selecione um colaborador ativo.');
   const next={...person,biAliases:[...new Set([...(person.biAliases||[]),editing.name])],updatedAt:new Date().toISOString()};
   await saveEmployees(current.map(item=>item.id===person.id?next:item));
   setMessage('Nome vinculado. Os identificadores anteriores foram preservados.');
  }else{
   const errors=validateEmployee(draft,current);if(Object.keys(errors).length)throw Error(Object.values(errors).join(' '));
   const now=new Date().toISOString();await saveEmployees([...current,{...cleanEmployeeInput(draft),id:crypto.randomUUID(),createdAt:now,updatedAt:now}]);
   setMessage('Colaborador cadastrado na Equipe e vinculado ao nome do arquivo.');
  }
  setEditing(null);
 }
 return <section className="bi-unmatched" aria-label="Organizar nomes e Outros"><h3>Nomes e grupo Outros</h3><p>Cadastre ou vincule uma pessoa à Equipe. Para canais e nomes que devem compor a venda da loja, marque Outros.</p><p className="form-help">As escolhas de Outros ficam salvas e valem para os arquivos existentes e as próximas coletas. Um colaborador ativo reconhecido tem prioridade e nunca é somado duas vezes. Outros não altera as metas nem a quantidade de colaboradores do setor.</p>
  {!canManage&&<p className="form-help">O administrador pode organizar os nomes e definir Outros.</p>}
  {error&&<p role="alert" className="form-error">{error}</p>}{message&&<p role="status" className="goal-success">{message}</p>}
  <ul className="bi-unmatched-list">{entries.map(name=>{const id=normalizeIdentifier(name),checked=others.some(item=>item.id===id);return <li key={id}><strong>{name}</strong><div><label><input type="checkbox" disabled={busy||!canManage} checked={checked} onChange={event=>{const value=event.target.checked;void run(async()=>{await saveOtherSellers(value?[...others.filter(item=>item.id!==id),{id,name}]:others.filter(item=>item.id!==id));setMessage(value?'Nome incluído em Outros.':'Nome retirado de Outros.');});}}/>Somar em Outros</label>{names.includes(name)&&canManage&&<><button type="button" className="button button-neutral" disabled={busy} onClick={()=>begin(name,'link')}>Vincular</button><button type="button" className="button button-neutral" disabled={busy} onClick={()=>begin(name,'new')}>Cadastrar</button></>}</div></li>;})}</ul>
  {!entries.length&&<p className="form-help">Não há nomes pendentes ou selecionados em Outros.</p>}
  {editing&&<div className="bi-unmatched-editor"><h4>{editing.mode==='new'?'Cadastrar colaborador':'Vincular nome à Equipe'}</h4><p>{editing.name}</p>{editing.mode==='link'?<label className="form-field"><span>Colaborador ativo</span><select className="form-control" value={employeeId} onChange={e=>setEmployeeId(e.target.value)}><option value="">Selecione</option>{employees.filter(p=>p.status==='ativo').map(p=><option key={p.id} value={p.id}>{p.name} · {p.registration}</option>)}</select></label>:<div className="bi-mapping-grid">
   <label className="form-field"><span>Nome completo</span><input className="form-control" value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
   <label className="form-field"><span>Matrícula ou código</span><input className="form-control" value={draft.registration} onChange={e=>setDraft({...draft,registration:e.target.value})}/></label>
   <label className="form-field"><span>Cargo</span><select className="form-control" value={draft.jobTitle} onChange={e=>setDraft({...draft,jobTitle:e.target.value})}>{ROLES.map(role=><option key={role}>{role}</option>)}</select></label>
   <label className="form-field"><span>Data de admissão</span><TeamDatePicker label="Data de admissão" value={draft.hiredAt} onChange={hiredAt=>setDraft({...draft,hiredAt})}/></label>
  </div>}<p className="form-help">O vínculo usa exatamente o nome do arquivo. No cadastro, informe a matrícula real; os dados poderão ser revisados na Equipe.</p><div className="cloud-actions"><button type="button" className="button button-primary" disabled={busy} onClick={()=>void run(save)}>{busy?'Salvando…':'Salvar vínculo'}</button><button type="button" className="button button-neutral" disabled={busy} onClick={()=>setEditing(null)}>Cancelar</button></div></div>}
 </section>;
}
