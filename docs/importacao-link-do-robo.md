# Link da venda diária

Na tela Importação BI, o administrador pode editar **Link do Power BI da venda diária** no painel **Relatório do robô** e confirmar em **Salvar link**. A alteração é persistente por loja, auditada e protegida contra gravações concorrentes. As importações manuais continuam disponíveis.

O botão Salvar link permanece disponível quando há endereço preenchido, inclusive para confirmar novamente o endereço atual. Durante a gravação ele exibe Salvando; após a resposta do servidor aparece a confirmação. O botão usa o destaque azul do sistema.

O endereço é restrito a relatórios HTTPS em app.powerbi.com. O campo não aceita credenciais no endereço e não recebe usuário ou senha. Consulta e alteração pela interface exigem administrador. O robô lê o endereço pela rota de controle HTTPS já autenticada; o token de integração nunca vai ao navegador.

O coletor consulta a origem salva antes de abrir o relatório, preservando os seletores e as validações de data, atualização e dados existentes. Um relatório de estrutura diferente pode precisar de ajuste no coletor. Se a consulta de controle falhar, o robô interrompe a coleta. Antes da primeira configuração, mantém o endereço privado anteriormente configurado. A alteração vale para a próxima coleta; não reinicia uma execução em andamento nem dispara uma coleta por si só.

Migração necessária: `0009_powerbi_source.sql`. Publicar o endpoint antes de atualizar o código do robô. Os horários e workflows permanecem os mesmos.

Validação: testes de autenticação, origem, URL, revisão, auditoria e rollback no servidor; testes do robô para substituição de URL, preservação do perfil, pausa e falha de rede sem retorno silencioso à origem antiga.

## Conferência de 03/11/2026

- 83 testes do sistema e 71 testes Python aprovados; compilação de produção e API concluídas.
- Migração aplicada sem alterar tabelas comerciais. O endereço anterior foi salvo pelo novo formulário e permaneceu após recarregar a página.
- Robô publicado no repositório privado, sem alterar workflows, horários ou credenciais.
- Execução de validação na nuvem `41725208374`: `dry_run_passed`, 24,18 segundos de coleta, sem envio de vendas.
- Versão final do site: `c9f98d88-79b7-4a74-8d7a-106361812c42`; configurações e contagens de registros comerciais preservadas.
