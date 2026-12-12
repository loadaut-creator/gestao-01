# Power BI Bridge — integração no sistema Cloudflare

Histórico do Bloco 3, validado em 23/10/2026. A integração foi posteriormente ativada no Bloco 5: recebimento de 23/10 e, depois, envio do próprio dia pela origem diária correta confirmados. Token protegido provisionado, somente hash no servidor. Agendamento 08h–23h habilitado. Estado atualizado em `powerbi-bridge/DAILY-SOURCE-REPORT.md`; as seções abaixo documentam também o estado anterior à ativação.

## Arquitetura e alterações

- Rota: `POST https://muralindiana.online/api/integrations/powerbi/import`.
- Implementação isolada em `lib/cloud/powerbi-import.ts`, chamada somente para
  esse caminho pelo Pages Functions existente.
- Reutiliza `importSchema` e as tabelas `imports`, `sales_rows` e `audit_log`.
- Migração `migrations/0003_powerbi_bridge.sql` adiciona somente `powerbi_sync`
  e seu trigger de ordenação. A chave estrangeira remove o cursor técnico quando
  a importação correspondente é excluída pelo administrador.
- Não altera login, funções da Equipe, campanhas, metas, filtros ou navegação.
- A rota manual `POST /api/imports` mantém sessão, perfil e proteção de origem.

## Configuração de servidor

As variáveis ficam no ambiente **Production** do projeto Pages `gestao-01`,
nunca em variáveis `NEXT_PUBLIC_*`, arquivos públicos ou código do navegador:

| Variável | Finalidade |
| --- | --- |
| `POWERBI_BRIDGE_ENABLED` | `1` habilita; ausente ou `0` bloqueia com 503 |
| `POWERBI_IMPORT_HOST` | Host exato: `muralindiana.online` |
| `POWERBI_IMPORT_TOKEN_SHA256` | Secret: SHA-256 hexadecimal de um token exclusivo aleatório |
| `STORE_ID` | Loja já configurada no servidor; o cliente não escolhe a loja |
| `CLOUD_ENABLED` | Mantém o modo de nuvem existente |

O token deve conter pelo menos 32 bytes aleatórios, codificados em base64url sem
padding (43 caracteres). Somente o hash fica na Cloudflare. O token original será
provisionado diretamente no Secret `POWERBI_IMPORT_TOKEN` do repositório privado
do Bridge, sem passar pelo chat ou por arquivo versionado. Essa configuração e
a ativação ainda dependem do bloco de execução na nuvem.

No cliente: `POWERBI_IMPORT_URL` recebe a URL da rota, `POWERBI_DESTINATION_HOST`
recebe `muralindiana.online`, `BRIDGE_UPLOAD_ENABLED=1` e a opção `--upload` são
necessários. A sessão Microsoft é usada exclusivamente na origem e não é enviada
ao sistema Cloudflare.

Mudanças de variáveis no Pages exigem nova implantação para afetar a versão
servida. Para suspender o recebimento, configure `POWERBI_BRIDGE_ENABLED=0` e
publique novamente; para revogar a credencial, remova/rotacione o hash. O próximo
bloco também deverá permitir desativar o agendamento antes de iniciar o navegador.

## Autenticação e escopo

- HTTPS, host exato e `Authorization: Bearer <token>`.
- Comparação do hash com a operação nativa de tempo constante do Workers.
- Não aceita `Origin` de navegador. Não habilita CORS.
- Não utiliza cookies de administrador ou credenciais Microsoft.
- O token permite apenas importar vendas diárias. Não concede consulta às vendas,
  cadastro de colaboradores, alteração de metas, exclusão ou administração.
- Sem habilitação/configuração, a rota recusa o recebimento. Token inválido
  retorna 401; ele não vira um usuário do sistema nas demais rotas.

## Contrato e validações

JSON conforme `lib/cloud/validation.ts`; `Idempotency-Key` deve corresponder ao
`id`, no formato `powerbi-<64 caracteres hexadecimais>` gerado pelo extrator.
Limites: 12 MB de corpo e até 2.000 registros, além dos limites do schema.
Esse é o limite lógico; desempenho no volume máximo não foi medido no plano Free.

Recebe somente `periodKind: day`, referência do próprio dia em
`America/Sao_Paulo`, sem `endDate`. O horário de captura `importedAt` deve estar no
mesmo dia de referência e a no máximo 15 minutos no passado ou um minuto no
futuro, tolerando pequeno desvio de relógio. Coletas históricas devem continuar
em dry-run; não há bypass de datas em produção para testes.

