# Revisão dos blocos do Visão 308

Data: 25/10/2026. Organização por funcionalidade entregue, sem substituir a numeração das etapas originais. Revisão do código e da documentação local; 66 testes de aplicação e integração executados e aprovados. Nenhuma funcionalidade ou configuração de produção foi alterada nesta revisão.

## Pontos que merecem prioridade

1. **Backup exportado pelo site ainda não cobre as novas tabelas históricas.** A função `backup()` em `components/cloud/cloud-settings.tsx` exporta funcionários, metas, modelos, campanhas, ajustes diários e importações. O contrato em `lib/cloud/migration.ts` não contém `goal_snapshots` nem `goal_snapshot_changes`. É necessário ampliar exportação, validação e restauração e testar uma recuperação completa em ambiente de teste. Isso não significa que inexistam recursos de recuperação no provedor; a lacuna confirmada é no arquivo exportado pelo aplicativo.
2. **As telas usam critérios diferentes para os totais.** Em `lib/sales/dashboard.ts`, `validSalesEntries()` considera os vínculos atuais elegíveis e apenas vendas positivas. O total mensal de Vendas pode priorizar um consolidado mensal ou intervalos sem sobreposição. Já `lib/goals/monthly-summary.ts` usa somente os últimos arquivos diários, preserva vendas negativas e usa os vínculos registrados quando disponíveis. As diferenças são verificáveis no código; não constituem prova de que um valor específico exibido esteja errado. Recomenda-se uma conciliação que mostre origem, cobertura, devoluções, vínculos pendentes e diferença, seguida de definição de critérios comuns onde as telas representarem o mesmo indicador.
3. **Nomes sem vínculo precisam de uma etapa de resolução assistida.** Já existem reconhecimento, alertas e campos de identificador BI. Falta uma fila que permita confirmar a correspondência pela matrícula com auditoria, considerando que fotografias diárias preservam a identidade da data e não devem ser reescritas silenciosamente.
4. **Metas merecem unidades e periodicidade mais explícitas.** Totais, MP, Gen/Sim e Clientes são rateados por dias e ativos; Ticket médio e Cliente premium são comparados diretamente. Valores como uma meta de clientes podem parecer diários ao operador, embora o cálculo use uma meta mensal de setor. A regra implementada segue a decisão aprovada; a melhoria é explicá-la no formulário e mostrar a prévia do resultado por pessoa.

## Inventário e melhorias por bloco

| Bloco | Entregue | Melhoria recomendada | Prioridade |
| --- | --- | --- | --- |
| 01 — Visual e navegação | Identidade azul, Inter, menu, versão móvel, calendários e estados de interface. | Dividir Metas em abas ou seções e estender recolher/expandir aos demais painéis. Lembrar a preferência de visualização por usuário. | Média |
| 02 — Login e acesso | Login administrativo, colaborador por matrícula, sessão protegida, restrição dos dados pessoais e bloqueio de inativos. | Avaliar credenciais individuais e gestão de sessões/dispositivos. A senha compartilhada atual é uma decisão existente e não deve ser alterada sem aprovação. | Alta |
| 03 — Equipe e vínculos | Cadastro individual/em lote, cargos, setores, status, identificador BI e correspondência por matrícula/nome. | Conciliação assistida, revisão de homônimos e histórico de movimentações com vigência. Preservar identidade e matrícula nas correções. | Alta |
| 04 — Importação manual | CSV/XLSX, prévia, mapeamento, validação, dia ou intervalo, histórico e deduplicação. | Exibir conciliação entre total do arquivo, total vinculado, valores ausentes e devoluções. Avaliar exclusão recuperável e motivos de substituição. | Alta |
| 05 — Power BI Bridge | Exportação pela interface, processamento e envio HTTPS autenticado, execução no GitHub Actions, janela horária, pausa e monitoramento. | Facilitar a renovação autorizada de sessão, manter roteiro operacional e acompanhar consumo das cotas. Sessão expirada continua dependendo de login manual; não existe garantia de duração permanente. | Alta |
| 06 — Início e Vendas | Tabela diária na ordem solicitada, classificação por venda, Cliente premium em %, horário da coleta, gráficos e filtros mensais. | Conciliar critérios e cobertura com Metas, esclarecer consolidados versus dias e preservar vínculos históricos nas consultas que os representem. | Alta |
| 07 — Campanhas | Cadastro, setor, vigência, arte, regras, premiação, publicação e importação do ranking sem cadastro obrigatório dos participantes. | Versionar as planilhas publicadas, facilitar comparação entre versões e indicar a necessidade de atualizar uma planilha antiga. | Média |
| 08 — Rankings | Painéis por linha e setor de campanha ativa, lista completa, busca, paginação e empates. | Comparar posições entre atualizações e destacar o colaborador quando houver identificação inequívoca. Exibir claramente a atualização de cada setor. | Média |
| 09 — Configuração de metas | Distribuição mensal, dias configuráveis, quantidade de ativos, rateio, ajustes individuais e Cliente premium por setor. | Mostrar explicitamente unidade e periodicidade por indicador e uma simulação do rateio antes de salvar. Evoluir para calendário de operação e escala quando aprovado. | Alta |
| 10 — Acompanhamento diário | Valores por colaborador, seis indicadores, cores, metas individuais, data e última coleta. | Adicionar filtros por faixa de entrega e destacar o valor faltante em cada indicador. Manter diferença explícita entre verde a partir de 90% e meta atingida a partir de 100%. | Média |
| 11 — Histórico e metas preservadas | Consulta por período, última coleta por dia, fotografias das metas/vínculos, preservação de inativos e correção administrativa de hoje com motivo e versão. | Incluir fotografias e correções no backup; oferecer consulta da auditoria de alterações. Para datas antigas sem registro, só permitir reconstrução se existir uma fonte histórica confiável. | Alta |
| 12 — Resumo mensal | Vendas vinculadas, meta mensal configurada do setor, comparação individual em dias equivalentes e contagem de dias atingidos/abaixo/sem comparação. | Conciliação com Vendas, evolução gráfica e eventual ampliação para outros indicadores. Ticket médio exige ponderação adequada; Cliente premium exige denominadores que a exportação atual não fornece para consolidar percentuais. | Alta para conciliação; média para expansão |
| 13 — Alertas | Atingimento, dados e atualização, motivo/data/atalhos, filtro, expansão da lista e botão de recolher. | Filtros por setor, pessoa e prioridade; preferência de painel recolhido; datas esperadas de operação para reduzir ruído em dias sem coleta. Preservar a distinção entre dados ausentes e desempenho baixo. | Média |
| 14 — Configurações e dados | Dados compartilhados no D1, exportação de backup, migração, auditoria de operações e status da integração. | Backup completo com restauração verificada; consultas paginadas/por período e centralização das consultas repetidas entre painéis. | Alta |

