# Atualizar ranking pelo Power BI

## Implementação

O campo existente `powerBiUrl` continua sendo salvo por campanha. Cada cartão administrativo tem **Atualizar**, com consulta do andamento. Colaboradores não recebem o link do relatório nem podem iniciar a coleta. A planilha manual continua disponível.

Fluxo: administrador solicita → servidor registra uma solicitação → servidor dispara `campaign.yml` no repositório privado → robô obtém o link pelo endpoint autenticado → exporta pela interface → valida → servidor confirma ranking e recibo na mesma transação → cartão recarrega o ranking.

O GitHub recebe somente o identificador da solicitação no disparo, não o link ou os vendedores. O token de disparo nunca é devolvido ao navegador. Nenhum dado corporativo é armazenado como artifact. O export temporário é apagado ao terminar.

## Perfil validado

Relatório CIMED, matriz **Cargo | Vendedor | Filial**, colunas **Vendedor**, **Filial Ds e Num**, **Venda**. Abrir o período da campanha, expandir a hierarquia e escolher **Dados com layout atual**. A exportação resumida observada trouxe apenas os filtros e é rejeitada.

O leitor soma as filiais de cada vendedor sem adicionar os subtotais novamente; reconcilia o resultado com o total do cargo. Não cadastra vendedores na Equipe. Campos ausentes, exportação vazia, truncamento, totais incompatíveis ou saldos individuais negativos impedem publicação. Valores de ponto flutuante são conciliados com tolerância de dois centavos. O perfil ainda não foi validado para quantidade ou outros desenhos de relatório.

## Configuração e manutenção

1. Aplicar `migrations/0007_campaign_sync.sql` ao D1 existente.
2. Publicar os arquivos do robô e `campaign.yml` no repositório **privado** existente.
3. Criar um token GitHub de acesso restrito: somente esse repositório, permissão **Actions: write**, validade limitada. Guardar exclusivamente no segredo de servidor Pages `POWERBI_CAMPAIGN_DISPATCH_TOKEN`. Não usar o token pessoal abrangente do computador, nem salvar tokens no código/chat.
4. Configurar `POWERBI_CAMPAIGNS_ENABLED=1` no servidor e `BRIDGE_CAMPAIGNS_ENABLED=1` no repositório. Foram ativados após a autorização e a configuração do acesso restrito. A permissão permite que o clique inicie uma execução, sem depender da coleta horária de vendas.
5. Renovar a sessão Microsoft pelo fluxo manual protegido já existente. O robô de campanhas reutiliza os mesmos Secrets de sessão; não armazena senha e não altera o link da venda diária.
6. Fazer uma coleta real pelo cartão e confirmar o recibo, o setor, o período, as linhas e a ordenação. Verificar consumo e bloqueio de gastos adicionais antes de ativar uso regular.

Sem essas configurações, o botão informa que a integração aguarda configuração e fica desabilitado. A ativação real de 29/10 está registrada abaixo.

## Proteções

- Apenas administrador solicita; sessão e mesma origem verificadas pelo roteador.
- Integração servidor–robô exige HTTPS, host exato e credencial existente; requisição de navegador com Origin é rejeitada.
- Destino GitHub e workflow fixos; URL do BI limitada a relatórios `https://app.powerbi.com/groups/`.
- Uma coleta de campanhas ativa por loja; intervalo mínimo de um minuto entre pedidos e expiração de quinze minutos.
- Concorrência do workflow compartilhada com vendas diárias, sem cancelamento de execução em andamento; limite de cinco minutos.
- Pausa do robô também impede confirmação, inclusive durante transação.
- Edição da campanha após o pedido exige nova solicitação. Revisões impedem sobrescrita por edição concorrente.
- Ranking, recibo, revisão e auditoria são atômicos. Repetição com o mesmo conteúdo confirma sem duplicar; conteúdo diferente com a mesma solicitação é rejeitado.
- Falhas preservam ranking anterior, arte, datas, premiação e vendas diárias.

## Verificação neste bloco

Exportação autorizada pela interface e leitura real dos três setores: aprovadas. Testes sintéticos cobrem totalizações, filiais, setores, arquivo incompleto, URLs indevidas, autenticação, pausa, disparo recusado, duplicação, transação e edição concorrente.

Disparo pelo site e coleta completa em GitHub Actions foram posteriormente verificados nas duas campanhas CIMED. Não há garantia de sessão Microsoft permanente nem contratação de plano ou serviço.

## Entrega de 29/10/2026