Valida total, quantidade e números pelo schema, mapeamento de campos,
vendedores/colunas repetidos, datas de registros e porcentagem de cliente premium.
Exige os seis campos do relatório validado. Lote com todas as vendas vazias,
linhas de total como vendedores ou venda vazia com valor diferente de zero é
rejeitado. Não substitui erro por dados parciais.

Respostas:

| HTTP | Significado |
| --- | --- |
| 201 | Snapshot novo gravado e confirmado |
| 200 | Conteúdo já existente, recebido sem duplicar os registros |
| 400/413/415 | Período, corpo, tamanho ou formato inválido |
| 401/403 | Credencial, destino ou origem não permitida |
| 405 | Método diferente de POST |
| 409 | Chave com conteúdo divergente ou captura ultrapassada |
| 503 | Integração desativada, configuração ausente ou persistência não confirmada |

Recebimento confirmado inclui:

```json
{"id":"ID recebido","storedId":"ID físico armazenado","duplicate":false,"receivedAt":"horário UTC do servidor"}
```

`id` sempre confirma o pedido recebido. `storedId` pode ser diferente quando o
mesmo conteúdo já tinha sido importado com outra chave. O cliente não considera
somente o status HTTP como confirmação.

## Atomicidade, ordem e datas

O batch do D1 grava snapshot/linhas, cursor e auditoria na mesma transação. Falha
em uma etapa desfaz todas as etapas do lote. O trigger recusa capturas mais
antigas ou iguais durante uma corrida; uma repetição exata já confirmada recebe
a confirmação anterior, sem inserir linhas ou auditoria novamente.

Cada captura nova atualiza o cursor e registra `integration:powerbi` na auditoria
com a data real de recebimento no servidor. O horário de captura validado ordena
os snapshots nos painéis. Isso também permite que uma correção retorne a um
conteúdo anterior sem manter no painel um valor ultrapassado e sem duplicar os
vendedores. Uma requisição antiga não consegue promover esse conteúdo novamente.

Não são armazenados tokens ou nomes de vendedores na auditoria técnica. Não há
logs de body, Authorization, sessão ou texto bruto de erros do banco.

Os dados recebidos ficam nas mesmas tabelas já lidas pela aplicação. Uma página
que permaneça aberta pode precisar ser atualizada para reler as importações; o
mecanismo de atualização da interface não foi modificado neste bloco.

## Teste isolado executado

O cliente Python enviou dados fictícios por HTTPS para uma implantação temporária
`powerbi-bridge-test-*.gestao-01.pages.dev`, vinculada a um D1 novo, diferente da
produção. A configuração da produção foi comparada antes/depois e preservada.

Foram comprovados recebimento, persistência, deduplicação e rejeições de token,
total inválido, captura antiga, conflito de chave, Origin e tentativa de consulta.
O banco continha dois snapshots, quatro linhas fictícias, duas auditorias e um
cursor, exatamente como esperado. Implantação e banco temporários foram removidos
e o ambiente Preview foi restaurado.

O cliente reproduzível está em `powerbi-bridge/tests/http_integration_probe.py`.
Só pode ser executado explicitamente em preview descartável com banco isolado;
não integra a descoberta normal dos testes e não pode ser usado em produção.
Relatório detalhado: `powerbi-bridge/INTEGRATION-TEST-REPORT.md`.

## Estado de produção após publicação

- Implantação: `6baeda9a-be82-49d1-9433-f6f696978d77`.
- `GET /api/integrations/powerbi/import`: **503**, integração desativada.
- `GET /api/imports` sem sessão: **401**, dados protegidos.
- `GET /api/session`: **200**; `GET /campanhas/`: **200**.
- Quantidades existentes de importações, linhas, equipe e campanhas preservadas.
- Migração técnica aplicada e chave estrangeira confirmada; nenhum dado fictício
  ou venda real enviado pelo Bridge à produção.
- Configuração da produção preservada, sem novo plano ou recurso pago.

## Pendências para ativação

Repositório privado do Bridge, provisionamento seguro do token e da sessão,
compatibilidade da sessão com runner Linux, workflow manual e agendado,
notificações de falha e medição de consumo/cota gratuita. O dia 23/10 estava sem
valores de venda na origem no teste do bloco anterior; esse bloqueio não foi
substituído por um dia diferente nem por vendas zeradas.

Fontes oficiais: [transações em batch do D1](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch),
[bindings por ambiente do Pages](https://developers.cloudflare.com/pages/functions/bindings/#d1-databases),
[limites e preços do D1](https://developers.cloudflare.com/d1/platform/pricing/).
