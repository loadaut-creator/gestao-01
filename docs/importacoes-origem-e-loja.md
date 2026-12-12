# Origem das importações e conferência da loja

O link do relatório de vendas diárias fica em Configurações e é usado pelo robô. A importação manual por período e seu link foram retirados da interface. Arquivos antigos continuam identificados no histórico até a limpeza autorizada dos dados correspondentes. Os links de campanha existentes continuam disponíveis.

O relatório diário exige HTTPS, host app.powerbi.com e formato de relatório, sem credenciais. A migração `0015_remove_period_source.sql` elimina a antiga configuração de link por período.

## Venda diária de outra conta

O diagnóstico detectou que a sessão protegida usada pelo robô estava em uma conta diferente da conta da loja mostrada no navegador do responsável. A exportação abriu corretamente, mas não correspondia à equipe cadastrada. Por isso o painel filtrado podia mostrar apenas um canal selecionado em Outros.

O controle autenticado agora informa a identificação esperada da conta, mantida na configuração protegida do servidor. O robô confere esse texto no menu visível de conta do Power BI antes de exportar. Não usa endpoints internos. Uma sessão incompatível pode ser descartada somente no contexto temporário daquela execução, com uma tentativa limitada pelo acesso já salvo. MFA, acesso recusado ou falta de confirmação interrompem a coleta.

O recebimento também bloqueia uma exportação automática sem nenhum vínculo com a equipe ativa da loja, quando essa equipe já está cadastrada. Não altera as importações manuais nem seleciona nomes adicionais em Outros. O diagnóstico usa código controlado e preserva as vendas anteriores.

As telas abertas consultam novamente as importações ao retornar à janela e a cada minuto enquanto visíveis, para mostrar coletas recebidas de outro dispositivo ou pelo robô.

Validação: 89 testes do sistema e 76 do robô aprovados, além de compilação de produção. O teste em nuvem da nova proteção parou em autenticação necessária, sem enviar vendas. A renovação correta da sessão e uma coleta com recebimento confirmado continuam necessárias antes de declarar a automação diária corrigida de ponta a ponta.
