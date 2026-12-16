# Power BI Bridge — diagnóstico da Fase 1

Data: 23/10/2026. Estado: **extração local e integração HTTPS isolada validadas;
rota publicada desativada, execução do extrator na nuvem pendente**.

Bloco 3 aprovado: rota autenticada e migração técnica implementadas. Teste HTTPS
com Python e D1 isolado aprovado, recursos de teste removidos, 34 testes locais
aprovados. Publicação de produção desativada e dados existentes preservados.
Detalhes: `docs/powerbi-bridge-integracao.md` e
`powerbi-bridge/INTEGRATION-TEST-REPORT.md`. GitHub, agendamento e cotas permanecem
pendentes; não houve ativação de coleta automática.

Atualização do Bloco 2 aprovado: extrator em `powerbi-bridge/src`, configuração e
instruções em `powerbi-bridge/README.md`, evidências em
`powerbi-bridge/TEST-REPORT.md`. Coleta histórica de 22/10 com período, total e
JSON validados em 16,73 s; coleta de 23/10 bloqueada por ausência de valores de
venda na origem. 27 testes do extrator aprovados e contrato sintético aceito pelo
schema real. Nenhum upload, alteração da aplicação ou workflow ativo.

## Escopo e autorização

O responsável confirmou no chat a autorização da empresa para acesso automatizado,
exportação pela interface e transmissão ao muralindiana.online. O endereço recebido
usa `https://app.powerbi.com/groups/me/reports/...`; o endereço completo e seus
identificadores não são reproduzidos neste documento. Essa autorização não remove
as exigências de autenticação e exportação impostas pelo serviço.

## Teste A — acesso sem sessão

Executado Python + Playwright 1.64.1 com Chromium via canal Edge, em contexto novo,
sem perfil persistente, cookies, storage state ou credenciais. Nenhuma sessão do
navegador pessoal foi reutilizada. Downloads desabilitados no diagnóstico.

Resultado final: `blocked_authentication` em 2,28 segundos. A página apresentou o
campo **Enter email** e o botão **Submit**. Nenhuma coluna do relatório foi vista.
Nenhum login, aceite de termos, exportação ou envio de dados foi realizado.

A primeira tentativa aguardou um seletor de login que não correspondia ao campo
exibido e terminou por timeout. Após identificar o campo por seu nome acessível,
o teste foi repetido em outro contexto novo e confirmou o bloqueio acima. O tempo
de 2,28 segundos mede apenas a detecção da tela de login; não é tempo de coleta.

Evidências locais, ignoradas pelo Git:

- `.sites-runtime/bridge-access-diagnostic.py`: diagnóstico mínimo reproduzível;
  recebe a URL pela entrada padrão e nunca preenche credenciais.
- `.sites-runtime/bridge-access-diagnostic.json`: resultado sem URL ou dados.
- `.sites-runtime/bridge-anonymous-login.png`: tela de login vazia.

Esse teste anônimo, isoladamente, não demonstra acesso automatizado autenticado
ou permissão de exportação. Os testes seguintes, após o login manual autorizado,
estão descritos abaixo. A solução completa ainda não está funcionando na nuvem.

## Protótipo com login manual e exportação

O responsável fez o login na janela isolada. A sessão foi salva apenas em arquivo
local criptografado com Windows DPAPI CurrentUser, ignorado pelo Git. Não houve
captura de senha, reutilização de credenciais antigas, preenchimento de login ou
MFA pelo código. Cookies, localStorage e IndexedDB são serializados em memória
pelo Playwright; sessionStorage não é copiado por este protótipo.

O navegador de login foi encerrado. Um novo navegador headless, sem perfil
persistente, abriu o relatório com a sessão restaurada. O primeiro teste não
conseguiu confirmar o carregamento devido a dois controles chamados Vendedor.
A inspeção da estrutura identificou um bookmark de navegação e um slicer com o
mesmo nome. O seletor passou a combinar o nome acessível e `.bookmarkNavigator`,
sem escolher arbitrariamente o primeiro botão e sem usar coordenadas.

Resultados confirmados:

- Acesso autenticado em um novo contexto local: aprovado.
- Exportação via Vendedor → coluna Venda → More options → Export data → Export:
  arquivo XLSX efetivamente baixado e lido com pandas/openpyxl.
