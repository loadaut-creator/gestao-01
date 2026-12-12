# Resumo mensal de desempenho de vendas

Bloco autorizado em 25/10/2026 e publicado no deployment `a71be2cb-0ca3-438d-a4a8-4bce0a020de9`. Painel adicionado abaixo do histórico diário em Metas, com mês compartilhado com o restante da página e filtros próprios de setor e colaborador.

## Regras

- Usa somente a última coleta diária de cada data. Consolidados mensais e de períodos não são somados às vendas diárias.
- No mês atual, considera do dia 1 até hoje em Brasília. Para outros meses, considera o mês completo. Dias sem dados não são presumidos como venda zero.
- As vendas vinculadas do colaborador incluem todos os valores disponíveis no mês. Vendas de datas sem meta histórica permanecem no acumulado.
- A comparação individual soma vendas e metas somente dos mesmos dias que têm venda medida e meta histórica positiva. O percentual é a razão entre essas somas, nunca o total de todas as vendas dividido por uma meta de cobertura menor.
- Atingimento diário é a partir de 100%. Dias abaixo de 100% são contados somente quando comparáveis; os demais são separados em “Sem comparação”.
- Vínculos, metas e setores preservados nas fotografias diárias têm prioridade. Em transferência de setor, a pessoa aparece em linhas separadas, atribuindo a venda somente ao setor registrado na data. Colaboradores removidos ou inativados depois do registro continuam presentes nos dias registrados.
- A tabela de setores compara vendas vinculadas do mês à meta mensal atualmente configurada. Esta coluna está identificada como configuração mensal, não como soma de metas históricas diárias.
- Um dia do setor só é comparável se todos os integrantes registrados tiverem venda e meta disponíveis. Registros parciais não recebem classificação diária de atingimento para o setor.
- Registros sem vínculo confirmado e valores de venda ausentes são sinalizados para a loja. Não são atribuídos a pessoas ou setores por suposição. Registros com vínculo ambíguo também ficam fora dos totais vinculados.
- O filtro de colaborador afeta a tabela individual e o total vinculado no filtro. A tabela setorial sempre mantém todos os colaboradores do setor selecionado, conforme indicado na interface.
- Este resumo é de vendas (Totais). Não soma ticket médio nem percentuais de Cliente premium.

## Implementação e validação

Reutiliza importações e metas já carregadas e a rota de consulta de fotografias diárias. Não adiciona tabela de banco, endpoint, gravação de valores comerciais ou agendamento. Configurações da integração e permissões são preservadas.

61 testes aprovados, incluindo deduplicação, exclusão de consolidados sobrepostos, denominadores comparáveis, valores ausentes, vínculo pendente, transferência, remoção da equipe, venda zero e devolução negativa. Build de produção, TypeScript e Functions aprovados.

Interface publicada conferida com três dias de coleta e um dia com meta histórica, filtro Caixa com 22 linhas e busca individual com uma linha. A tabela de setores mantém três linhas quando apenas o colaborador é filtrado, conforme a descrição da interface. A troca para setembro sem coleta mostrou vendas ausentes como “—”; o retorno a outubro recuperou os dados. Layout testado em 390 px sem transbordamento da página e com rolagem própria das tabelas. Captura local em `.sites-runtime/metas-resumo-mensal-publicado.png` (diretório ignorado).

A publicação preservou a configuração do projeto e as contagens dos registros comerciais. Nenhum dado corporativo foi adicionado aos testes ou ao código-fonte.

Vínculos de datas anteriores ao início do registro histórico dependem da equipe atualmente disponível. A interface explicita essa limitação e não presume metas para essas datas.
