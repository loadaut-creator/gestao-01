"use client";
import {useEffect,useRef,useState} from 'react';
import {Trash2,X} from 'lucide-react';
import {deleteCampaign} from '@/lib/campaigns/repository';
import type {Campaign} from '@/lib/campaigns/model';
export function DeleteCampaignDialog({campaign,onClose,onDeleted}:{campaign:Campaign;onClose:()=>void;onDeleted:()=>void}) {
 const dialog=useRef<HTMLDialogElement>(null),[name,setName]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);
 async function remove(event:React.FormEvent){event.preventDefault();if(busy||name!==campaign.name)return;setBusy(true);setError('');try{await deleteCampaign(campaign.id);onDeleted();}catch(e){setError(e instanceof Error?e.message:'Não foi possível excluir a campanha.');setBusy(false);}}
 return <dialog ref={dialog} className="campaign-delete-dialog" aria-labelledby="campaign-delete-title" onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
  <div className="campaign-dialog-heading"><h2 id="campaign-delete-title">Excluir campanha</h2><button type="button" className="icon-button" aria-label="Cancelar exclusão" disabled={busy} onClick={onClose}><X size={20}/></button></div>
  <form onSubmit={remove}><p>Você vai excluir <strong>{campaign.name}</strong>, seu ranking e sua exibição em Campanhas e Rankings. Essa ação não pode ser desfeita.</p><p>As vendas diárias da loja serão preservadas.</p>
   <label className="form-field"><span>Digite o nome da campanha para confirmar</span><input className="form-control" autoFocus value={name} onChange={event=>setName(event.target.value)} disabled={busy} autoComplete="off"/></label>
   {error&&<p className="form-error" role="alert">{error}</p>}
   <div className="campaign-form-actions"><button type="button" className="button button-neutral" disabled={busy} onClick={onClose}>Cancelar</button><button type="submit" className="button campaign-delete-confirm" disabled={busy||name!==campaign.name}><Trash2 size={16}/>{busy?'Excluindo…':'Excluir campanha'}</button></div>
  </form>
 </dialog>;
}