- Campos presentes: Vendedor, Venda, Clientes, Ticket Médio, Gen/Sim e MP.
- Registros de venda numéricos; soma conciliada com a linha Total, tolerância 0,02.
- Rodapé de filtros presente. O período específico da coleta diária e os valores
  dos demais indicadores ainda precisam de validação no extrator definitivo.
- Arquivo temporário removido após a validação. Nenhum conteúdo corporativo ou
  valor de venda apareceu nos logs. Nenhum upload foi realizado.
- Duração medida: **14,56 segundos**, da abertura com sessão restaurada até a
  validação do export. Exclui login inicial, instalação, fila e inicialização do
  GitHub Actions. Não é estimativa medida de minutos faturados na nuvem.
- Proteção DPAPI: round-trip com dados sintéticos e rejeição de ciphertext inválido
  aprovados sob o usuário Windows que executa o navegador.
- Sete testes sintéticos do diagnóstico aprovados: moeda brasileira/número Excel,
  rejeição de não finitos, conciliação correta, logs sem registros, total
  divergente, coluna obrigatória ausente, vendedor/venda ausentes.

Fonte do protótipo: `powerbi-bridge/diagnostics/manual_probe.py`. Instruções e
dependências: `powerbi-bridge/README.md`. Testes:
`python -m unittest discover -s powerbi-bridge/diagnostics -p 'test_*.py'`.

**Limite:** DPAPI é vinculado ao usuário Windows e não é formato de sessão para
runner Linux. Nenhuma sessão foi transferida ao GitHub. É necessário definir e
validar o armazenamento seguro apropriado ao runner privado, sem registrar o
conteúdo, e verificar se a política Microsoft permite essa reutilização. O
sucesso local não comprova que a sessão funcionará em outro dispositivo/IP.

## Arquitetura existente inspecionada

- Frontend Next.js, exportação estática; API em Cloudflare Pages Functions.
- Persistência D1. Entrada da API: `functions/api/[[path]].ts`.
- Existe `POST /api/imports`, protegido por sessão do sistema ou Cloudflare Access,
  perfil administrador/gerente, origem correspondente e JSON.
- Não existe autenticação de integração por token nem a rota proposta
  `/api/integrations/powerbi/import`.
- A rota atual valida o corpo em `lib/cloud/validation.ts`, confere quantidade de
  linhas, soma, período e linhas de origem únicas. Usa SHA-256 para deduplicação e
  grava metadados, linhas e auditoria em um batch do D1.
- Importações distintas do mesmo dia podem existir; os painéis selecionam os
  snapshots conforme as regras atuais. Não somar atualizações acumuladas como se
  fossem vendas novas.

### Contrato atual a reaproveitar em fase posterior

Corpo: `id`, `importedAt` ISO, `fileName`, `fileType` (`csv`/`xlsx`), `sheetName`
opcional, `periodKind` (`day`/`month`/`range`), `reference`, `endDate` opcional,
`rowCount`, `totalSale`, `mapping`, `displayColumns`, `columns`, `records`.

Cada registro: `sourceRow`, `seller`, `sale`, `saleWasBlank`, `clients`, `ticket`,
`genSim`, `mp`, `date`, `sector`, `clientPremium`, `raw`. Campos numéricos opcionais
são nulos quando ausentes; não inventar valores. `mapping` inclui todas essas
chaves de coluna: seller, sale, clients, ticket, genSim, mp, date, sector,
clientPremium.

Limites atuais: 2.000 registros, 100 colunas, corpo de até 12 MB. `rowCount` deve
corresponder aos registros e `totalSale` à soma, com tolerância de 0,02. Resposta:
201 `{id, duplicate:false}`; reaplicação idêntica retorna `{id, duplicate:true}`;
mesmo identificador com conteúdo diferente retorna 409.

Proposta condicionada à autorização futura: rota de integração separada com token
de escopo restrito, reutilizando a validação e persistência existentes. Não remover
proteções da rota usada pelo navegador. Nenhuma alteração de API foi feita.

## Histórico dos testes da Fase 1

Resultados posteriores, incluindo período, transformação e falhas simuladas,
estão no relatório do Bloco 2 indicado acima.

