# Disparos automáticos das vendas diárias

Em 18/11/2026, o diagnóstico fornecido pelo administrador confirmou workflow ativo na branch padrão `main`, pausa desligada e os controles `BRIDGE_SCHEDULE_ENABLED` e `BRIDGE_UPLOAD_ENABLED` em `1`. A última execução `schedule` mostrada foi às 03h13, com falha de confirmação de atualidade da origem; as coletas diurnas mostradas eram manuais. Isso não confirma a causa específica da ausência dos próximos eventos.

A documentação do GitHub informa que o agendamento pode atrasar ou perder disparos sob carga, especialmente no início de cada hora. Também recomenda alterar o cron quando um agendamento ativo deixa de disparar. Não há confirmação de problema na conta do ator deste repositório.

Foi preparado um ajuste de `0 0-2,11-23 * * *` para `17 0-2,11-23 * * *`, equivalente a 08h17–23h17 em Brasília, sem aumentar a frequência. A mudança reduz a exposição ao pico e registra uma edição do cron; não garante pontualidade nem corrige uma falha de login ou de validação da origem.

O script `.sites-runtime/repair-daily-schedule.mjs` altera exclusivamente a expressão cron do workflow remoto existente, depois de conferir repositório privado, branch, estado e controles. Não modifica campanhas, sessões, dados de vendas, limites de gastos ou outros arquivos pendentes. Não dispara coleta manual e não requer publicar novamente o site.

O administrador aplicou o ajuste em 18/11/2026; o resultado salvo em `.sites-runtime/daily-schedule-repair.json` confirmou o commit `a5da60008d903492dc77dc885e0535c361658c03` e os controles preservados. Isso confirma a publicação do cron, não o restabelecimento das coletas.

Em 19/11 o administrador relatou que as vendas continuam sem atualização automática. A consulta desta sessão ao GitHub ficou sem credencial e a consulta ao Cloudflare retornou 401, por isso ainda não há comprovação da causa atual. O diagnóstico `daily-schedule-status.mjs` passou a incluir as etapas e os códigos controlados das três últimas execuções agendadas, avisos classificados do GitHub e um arquivo JSON local sem dados de vendas. Ele não dispara coletas nem altera controles remotos.

## Resultado confirmado em 19/11/2026

O diagnóstico executado pelo administrador às 18h59 de Brasília e salvo em `.sites-runtime/daily-schedule-status.json` confirmou o workflow ativo, cron no minuto 17 e controles habilitados. As últimas execuções automáticas foram:

- `44598654696`: 19/11 às 16h28–16h29, sucesso. O coletor registrou `upload_confirmed`, `uploaded=true`, `duplicate=false`, com 21,75 segundos de coleta/envio.
- `44456337006`: 19/11 às 01h09–01h10, falha `daily_report_date_or_freshness_not_confirmed` na etapa de exportação/validação; o envio foi interrompido.
- `44416223560`: 18/11 às 19h56, sucesso e envio confirmado em 19,21 segundos.

Em 19/11, as demais execuções recentes mostradas às 08h54, 09h52, 12h20 e 18h29 eram manuais. Os disparos automáticos registrados não estão ocorrendo de hora em hora. Não houve demora relevante entre criação e início das execuções analisadas; a lacuna acontece antes de novos runs serem registrados pelo GitHub. Os avisos analisados não indicaram bloqueio de cobrança, conta ou permissões.

Conclusão: coleta e envio conseguem funcionar automaticamente quando há disparo, mas a regularidade do agendador não foi restabelecida pela troca de minuto. A causa interna da ausência de eventos no GitHub não foi demonstrada pelo diagnóstico; não tratar o problema como login expirado sem novo registro de falha de autenticação. Próxima correção deve tratar a entrega dos disparos agendados, preservando as validações e os dados atuais.

Fontes: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule e https://docs.github.com/en/actions/how-tos/troubleshoot-workflows.
