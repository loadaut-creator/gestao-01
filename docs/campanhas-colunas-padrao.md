# Padrão de colunas por campanha

Na primeira importação manual, o administrador seleciona vendedor, valor ou quantidade e, opcionalmente, cargo/setor. Ao salvar a campanha, os nomes das colunas e essas escolhas ficam registrados somente nela. O editor mostra o padrão ao ser reaberto, permitindo alterá-lo sem importar outra planilha.

Os próximos arquivos usam o padrão salvo. Uma coluna ausente continua sinalizada como não encontrada e impede salvar o ranking até a revisão; o sistema não escolhe outra medida silenciosamente. Campanhas existentes precisam de uma nova importação manual para registrar esse padrão, pois os rankings antigos guardavam somente os nomes e valores processados.

A coleta automática recebe o mesmo mapeamento. Vendedor e medida são obrigatórios e distintos; o filtro de cargo é opcional. Sem esse filtro, considera-se a lista inteira como na importação manual. A validação do período e a reconciliação dos totais continuam obrigatórias. Ausência de colunas, total divergente e dados incompletos preservam o ranking anterior. O servidor exige a confirmação do mapeamento no resultado do robô, impedindo que uma versão antiga publique um ranking com outra medida.

Para campanhas por quantidade, o disparo automático exige um padrão definido pela importação manual. A coluna de quantidade precisa ser escolhida pelo administrador; a configuração da campanha não é convertida para reais.

Os padrões são dados JSON da própria campanha: não há nova migração D1. O agendamento das vendas diárias e os workflows não são alterados.

## Validação e publicação

105 testes Node e 20 testes Python específicos de campanhas aprovados. Next.js e TypeScript compilaram. A suíte Python completa encontrou seis erros de ambiente relacionados a dependências indisponíveis nesta sessão; o teste local contra o Power BI também não conseguiu abrir a sessão protegida. A coleta real ainda não foi validada com o padrão salvo.

O empacotamento das Functions permanece bloqueado pelos diretórios deste ambiente. Publicação pendente no site e no repositório privado do robô. O comando `node .sites-runtime/publish-campaign-mapping.mjs`, executado no PowerShell do usuário, exige a aprovação da suíte Python completa e do build antes de publicar. Também confere mudanças concorrentes no código remoto e preserva as configurações Cloudflare.