| Verificação | Resultado |
| --- | --- |
| A: acesso | Anônimo exige login; acesso com sessão restaurada aprovado localmente |
| B: exportação UI e conferência de campos | XLSX baixado, campos presentes, vendas numéricas e total conciliado; período pendente |
| C: transformação do arquivo exportado | Não executado; não há exportação validada |
| D: integração em ambiente de teste | Não executado; rota de integração inexistente |
| E: workflow manual na nuvem | Não executado |
| F: execução programada | Não executado |
| G: falhas de origem/exportação/rede | Não executado para o Bridge |
| H: minutos reais e saldo da conta | 14,56 s medidos localmente; conta e consumo do runner não verificados |
| Diagnóstico: validações sintéticas | 7 testes aprovados, 0 falhas |
| Regressão do sistema existente | `node --test tests/cloud.test.mjs`: 23 aprovados, 0 falhas |

Nenhum código da aplicação, banco ou recurso Cloudflare foi alterado nesta fase.
Nenhum workflow foi ativado. As remoções anteriores do robô Cloudflare foram
preservadas. Cloudflare Browser Run não foi utilizado.

## GitHub e gratuidade

O remote existente é GitHub, mas a visibilidade privada, o plano, o saldo
compartilhado de minutos e o bloqueio de cobranças não foram confirmados. A consulta
anônima de metadados pelo navegador de pesquisa não retornou informação utilizável;
isso não comprova que o repositório seja privado. `private:true` em package.json
também não comprova a visibilidade no GitHub.

GitHub Free inclui 2.000 minutos/mês para runners padrão em repositórios privados.
Estimativas para 30 dias, apenas cenários, sem medição real:

| Frequência | Execuções/mês | 1 min/execução | 2 min/execução | 3 min/execução |
| --- | ---: | ---: | ---: | ---: |
| Uma vez por hora, 08h a 23h inclusive | 480 | 480 min | 960 min | 1.440 min |

Frequência planejada ajustada pelo responsável em 23/10/2026: uma execução por
hora, às 08h, 09h, …, 23h, inclusive, no fuso `America/Sao_Paulo` (Brasília).
São 16 execuções diárias: 480 em 30 dias ou 496 em 31 dias. Essa escolha substitui
a sugestão inicial de 30 minutos; não ativa o workflow nem aprova a fase seguinte.
Há ainda outros consumos da conta, instalações, tentativas e execuções de teste.
A gratuidade depende do tempo real e do saldo compartilhado. Antes de ativar, confirmar repositório
privado, runner Linux padrão, uso disponível e bloqueio efetivo de consumo pago.
Não habilitar larger runners, cache além da franquia ou artifacts corporativos.

Schedules podem atrasar e até perder execuções sob alta carga. Não equivalem a
um agendador com garantia de horário. Nenhum prazo de atualização foi prometido.

Fontes oficiais consultadas em 23/10/2026:

- https://docs.github.com/en/billing/concepts/product-billing/github-actions
- https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule

## Condições para continuar

Atualização de 23/10/2026: o responsável escolheu login manual inicial e autorizou
prosseguir com o teste de sessão reutilizável. A captura protegida, reutilização
local e exportação foram executadas conforme os resultados acima. Não há ainda
resultado de reutilização no GitHub Actions nem aprovação do próximo bloco.

1. A empresa deve fornecer uma forma de acesso autenticado compatível com sua
   política e com execução sem intervenção a cada sincronização. Não enviar senha
   pelo chat. Não reutilizar credenciais antigas nem contornar MFA. Uma sessão
   reutilizável pode expirar ou ser recusada em runners; não é garantia de acesso.
2. Validar o acesso no ambiente previsto. Se as políticas exigirem intervenção
   humana em cada execução, esta abordagem não atende ao requisito e deve parar.
3. Identificar visual, filtros e período, comprovar a exportação habilitada pela
   interface e conferir o arquivo sem registrar conteúdo corporativo nos logs.
4. Revisar estes resultados antes de construir o extrator definitivo. AGENTS.md
   exige “BLOCO APROVADO — PODE AVANÇAR” para mudar de bloco; essa frase não
   substitui a aprovação técnica dos testes.

Não publicar o relatório para eliminar a autenticação. Não solicitar acesso a
endpoints internos. Não desenvolver o extrator completo nem alterar o sistema
destino enquanto o acesso e a exportação não forem comprovados.

