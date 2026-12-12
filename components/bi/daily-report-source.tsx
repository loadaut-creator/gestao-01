"use client";
import {useEffect,useState} from 'react';
import {Link2,Save} from 'lucide-react';
import {api,cloud,isCloud} from '@/lib/cloud/client';
import {PowerBIReportLink} from './report-link';
type Source={url:string;version:number;updatedAt:string|null};
export function DailyReportSource() {
 const [source,setSource]=useState<Source|null>(null),[url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const allowed=isCloud()&&cloud.session.role==='admin';
 const route='integrations/powerbi/source';
 async function load(){setError('');try{const result=await api<Source>(route);setSource(result);setUrl(result.url);}catch{setError('Não foi possível carregar o link do relatório. Tente novamente.');}}
 useEffect(()=>{if(allowed)void load();},[allowed]);
 if(!allowed)return null;
 async function save(event:React.FormEvent){event.preventDefault();if(!source)return;setBusy(true);setError('');setMessage('');try{const result=await api<Source>(route,{method:'PUT',body:JSON.stringify({url:url.trim(),version:source.version})});setSource(result);setUrl(result.url);setMessage('Link salvo. A próxima coleta usará este relatório.');}catch(e){setError(e instanceof Error?e.message:'Não foi possível salvar o link.');}finally{setBusy(false);}}
 return <form className="bi-robot-source" onSubmit={save} aria-labelledby="daily-source-title">
  <h3 id="daily-source-title"><Link2 size={18} aria-hidden="true"/>Relatório do robô</h3>
  <p id="daily-source-help" className="form-help">Informe o relatório de venda diária. Você pode trocar o link quando precisar.</p>
  <div className="form-field"><label htmlFor="daily-report-url">Link do Power BI da venda diária</label><input id="daily-report-url" className="form-control" type="url" autoComplete="off" maxLength={2048} required value={url} onChange={e=>{setUrl(e.target.value);setMessage('');}} placeholder="https://app.powerbi.com/…" aria-describedby="daily-source-help" disabled={busy||!source}/></div>
  <PowerBIReportLink url={url.trim()}/>
  <div className="bi-robot-source-actions">{source?<button className="button button-primary" type="submit" disabled={busy||!url.trim()}><Save size={16}/>{busy?'Salvando…':'Salvar link'}</button>:<button className="button button-neutral" type="button" onClick={()=>void load()}>Carregar link</button>}</div>
  {error&&<p className="bi-error-text" role="alert">{error}</p>}{message&&<p className="bi-source-success" role="status">{message}</p>}
 </form>;
}
