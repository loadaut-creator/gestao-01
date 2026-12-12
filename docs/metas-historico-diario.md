# Histórico de atingimento diário

Bloco autorizado e publicado em 25/10/2026, deployment `1ecda728-880f-457e-95b7-72eb98ac7978`.

O painel fica abaixo do acompanhamento diário em Metas. Permite selecionar início, fim (até 62 dias), indicador, setor e colaborador. Cada coluna representa uma data. Cada célula mostra realizado, meta individual, percentual entregue e situação. O resumo separa dias atingidos (a partir de 100%), abaixo de 100% e sem dado ou meta. Verde começa em 90%, conforme a legenda existente; não equivale necessariamente a meta atingida.

Reutiliza as importações já carregadas pela página, sem nova rota, agendamento, permissões ou gravação de dados. Seleciona só a última coleta de cada data e descarta consolidados mensais ou de intervalos. Percentuais e ticket médio não são somados entre dias. Os ajustes individuais de Totais são respeitados por data.

Atualização do bloco seguinte: metas e vínculos são registrados junto à primeira coleta recebida de cada dia, conforme `metas-registro-historico.md`. O histórico usa esse registro e preserva pessoas que posteriormente forem inativadas ou removidas. Dias antigos sem registro mostram as vendas disponíveis e “Meta histórica não registrada”, sem presumir meta ou percentual de atingimento. Dias sem coleta ou vendedor sem dado não são estimados como zero.

## Evidências

- 52 testes aprovados, incluindo intervalos inválidos, limite de 62 dias, ano bissexto, virada de mês/ano, metas diferentes por mês, ausência de dados e deduplicação da última coleta.
- Build de produção, TypeScript e Functions aprovados.
- Publicação preservou configuração e contagens dos registros comerciais.
- Interface publicada conferida com 3 dias de coletas (23 a 25/10), 40 colaboradores; filtro Caixa retornou 22, busca individual retornou uma linha; Cliente premium usou meta direta de 70%.
- Layout em 390 px sem transbordamento da página; rolagem horizontal própria da tabela.
- Captura local em `.sites-runtime/metas-historico-diario.png`, diretório ignorado. Nenhum dado corporativo adicionado ao código ou ao repositório.