## Blocos ainda não concluídos como funcionalidade

- **Relatórios gerenciais e exportação Excel/PDF:** o menu Relatórios ainda usa a estrutura visual genérica `SectionContent` em `components/dashboard.tsx`. As consultas implementadas estão principalmente em Vendas e Metas; uma página de estrutura visual não equivale a um gerador de relatórios pronto.
- **Fechamento mensal:** falta consolidar e versionar um fechamento do mês, com uma política explícita para reabertura/correção. Preservar metas diárias já existe, mas é uma funcionalidade diferente de fechar o mês.
- **Dia D:** o Início ainda identifica essa área como reservada/“Em breve”; não foi tratado como módulo entregue nesta revisão.

## Melhorias transversais

- Centralizar as consultas de fotografias históricas repetidas entre alertas, painel diário, histórico e resumo, preservando atualização e permissões.
- Consultar importações por período e paginar no servidor quando o volume crescer, em vez de carregar o histórico inteiro em cada consulta ampla.
- Acrescentar testes automatizados de navegador para recolher/expandir, troca de data compartilhada, filtros e atalhos. Os 66 testes atuais são principalmente de regras e API; a validação visual realizada nos blocos não substitui uma suíte de interface automatizada.
- Separar documentos antigos por etapa e atualizar o guia vigente. Há instruções antigas que ainda descrevem histórico apenas local ou ausência de integração automática, embora o projeto já tenha nuvem e Bridge.
- Manter a documentação de renovação da sessão, recuperação e limites de uso. Não tratar medições antigas de duração/consumo como garantia ou saldo atual.

## Ordem recomendada

1. Completar backup e validar restauração das metas históricas e auditoria.
2. Conciliar os totais e a cobertura entre Vendas e Metas, com decisão explícita sobre devoluções e fontes consolidadas.
3. Resolver vínculos pendentes por identificação assistida e auditada.
4. Esclarecer o formulário de metas e revisar o calendário operacional.
5. Implementar relatórios e exportação sobre regras já conciliadas.
6. Implementar fechamento mensal e então ampliar análises e preferências de interface.

Essas são recomendações desta revisão. Nenhuma mudança de regra, senha, cadastro, automação ou plano foi aplicada.

## Atualização posterior à revisão

O Bloco 01 visual foi autorizado e implementado: Metas em três abas, painéis recolhíveis e preferências por usuário/navegador, conforme `bloco-01-organizacao-visual.md`. As demais recomendações deste documento continuam propostas e não foram aplicadas como parte desse bloco.
