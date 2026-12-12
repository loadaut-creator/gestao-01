export type CampaignRepair='edit'|'import'|'report'|'settings';
type Feedback={title:string;steps:string[];actions:CampaignRepair[]};
const items:Record<string,Feedback>={
 authentication_required:{title:'O login do Power BI precisa ser renovado.',steps:['Confira o acesso do robô em Configurações.','Se a Microsoft pedir confirmação adicional, conclua o login autorizado e tente atualizar novamente.'],actions:['settings','report','import']},
 export_unavailable:{title:'O robô não encontrou a exportação do ranking.',steps:['Abra o relatório e confira se a tabela de vendedores permite Exportar dados.','Revise o link da campanha. Você também pode exportar a planilha e importá-la em Editar campanha.'],actions:['report','edit','import']},
 campaign_period_mismatch:{title:'O período exportado é diferente do período da campanha.',steps:['Confira as datas de Início e Término da campanha.','No Power BI, confirme que o filtro cobre o mesmo período e tente novamente.'],actions:['edit','report','import']},
 campaign_columns_missing:{title:'A planilha exportada tem colunas diferentes das esperadas.',steps:['Abra a tabela de vendedores e use a exportação com layout atual.','Importe a planilha em Editar campanha e selecione as colunas de vendedor, valor e cargo.'],actions:['report','import']},
 campaign_totals_mismatch:{title:'Os valores dos vendedores não conferem com os totais exportados.',steps:['Confira se todos os vendedores e filiais estão expandidos na tabela do Power BI.','Uma exportação incompleta não substitui o ranking. Revise o setor e tente novamente ou importe a planilha completa.'],actions:['report','edit','import']},
 campaign_sector_missing:{title:'O arquivo não detalha o setor escolhido.',steps:['Confira o setor cadastrado e os filtros de cargo no Power BI.','Exporte a lista completa de vendedores do setor ou importe uma planilha correspondente.'],actions:['edit','report','import']},
 campaign_empty:{title:'A exportação não trouxe vendedores válidos para o ranking.',steps:['Confira o período, o setor e os filtros do relatório.','Vendedores com saldo negativo são excluídos conforme a regra configurada.'],actions:['edit','report','import']},
 campaign_changed:{title:'A campanha foi alterada durante a coleta.',steps:['Confira os dados salvos e clique em Atualizar para iniciar uma nova coleta.'],actions:['edit']},
 campaign_removed:{title:'A campanha foi excluída.',steps:['A coleta foi encerrada sem publicar dados.'],actions:[]},
 validation_failed:{title:'Não foi possível confirmar os dados exportados.',steps:['Confira o link, as datas e o setor da campanha.','Verifique se o relatório exporta a lista completa com vendedor e valor. Como alternativa, importe a planilha em Editar campanha.'],actions:['edit','report','import']},
};
export function campaignSyncFeedback(code?:string):Feedback {
 if(code&&items[code])return items[code];
 if(code?.startsWith('dispatch_'))return {title:'Não foi possível iniciar o robô.',steps:['Aguarde um minuto e tente Atualizar novamente.','Confira o status da integração em Configurações ou importe uma planilha enquanto o serviço estiver indisponível.'],actions:['settings','import']};
 if(['request_expired','export_timeout','download_timeout','download_incomplete'].includes(code||''))return {title:'A coleta excedeu o tempo disponível.',steps:['O ranking salvo foi preservado. Aguarde um minuto e tente Atualizar novamente.','Se o relatório estiver lento, exporte a planilha e importe-a pela edição da campanha.'],actions:['report','import']};
 return {title:'A atualização não foi concluída.',steps:['O ranking salvo foi preservado. Aguarde um minuto e tente Atualizar novamente.','Confira a integração ou importe a planilha pela edição da campanha.'],actions:['settings','import']};
}
