"use client";

import {useEffect,useRef,useState} from 'react';
import {RefreshCw} from 'lucide-react';
import Link from 'next/link';
import {api,cloud,isCloud} from '@/lib/cloud/client';
import {bridgeFailureLabel,type BridgeRun} from '@/lib/bi/bridge-status';
import {notifyImportsChanged} from '@/lib/bi/repository';

type DispatchState = {enabled:boolean;paused:boolean;active:boolean;run:BridgeRun|null;requested:boolean;expired:boolean;dispatchError:string|null};
const endpoint = 'integrations/powerbi/daily-dispatch';

export function DailySalesRefresh() {
 return isCloud() && cloud.session.role === 'admin' ? <DailySalesRefreshControl/> : null;
}

function DailySalesRefreshControl() {
 const [state,setState] = useState<DispatchState|null>(null);
 const [sending,setSending] = useState(false);
 const [readError,setReadError] = useState(false);
 const [requestError,setRequestError] = useState('');
 const confirmedRun = useRef<string|null>(null);

 useEffect(() => {
  if (sending) return;
  let alive = true;
  let timer: number;
  async function read() {
   try {
    const next = await api<DispatchState>(endpoint);
    if (!alive) return;
    if (next.run?.status === 'success' && confirmedRun.current !== next.run.run_id) {
     confirmedRun.current = next.run.run_id;
     notifyImportsChanged();
    }
    setState(next);
    setReadError(false);
   } catch {
    if (alive) setReadError(true);
   } finally {
    if (alive) timer = window.setTimeout(read, document.hidden ? 30000 : 5000);
   }
  }
  void read();
  return () => {alive = false;window.clearTimeout(timer);};
 },[sending]);

 async function requestUpdate() {
  setSending(true);
  setRequestError('');
  try {
   await api(endpoint,{method:'POST',body:'{}'});
   setState(current => current && {...current,active:true,requested:true,run:null,dispatchError:null,expired:false});
  } catch (error) {
   setRequestError(error instanceof Error ? error.message : 'Não foi possível solicitar a atualização.');
  } finally {
   setSending(false);
  }
 }

 let status = 'Solicita ao robô a coleta das vendas de hoje no Power BI.';
 if (readError) status = 'Não foi possível consultar a integração. Tentando novamente.';
 else if (!state) status = 'Consultando a integração.';
 else if (state.paused) status = 'A automação está pausada.';
 else if (!state.enabled) status = 'O disparo pelo painel aguarda a configuração da integração.';
 else if (state.run?.status === 'success') status = 'Vendas recebidas e atualizadas.';
 else if (state.run?.status === 'failed') status = bridgeFailureLabel(state.run.code);
 else if (state.run?.status === 'paused') status = 'A coleta foi interrompida pela pausa da integração.';
 else if (state.dispatchError) status = state.dispatchError;
 else if (state.active) status = state.run ? 'O robô está coletando as vendas.' : 'Solicitação enviada. Aguardando o início da coleta.';
 else if (state.requested && state.expired) status = 'A coleta ficou sem confirmação. As vendas anteriores continuam disponíveis.';

 return <div>
  <button type="button" className="button button-neutral" onClick={() => void requestUpdate()}
   disabled={sending || readError || !state?.enabled || state.paused || state.active} aria-describedby="daily-sales-refresh-status">
   <RefreshCw size={16} aria-hidden="true"/> {sending ? 'Solicitando atualização' : 'Atualizar vendas'}
  </button>
  <p id="daily-sales-refresh-status" className="form-help" role="status">{status}</p>
  {requestError && <p className="form-help" role="alert">{requestError}</p>}
  {(state?.paused || state?.run?.status === 'failed') && <Link href="/configuracoes/">Ver integração em Configurações</Link>}
 </div>;
}
