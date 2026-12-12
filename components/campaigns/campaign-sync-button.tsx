"use client";
import {useCallback,useEffect,useState} from 'react';
import {RefreshCw} from 'lucide-react';
import {api,isCloud,refreshCloud} from '@/lib/cloud/client';
import Link from 'next/link';
import {campaignSyncFeedback} from '@/lib/campaigns/sync-feedback';

type Job={id:string;campaign_id:string;status:string;code?:string};
type Sync={enabled:boolean;paused?:boolean;jobs:Job[]};

export function CampaignSyncButton({campaignId,campaignName,hasLink,reportUrl,metric,hasMapping=false,onEdit,disabled=false}:{campaignId:string;campaignName:string;hasLink:boolean;reportUrl:string;metric:'money'|'quantity';hasMapping?:boolean;onEdit?:()=>void;disabled?:boolean}){
 const [state,setState]=useState<Sync|null>(null),[error,setError]=useState(''),[sending,setSending]=useState(false);
 const refresh=useCallback(async()=>{if(!isCloud())return;try{const next=await api<Sync>('campaign-sync');setState(next);return next;}catch{setError('Não foi possível consultar a coleta.');}},[]);
 // One request per card on mount; polling is limited to cards with a pending job.
 useEffect(()=>{void refresh();const focus=()=>void refresh();window.addEventListener('focus',focus);return()=>window.removeEventListener('focus',focus);},[refresh]);
 const job=state?.jobs.find(item=>item.campaign_id===campaignId),running=job&&['pending','running'].includes(job.status);
 useEffect(()=>{if(!running)return;let active=true;const timer=setInterval(()=>{if(document.visibilityState!=='visible')return;void refresh().then(next=>{const current=next?.jobs.find(item=>item.campaign_id===campaignId);if(active&&current?.status==='success')void refreshCloud();});},10000);return()=>{active=false;clearInterval(timer);};},[running,refresh,campaignId]);
 async function request(){if(sending||running)return;setSending(true);setError('');try{await api('campaign-sync',{method:'POST',body:JSON.stringify({campaignId})});await refresh();}catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível solicitar a coleta.');}finally{setSending(false);}}
 const reason=!isCloud()?'Disponível no site publicado.':!hasLink?'Edite a campanha e salve o link do Power BI.':metric==='quantity'&&!hasMapping?'Importe a primeira planilha e salve as colunas padrão desta campanha.':!state?.enabled?'A coleta de campanhas aguarda a configuração do robô.':state.paused?'O robô está pausado.':'';
 const failed=!running&&!sending&&(Boolean(error)||job?.status==='failed'),feedback=campaignSyncFeedback(error?'unexpected_error':job?.code);
 const text=reason||(running?'Coleta solicitada. Aguarde a confirmação.':'');
 return <div className="campaign-sync"><button type="button" className="button button-neutral" onClick={()=>void request()} disabled={disabled||sending||Boolean(running)||Boolean(reason)} aria-label={`Atualizar ranking de ${campaignName}`} aria-describedby={`campaign-sync-${campaignId}`}><RefreshCw size={16} aria-hidden="true"/>{sending?'Solicitando…':running?'Atualizando…':'Atualizar'}</button>{text&&<small id={`campaign-sync-${campaignId}`} role="status">{text}</small>}{failed&&<div className="campaign-sync-error" role="alert" aria-atomic="true" id={!text?`campaign-sync-${campaignId}`:undefined}><strong>{error||feedback.title}</strong><ul>{feedback.steps.map(step=><li key={step}>{step}</li>)}</ul><div className="campaign-repair-actions">{onEdit&&feedback.actions.includes('edit')&&<button type="button" className="button button-neutral" disabled={disabled} onClick={onEdit}>Revisar campanha</button>}{onEdit&&feedback.actions.includes('import')&&<button type="button" className="button button-neutral" disabled={disabled} onClick={onEdit}>Importar planilha</button>}{feedback.actions.includes('report')&&/^https:\/\/app\.powerbi\.com\//.test(reportUrl)&&<a className="button button-neutral" href={reportUrl} target="_blank" rel="noopener noreferrer">Abrir Power BI</a>}{feedback.actions.includes('settings')&&<Link className="button button-neutral" href="/configuracoes/">Ver integração</Link>}</div></div>}</div>;
}
