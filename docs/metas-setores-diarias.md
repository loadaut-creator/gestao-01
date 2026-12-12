# Metas dos setores: mês e dia

O Planejamento mantém os três cartões mensais e inclui três cartões diários, um para cada setor. As metas diárias são derivadas das metas mensais divididas pelos dias configurados. Ticket médio e Cliente premium mantêm o valor cadastrado. Os cartões são por setor, portanto não dividem a meta pelo número de colaboradores.

O seletor de data usa exclusivamente a última coleta diária salva para o dia escolhido; consolidados mensais ou intervalos não são distribuídos artificialmente entre dias. A ausência de coleta é indicada. Alterações na configuração mensal recalculam a referência diária de planejamento; não modificam fotografias históricas das metas.

O formulário de ajuste de meta individual foi retirado do Planejamento a pedido do usuário. Nenhuma venda, meta salva ou fotografia histórica foi apagada.

Totais aditivos usam os registros disponíveis. MP, Gen/Sim e Clientes com registros ausentes aparecem como parciais, acompanhados da quantidade de registros sem informação. Zero válido continua sendo zero; ausência não vira zero. Ticket médio é soma das vendas dividida pela soma de Clientes dos mesmos registros com Clientes informado, sem média simples dos tickets e sem incluir vendas de linhas com Clientes ausente no numerador. Sem clientes positivos, não é calculado.

Verificação: 92 testes Node aprovados, incluindo dados parciais, ticket ponderado, zero, ausência completa, metas por setor, exceções para médias/percentuais e quantidade de dias configurável. A alteração é de cálculo/apresentação e não exige migração de dados.