- 74 testes do sistema/integração e 56 do robô aprovados. Build de produção, TypeScript e Functions aprovados.
- Migração 0007 aplicada ao D1 sem alterar documentos ou vendas.
- Coletor publicado no repositório privado, commit `7f3bb2d0ef888e4a15f3ab0b78fdec2f5ea5bdbe`; nova variável `BRIDGE_CAMPAIGNS_ENABLED=0`. Variáveis e cron de vendas existentes preservados.
- Site publicado no deployment `8f41a766-944e-48ba-a6e4-e326f4138f6c`, com configurações e contagens de negócio preservadas pelo verificador.
- Campo e cartões verificados no navegador, inclusive largura de celular. Link autorizado salvo nas duas campanhas CIMED existentes, mantendo seus rankings e datas.
- A captura da interface mostra o botão desabilitado com a mensagem de configuração pendente. **Não houve coleta do ranking pelo GitHub nem substituição dos rankings publicados neste bloco.**
- Consumo e bloqueio de cobrança não foram novamente verificados: necessários antes de ativar o disparo. Não foi ampliado nenhum plano nem copiado o token abrangente do computador para o servidor.

## Ativação concluída em 29/10/2026, Brasília

- Responsável autorizou criar e guardar o acesso restrito. GitHub exigiu confirmação por e-mail, concluída pelo próprio usuário.
- Token limitado ao repositório privado `powerbi-bridge`: Actions com leitura/escrita e Metadata com leitura obrigatória, nenhuma permissão de conta. Validade até **28/11/2026**; renovar antes dessa data para manter o botão disponível. Guardado somente como segredo de produção na Cloudflare. Transporte local cifrado por RSA-OAEP; chave privada protegida por DPAPI; arquivos de transporte removidos após a instalação.
- Sessão Microsoft renovada manualmente em Edge separado. Reabertura em contexto novo aprovada; sessão completa enviada aos Secrets existentes, sem alterar o link de vendas diárias.
- Teste local de exportação automática CIMED aprovado em 16,2 segundos, sem upload nesse ensaio. Conferência do período usa o rodapé do arquivo além dos controles visíveis do relatório.
- GitHub Free: painel mostrou gasto líquido Actions US$ 0, uso incluído de computação US$ 0,80 de US$ 12,00 e armazenamento 0 GB de 0,5 GB antes dos testes finais. Orçamento adicional Actions US$ 0 com **Usage blocked**, sem alterações. São valores observados naquele momento, não uma promessa de consumo futuro.
- Primeiro disparo revelou incompatibilidade de `redirect: 'error'` no runtime Workers. Corrigido para `manual`, que não segue redirecionamentos nem encaminha a credencial a outro destino. O diagnóstico registra somente código de erro ou status HTTP, sem corpo da resposta. [Referência oficial](https://developers.cloudflare.com/workers/runtime-apis/request/).
- **Balcão:** clique real no site → execução [40977693227](https://github.com/loadaut-creator/powerbi-bridge/actions/runs/40977693227) → `success` / `upload_confirmed`; job completo 46 s, coleta/envio 26,57 s; recibo confirmado às 21h08min32s.
- **Perfumaria:** clique real no site → execução [40977823662](https://github.com/loadaut-creator/powerbi-bridge/actions/runs/40977823662) → `success` / `upload_confirmed`; job completo 59 s, etapa de coleta/envio 36 s; recibo confirmado às 21h09min55s.
- Ambas as execuções sem artifacts. Cartões recarregaram os rankings automaticamente após o recibo, e a tela Rankings mostrou os dois setores atualizados no painel CIMED.
- 74 testes do sistema/integração e 57 do robô aprovados; build, TypeScript e Functions aprovados. Commit do coletor `7bfdbad7d59e78c2eec9ed0fd67f61178adfaa4f`. Deployment final do site `c326c5a8-2cce-4a4a-8853-1bf90311afaf`.
- `BRIDGE_CAMPAIGNS_ENABLED=1`; pausa, envio e agendamento de vendas diárias preservados. Campanhas não receberam cron novo: a coleta é iniciada pelo botão Atualizar.
# Ajuste de perfil MP — 30/10/2026

O perfil MP abre a visão de vendedores pelo controle visível `Vendedor`, quando o link inicia no resumo `Grupo MP`. A hierarquia é expandida somente até Cargo → Vendedor → Filial, sem o nível adicional de produtos. O arquivo usa as colunas `Cargo`, `Vendedor`, `Filial` e `Venda`; outros indicadores não substituem Venda.

Conforme solicitado pelo administrador, vendedores com saldo líquido negativo são excluídos do ranking depois de reconciliar o arquivo completo com os subtotais. O saldo não é transformado em zero. Exportações incompletas, períodos diferentes e arquivos sem vendedores válidos continuam bloqueados.
