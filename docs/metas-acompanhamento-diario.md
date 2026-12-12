# Metas por colaborador — 25/10/2026

Publicado em produção no deployment `ab59031e-995c-4f00-b3de-dcc801234cc5`.

## Comportamento

- Balcão: Totais, MP, Ticket médio, Gen/Sim, Clientes, Cliente premium.
- Perfumaria: Totais, MP, Ticket médio, Clientes, Cliente premium.
- Caixa: Totais, MP, Ticket médio, Clientes, Cliente premium. Clientes foi habilitado também para Caixa, com meta solicitada de 50.
- Cliente premium é editável por setor, em porcentagem de 0 a 100 (meta positiva). A meta de outubro foi salva como 70% nos três setores pela interface administrativa.
- A meta de Totais do Balcão permanece R$ 1.500.000,00. Clientes permanece 60; são indicadores distintos.

A tabela diária usa somente a última coleta da data selecionada, sem somar coletas repetidas. Totais, MP, Gen/Sim e Clientes usam meta do setor dividida pelos dias configurados e pelos colaboradores ativos do setor. Ticket médio e Cliente premium usam diretamente a meta cadastrada. Ajustes individuais de Totais têm prioridade.

Cores: verde a partir de 90%, amarelo de 50% até menos de 90%, laranja de 25% até menos de 50%, vermelho abaixo de 25%. Ausência de dado ou meta fica neutra. Percentuais acima de 100% continuam verdes.

Percentuais individuais de Cliente premium não são somados nem apresentados como média do setor: a origem não fornece o denominador necessário. Vínculos ambíguos na importação são sinalizados, sem agregação presumida.

O painel consulta a coleta salva a cada 60 segundos enquanto visível, ao receber foco e pelo botão Atualizar painel. Esse botão atualiza a visualização dos dados recebidos; não executa uma nova exportação no Power BI.

## Validação

- 49 testes passaram em `tests/cloud.test.mjs` e `tests/powerbi-integration.test.mjs`.
- Build de produção e TypeScript aprovados.
- Índice `imports_daily_reference` confirmado em D1, sem alteração dos registros comerciais.
- Publicação preservou a configuração e a contagem dos registros comerciais.
- Interface publicada confirmou a ordem dos três setores, meta de 70% por setor e por célula da tabela, busca de colaborador e última coleta identificada.
- Verificação responsiva em 390 px: página sem transbordamento horizontal; tabela com rolagem própria.
- Captura de tela de validação armazenada somente no diretório local ignorado `.sites-runtime`.

## Rota

`GET /api/daily-sales?date=YYYY-MM-DD` exige autenticação e respeita o escopo do colaborador. Retorna somente a coleta diária mais recente para a data. Datas inválidas são rejeitadas. Nenhum token de integração foi adicionado ao navegador.
