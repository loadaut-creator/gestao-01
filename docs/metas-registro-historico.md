# Registro histórico das metas diárias

Implementado em 25/10/2026. Deployment final `392b9d95-e71c-4551-bc97-66e946d6660b`, com os ajustes de leitura e do painel do colaborador. A publicação preservou a configuração e as contagens dos registros comerciais.

## Gravação

Migração aditiva `0006_goal_snapshots.sql`: tabelas `goal_snapshots` (uma por loja/data) e `goal_snapshot_changes` (auditoria das correções), com controle de versão por trigger. Nenhuma meta mensal ou venda anterior é alterada pela migração.

A primeira coleta aceita após a ativação para o próprio dia de Brasília registra as metas individuais, identificação e setor dos colaboradores ativos, as metas mensais usadas, os dias configurados, os colaboradores ativos por setor e os ajustes individuais daquela data. O registro é criado no mesmo batch atômico da importação. Se qualquer etapa falhar, nenhuma parte é confirmada. Importação manual e Power BI Bridge usam a mesma rotina de registro. Reenvios manuais idênticos também podem criar o registro ausente, sem duplicar vendas. Conflitos de primeira coleta concorrente preservam o primeiro registro confirmado.

Coletas seguintes mantêm as metas registradas, inclusive quando o conteúdo do arquivo é idêntico a uma coleta anterior. Cada nova data recebe seu próprio registro. Importações mensais, de períodos ou retroativas não fabricam metas passadas. Nenhuma informação atual é atribuída automaticamente a dias antigos.

## Consulta e correção

`GET /api/goal-snapshots?start=YYYY-MM-DD&end=YYYY-MM-DD` exige autenticação, limita consultas a 62 dias e aplica escopo do colaborador. Nesse escopo, metas gerais, quantidade de pessoas e dados de outras pessoas são removidos.

O painel diário usa a meta registrada quando disponível. Antes de existir registro, identifica a comparação atual como referência provisória. O histórico mostra metas somente quando registradas, preservando nomes, identificadores e setores de cada data. Mudanças posteriores na Equipe não removem colaboradores de datas em que existiam no registro. O filtro de setor considera os setores de cada dia.

O painel do colaborador também prioriza a meta registrada. A consulta de suas vendas usa os identificadores preservados para aquela data, sem atribuir vendas a outra matrícula quando um nome é reutilizado. A verificação atual de colaborador ativo continua obrigatória, inclusive para consultar registros antigos.

`PUT /api/goal-snapshots` é limitado ao administrador, mesma origem, JSON, data de hoje, colaborador pertencente ao registro e versão atual. Corrige somente um indicador individual, exige justificativa entre 10 e 500 caracteres, valida os valores e registra antes/depois, ator, motivo e horário atomicamente. Não modifica metas mensais nem reabre dias anteriores. Metas percentuais ficam limitadas a 100%. Concorrência ou falha na auditoria impede a confirmação da correção.

A opção “Corrigir meta registrada de hoje” está abaixo do histórico. O valor informado é a meta individual final e não é dividido novamente. Registros históricos não são apagados em cascata quando uma coleta é removida; as vendas ausentes continuam indicadas como sem dado.

## Validação

- Testes de metadados, transferência, renomeação, inativação e exclusão posterior da equipe.
- Testes de primeira coleta manual e robô, repetição, concorrência, mudança de data e exceção retroativa.
- Testes de correção com controle de versão, permissões, justificativa, percentual inválido e rejeição de data anterior.
- Testes de rollback completo quando a gravação de importação ou auditoria falha.
- Build TypeScript e Functions aprovado. Migração confirmada no banco de produção.
- Total final: 57 testes aprovados. Correção validada com dados sintéticos, sem alterar metas reais para teste.
- Coleta real `40236672903` no repositório privado Power BI Bridge: sucesso, `upload_confirmed`, extração e envio em 17,79 segundos. Banco confirmou o registro de 25/10/2026, versão 1, 40 colaboradores e importação de origem existente, criado às 18:42 de Brasília.
- Interface conferida com os dias 23 e 24 sem meta histórica e o dia 25 com registro confirmado; formulário administrativo conferido em 390 px sem transbordamento da página.
- Captura de comprovação local em `.sites-runtime/metas-historicas-preservadas.png` (diretório ignorado), mostrando meta percentual registrada e comparação de hoje. Nenhuma meta real foi modificada para a validação do formulário.

## Limites

Não reconstrói configurações anteriores à ativação. Não grava metas históricas no modo local: o registro confiável deste bloco é feito pelo servidor do sistema na Cloudflare. O vínculo com dados antigos sem registro depende da equipe atualmente disponível, e o histórico não calcula atingimento para essas datas.
