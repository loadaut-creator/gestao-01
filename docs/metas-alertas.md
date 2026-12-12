# Alertas de acompanhamento

Bloco autorizado em 25/10/2026 e publicado no deployment `0b349334-9850-49af-8d43-22333d46597a`. Painel em Metas, antes do acompanhamento diário, com seleção de data e filtro por Atingimento, Dados ou Atualização. A data é compartilhada com o painel diário para manter os atalhos no mesmo contexto.

## Regras

- Baixo atingimento exige venda medida e meta histórica positiva da mesma data. O limite é abaixo de 100%, independentemente da faixa de cores. O resultado da coleta é parcial durante o dia. Valores próximos de 100% não são arredondados para “100%” dentro de um alerta de baixo atingimento.
- Não há alerta de baixo atingimento por falta de coleta, venda, meta histórica, vínculo único ou falha na consulta das metas.
- Dados incluem coleta ausente, datas anteriores do mês sem coleta salva, ausência de meta histórica, campos sem valor medido, colaborador sem linha vinculada, vínculo duplicado e vendedores sem vínculo confirmado. Indicadores aplicáveis seguem os mesmos setores dos cards de metas.
- A ausência de coleta é informação sobre o arquivo salvo; não é inferência sobre falta ao trabalho, venda zero ou obrigação de coletar em cada data.
- Falha, pausa, execução em andamento, falta de confirmação e login expirado da integração são apresentados separadamente. O status automático é consultado somente para hoje e somente pelo administrador, respeitando a permissão já existente.
- Uma confirmação de recebimento posterior ao início da execução elimina o alerta de falha já superada. Execuções de diagnóstico sem envio não são tratadas como falha da coleta de vendas.
- Atraso automático usa Brasília, a janela já configurada de 08h às 23h e margem de 90 minutos. Não presume execução exata do agendamento nem invalida importações manuais.
- Atalhos apontam para o painel diário, histórico, correção administrativa do próprio dia, Equipe, Importação BI e Configurações, conforme o motivo. Perfis sem permissão de correção são direcionados à consulta da meta.
- Atualizar alertas consulta apenas dados salvos e status. Não executa Power BI, altera configuração, pausa o robô ou envia mensagens externas. Os alertas são recalculados, sem gravar classificações de desempenho.

## Implementação

Reutiliza importações, fotografias históricas e endpoint administrativo de monitoramento já existentes. Sem nova rota de escrita, tabela, credencial, agendamento ou ampliação de permissão. Polling do status enquanto visível a cada 60 segundos e ao receber foco. A lista mostra inicialmente 12 alertas, com botão para ampliar em grupos de 12.

O botão “Recolher painel” reduz o painel ao título e às contagens. “Expandir painel” restaura os filtros, a lista e as ações, mantendo a data e o filtro escolhidos. O botão informa o estado por `aria-expanded` e identifica a área controlada com `aria-controls`; o conteúdo recolhido fica fora da navegação por teclado. A atualização dos dados e das contagens continua disponível no estado recolhido.

Esse ajuste foi publicado no deployment `a500e90b-39d5-48f1-a83e-4ae6ecfdf135`, com build aprovado. Recolher e expandir foram verificados por teclado na interface publicada, preservando o filtro. A área recolhida ficou oculta e o painel permaneceu sem transbordamento em 390 px. Captura local em `.sites-runtime/metas-alertas-recolhidos.png`.

## Validação

66 testes aprovados, incluindo classificação com dados ausentes, venda zero, meta antiga não registrada, vínculo ambíguo, correção de dados, transferência, pausa intencional, confirmação posterior, horário de Brasília e margem de atraso. Build de produção, TypeScript e Functions aprovados.

Na interface publicada foram conferidos o filtro por tipo, expansão da lista, atalho de atingimento e sincronização de data nos dois sentidos entre alertas e painel diário. Ao selecionar um dia anterior sem meta histórica, nenhum alerta de baixo atingimento foi gerado. O botão de atualização de leitura foi acionado sem gravação comercial ou alteração de automação. Medição em 390 px confirmou cards em uma coluna e ausência de transbordamento horizontal da página.

A publicação preservou a configuração e as contagens dos registros comerciais. Captura de comprovação local em `.sites-runtime/metas-alertas-publicados.png` (diretório ignorado); nenhum nome ou valor comercial real foi incluído no código ou nos testes.
