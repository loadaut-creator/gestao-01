"use client";
import {useCallback,useEffect,useState} from 'react';
import {KeyRound,Save} from 'lucide-react';
import {api} from '@/lib/cloud/client';

type TokenState={available:boolean;configured:boolean;source:'panel'|'server'|'none';version:number;updatedAt:string|null;expiresAt:string|null};
const date=(value:string)=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}).format(new Date(value));

export function GitHubDispatchToken(){
 const [state,setState]=useState<TokenState|null>(null),[token,setToken]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const read=useCallback(async()=>{try{setState(await api<TokenState>('integrations/powerbi/github-token'));setError('');}catch{setError('Não foi possível consultar o token do GitHub.');}},[]);
 useEffect(()=>{void read();},[read]);
 async function save(event:React.FormEvent){
  event.preventDefault();if(!state||busy)return;
  setBusy(true);setError('');setMessage('');
  try{
   const next=await api<TokenState>('integrations/powerbi/github-token',{method:'PUT',body:JSON.stringify({token:token.trim(),version:state.version})});
   setState(next);setToken('');setMessage('Token salvo. As próximas solicitações de coleta pelo painel usarão este acesso.');
  }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível atualizar o token.');}
  finally{setBusy(false);}
 }
 const days=state?.expiresAt?Math.ceil((Date.parse(state.expiresAt)-Date.now())/86400000):null;
 return <section className="bridge-credentials" aria-labelledby="github-token-title">
  <h3 id="github-token-title"><KeyRound size={18} aria-hidden="true"/>Token do GitHub</h3>
  <p>Renove aqui o token pessoal usado para solicitar coletas ao robô pelo painel. Ele precisa de acesso ao repositório do robô e permissão de leitura e escrita em Actions.</p>
  <p className="form-help" role="status">{!state?'Consultando token…':!state.available?'A proteção do token aguarda configuração no servidor.':!state.configured?'Nenhum token configurado.':state.source==='panel'?`Token atualizado em ${date(state.updatedAt!)}.`:'Token configurado no servidor. Você pode substituí-lo aqui.'}</p>
  {state?.expiresAt&&<p className={days!==null&&days<=7?'bridge-alert':'form-help'} role={days!==null&&days<=7?'alert':'status'}>Validade informada pelo GitHub: {date(state.expiresAt)}{days!==null&&days<=7?' · Renove para evitar falhas de disparo.':''}</p>}
  <form onSubmit={event=>void save(event)} autoComplete="off"><fieldset disabled={busy||!state?.available} className="bridge-credentials-fields">
   <label className="form-field"><span>Novo token pessoal do GitHub</span><input className="form-control" type="password" required maxLength={265} value={token} onChange={event=>setToken(event.target.value)} autoComplete="new-password" spellCheck={false} placeholder="Cole o novo token"/></label>
   <p className="form-help">O token é validado com o GitHub, armazenado criptografado e não volta a ser exibido. O acesso anterior continua ativo se a validação falhar.</p>
   <div className="cloud-actions"><button type="submit" className="button button-primary" disabled={!token.trim()}><Save size={16}/>{busy?'Validando…':'Atualizar token do GitHub'}</button></div>
  </fieldset></form>
  {error&&<p className="bridge-alert" role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 </section>;
}
