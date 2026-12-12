# MP em Metas — 25/10/2026

Corrigido o bloqueio que ocultava o MP inteiro do setor quando um registro tinha valor ausente. A coluna MP está mapeada nas importações utilizadas; a auditoria encontrou valores preenchidos nos três setores, junto com células vazias. Não havia valor em raw para recuperar nessas células.

Metas agora soma o MP disponível e mostra Realizado (parcial), percentual parcial e a quantidade de registros sem valor quando houver ausência. Se todos os valores estiverem ausentes, continua Sem dados. Zero informado é exibido como R$ 0,00. Ausências não foram transformadas em zero, nenhum dado foi reimportado ou alterado e a seleção mensal continua usando somente a última coleta de cada dia.

O aviso parcial substitui a afirmação definitiva de meta atingida/valor faltante enquanto a cobertura estiver incompleta. Demais indicadores preservam suas regras anteriores.

Validação: 44 testes da aplicação/integração aprovados; inclui MP misto, zero, todos ausentes, valores negativos e preservação das regras de clientes/vendas. Next.js, TypeScript e Functions compilados. Publicação f65e3285-9782-4a59-bde4-d6c57af8e10a preservou configurações e dados existentes.

Navegador de produção: três cards de MP mostram valores monetários, marcador parcial e quantidade de ausências. Captura local ignorada pelo Git: .sites-runtime/goals-mp-fixed.png.
