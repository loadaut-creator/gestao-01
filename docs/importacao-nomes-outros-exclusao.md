# Importação: nomes, Outros e exclusão múltipla

## Organizar os nomes

Em Importação BI, o painel **Nomes sem correspondência e grupo Outros** reúne os nomes pendentes encontrados no histórico. As mesmas opções estão disponíveis durante as etapas de um novo arquivo.

- **Cadastrar**: informar o nome, matrícula real, cargo e data de admissão; grava o cadastro normal na Equipe, com o nome original como identificador BI.
- **Vincular**: selecionar um colaborador ativo. O nome passa a ser um identificador alternativo; os anteriores são preservados. Identificadores conflitantes são recusados pelo servidor.
- **Somar em Outros**: escolha explícita do administrador. A configuração é salva por loja, com versão e auditoria, e pode ser desmarcada.

As escolhas de Outros se aplicam aos arquivos salvos e às próximas coletas, sem modificar os arquivos nem exigir alterações no robô. Totalizadores, filtros e nomes anônimos gerados não podem ser escolhidos. Um colaborador ativo reconhecido tem prioridade sobre Outros, evitando soma dupla. Valores de Outros preservam o sinal do arquivo. Os critérios anteriores de vendas dos funcionários são mantidos.

## Exibição

Início apresenta Outros após os vendedores, com subtotal e detalhes expansíveis. O total da loja e os totais de Vendas e do histórico de importações incluem as escolhas. Vendas também oferece filtro e barra de Outros. Outros não é colaborador, não entra na divisão de metas e não é exposto no painel pessoal dos funcionários. Vínculos e metas históricos registrados continuam preservados.

## Excluir importações selecionadas

Cada arquivo do histórico tem seleção individual. Os comandos permitem selecionar até 100, limpar a seleção e excluir as selecionadas após confirmação. A operação exige administrador, valida a origem e os identificadores, remove os arquivos e suas linhas na mesma transação e registra auditoria. Uma falha desfaz o lote inteiro. Arquivos não selecionados e de outras lojas são preservados. Não há exclusão automática de dados reais na implantação desta alteração.

## Verificações

Testes sintéticos de inclusão explícita, proteção contra totalizadores, prioridade da Equipe, aliases, revisões, autenticação, backup, isolamento por loja, exclusão seletiva e rollback. Conferência visual local com dados fictícios, incluindo cadastro pelo calendário, vínculo, inclusão em Outros, subtotal e exclusão de dois arquivos mantendo o terceiro. Compilação de produção com verificação de tipos.
