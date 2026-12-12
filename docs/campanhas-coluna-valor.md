# Identificação do valor do ranking

Na importação manual de campanhas, a seleção automática passou a priorizar **Venda**, conforme o ajuste solicitado em 17/11/2026. Para valor vendido, a ordem é:

1. Venda
2. Valor Vlr Geral
3. Vlr Geral
4. Valor vendido
5. Totais
6. Valor

A comparação ignora maiúsculas, acentos e espaços externos. A seleção manual continua disponível. Na importação manual por quantidade, Venda também é a primeira opção; quando ausente, a ordem continua Venda Un, Quantidade, Qtd e Unidades. A métrica configurada na campanha é preservada; confira se a coluna selecionada representa essa medida.

O coletor automático usa as colunas padrão salvas na campanha, quando configuradas. Sem um padrão salvo, prioriza Venda e depois as medidas gerais verificadas. As verificações de período, totalizações e setor permanecem obrigatórias; o ranking salvo só muda após confirmação do arquivo completo. Essa ampliação está descrita em `campanhas-colunas-padrao.md` e depende da publicação conjunta do site e do robô.

Uma falha transitória de carregamento, exportação ou download admite uma segunda tentativa com novo contexto. Falhas de autenticação, período ou reconciliação não são repetidas automaticamente. Não são contornadas restrições de exportação.

Verificação: 90 testes Node e 78 testes Python aprovados. Exportações locais de CIMED e MECOBE confirmadas sem envio de dados nesses testes.

Em 04/11/2026, os botões do site dispararam execuções em nuvem com confirmação de recebimento: CIMED (execução 41817529463, 29,84 segundos de coleta/envio) e MECOBE (41817737805, 29,08 segundos). Esses tempos excluem fila e preparação do GitHub Actions. O erro anterior da CIMED era export_unavailable; não voltou a ocorrer nos testes, portanto não foi comprovada uma causa mais específica daquela falha.
