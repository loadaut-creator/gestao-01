export type BridgeRun={run_id:string;attempt:number;event:'schedule'|'workflow_dispatch';mode:'dry-run'|'upload'|'backfill';status:'running'|'success'|'validated'|'failed'|'paused';started_at:string;finished_at:string|null;elapsed_seconds:number|null;code:string|null};
export type BridgeState={enabled:boolean;paused:boolean;version:number;updatedAt:string|null;lastSync:{captured_at:string;received_at:string;reference:string}|null;runs:BridgeRun[]};
export function bridgeRunLabel(run:BridgeRun,now=Date.now()) {
 if(run.status==='running')return now-Date.parse(run.started_at)>6*60000?'Sem confirmação':'Coletando';
 return {success:'Vendas recebidas',validated:'Validação concluída',failed:'Falha',paused:'Pausada'}[run.status];
}
export function bridgeStatus(state:BridgeState,now=Date.now()) {
 const latest=state.runs.find(run=>run.status!=='paused');
 const needsLogin=latest?.status==='failed'&&['authentication_required','session_missing_or_invalid'].includes(latest.code||'');
 const status=!state.enabled?'Desativada':state.paused?'Pausada':latest?.status==='running'?bridgeRunLabel(latest,now):latest?.status==='failed'?'Falha na última coleta':'Ativa';
 return {label:status,needsLogin,warning:needsLogin||status==='Sem confirmação'||status==='Falha na última coleta'};
}
export function bridgeFailureLabel(code:string|null) {
 if(code==='daily_store_not_confirmed')return 'A conta ou a equipe da loja não foi confirmada. Renove o login do robô com a conta correta da loja. As vendas salvas foram preservadas.';
 if(['authentication_required','session_missing_or_invalid'].includes(code||''))return 'Renove o login autorizado do Power BI.';
 if(code==='daily_report_date_or_freshness_not_confirmed')return 'A origem não confirmou dados atuais. As vendas salvas foram preservadas.';
 if(code==='no_sales_available_for_day')return 'A origem ainda não disponibilizou vendas para este dia.';
 if(code==='integration_paused')return 'Envio interrompido pela pausa da integração.';
 if(['upload_unavailable','upload_rejected'].includes(code||''))return 'O envio não foi confirmado. Confira o serviço de integração.';
 if(['export_timeout','download_timeout','export_unavailable'].includes(code||''))return 'A exportação não ficou disponível. Confira o relatório autorizado.';
 return 'A execução não terminou com confirmação. Confira a origem e o próximo horário.';
}
