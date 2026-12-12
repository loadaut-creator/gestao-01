# EMS & CULTURELLE — diagnóstico do formato

O arquivo de referência fornecido usa `cargo`, `Vendedor`, `Valor Vlr Geral` e `Venda Un`. Não possui coluna de filial. O coletor anterior reconhecia as matrizes Cargo/Vendedor/Filial e a medida `Venda`; portanto, esse arquivo não era compatível com o perfil existente.

Foi implementado um perfil de leitura para o formato plano. O valor monetário vem exclusivamente de `Valor Vlr Geral`; `Venda Un` não compõe o ranking em reais. Subtotais do cargo são reconciliados antes de gerar a classificação, e total geral não é contado como vendedor. Um setor sem detalhamento suficiente continua bloqueado.

O filtro exportado pode usar datas com hífen e as expressões “em ou posterior a” e “é anterior a”. A verificação aceita essa escrita, mantendo início inclusivo e fim exclusivo. Períodos incorretos ou operadores incompatíveis continuam recusados.

A planilha real passou na leitura, na reconciliação do Balcão e na verificação do período de 01/10/2026 a 30/11/2026. A regressão local passou com 68 testes sintéticos.

## Navegação e validação online

Após autorização explícita da empresa, foi constatado que o relatório abre no resumo por região e exige o link visível **Vendedor** para mostrar a matriz correta. O coletor agora segue esse controle, preservando o suporte ao marcador do perfil MP anterior. A mesma diferença de navegação causava falhas na MP.

A correção foi publicada somente no repositório privado do robô, mantendo os workflows, horários e credenciais existentes. MP e CIMED Perfumaria foram acionadas pelo botão do site e tiveram execução bem-sucedida em nuvem e confirmação de persistência no servidor em 03/11/2026. Não foram usados endpoints internos do Power BI nem alteradas suas permissões. Não há credenciais ou dados individuais neste documento ou nos testes.

## Pendência de origem da EMS

A execução técnica da EMS exportou e transmitiu dados, mas a conferência posterior com o arquivo de referência detectou seleção incorreta: o link cadastrado abre **EMS – Genéricos**, com 358 produtos no filtro exportado; a planilha fornecida usa 29 produtos. O produto de referência pesquisado não foi encontrado no seletor desse relatório. Portanto, essa execução não comprova a atualização correta da campanha EMS & CULTURELLE.

O ranking de referência foi restaurado pela importação normal da planilha, com correspondência explícita de vendedor, valor monetário e cargo. A publicação da restauração foi confirmada pela interface. Foi solicitado o link exato usado para gerar a planilha. A retirada temporária do link incorreto foi bloqueada pela revisão automática por exigir autorização específica; o link permanece cadastrado. Não considerar a EMS concluída nem executar nova coleta nesse link antes de corrigir e conferir a seleção de produtos.
