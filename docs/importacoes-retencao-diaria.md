# Retenção das importações diárias

Cada data conserva somente a importação diária mais recente. Vale para o robô e para a importação manual; a ordem usa o horário de importação e o identificador como desempate. Uma nova coleta pode corrigir o valor para cima ou para baixo. Falhas de validação ou gravação não removem o resultado anterior.

A migração `0012_daily_import_retention.sql` remove as parciais antigas já existentes e suas linhas de venda, preservando a última de cada data e loja. Antes disso, ajusta os vínculos de recebimento do robô. Os registros históricos de metas permanecem salvos, mesmo que mencionem o identificador da primeira coleta como origem histórica.

A última diária fica marcada como **Protegida**. Não pode ser selecionada ou excluída na tela, por chamada direta à API ou por exclusão em lote. Um lote contendo uma diária protegida é recusado integralmente. A substituição automática por uma coleta mais recente continua permitida.

Importações por intervalo e consolidados mensais mantêm suas regras atuais. No ambiente local, a mesma retenção é aplicada ao IndexedDB ao ler ou salvar o histórico, com bloqueio de exclusão na transação local.

## Validação e publicação

Foram aprovados 101 testes em `tests/cloud.test.mjs` e `tests/powerbi-integration.test.mjs`, incluindo limpeza de dados existentes, isolamento por loja/data, queda de valor, idempotência, preservação das metas, cascata, falha com rollback e proteção de lote misto. Next.js e TypeScript compilaram. O empacotamento das Functions depende de execução fora das restrições deste ambiente.

Publicação pendente: na raiz do projeto, execute `npm run build:hostinger` e, se concluir, `node .sites-runtime/publish-daily-import-retention.mjs`. O publicador confere projeto, banco e presença do segredo de disparo; aplica a migração, confere duplicidades e vínculos, e publica no projeto Cloudflare Pages `gestao-01` preservando sua configuração.
