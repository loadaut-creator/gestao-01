# Acesso do robô no painel

Em **Configurações → Power BI Bridge → Acesso do robô ao Power BI**, somente o administrador pode informar o e-mail e a senha autorizados pela empresa. Salvar não confirma que a Microsoft aceitou o login: a confirmação aparece somente depois de uma tentativa do coletor.

O robô tenta primeiro a sessão autenticada já existente. Quando a origem exige novo login, solicita o acesso salvo ao servidor e preenche exclusivamente a interface HTTPS de login da Microsoft. Senha incorreta, MFA, CAPTCHA, federação externa, consentimento ou formulário desconhecido interrompem essa tentativa. Não há API oficial do Power BI, endpoint de token, desativação de MFA nem tentativa de contornar controles de acesso.

## Proteção e acesso

- Campos vazios no carregamento; senha oculta por padrão e apagada da tela após salvar. Não há persistência no armazenamento do navegador.
- O banco guarda usuário e senha juntos sob **AES-256-GCM**, com nonce novo por gravação e autenticação vinculada à loja. A chave fica exclusivamente em um segredo de produção Cloudflare, separado do banco, do token de integração e do repositório.
- O GET administrativo devolve somente configuração, versão, horários e resultado. Nunca devolve o usuário ou a senha salvos. Gerentes, colaboradores e visitantes não podem acessar esse gerenciamento.
- As alterações exigem sessão administrativa, mesma origem, JSON, versão e auditoria sem credenciais. Duas gravações concorrentes não podem sobrescrever uma à outra silenciosamente.
- O acesso em claro é transmitido somente por HTTPS ao executor autenticado, com host e token de integração existentes. Origin de navegador é rejeitado. O executor não salva essas informações como arquivo, cache, artifact, screenshot ou log.
- Não se usam informações enviadas anteriormente no chat. É necessário que o responsável preencha o painel.
- Remover acesso limpa o conteúdo cifrado; não encerra uma sessão Microsoft que já esteja autenticada. Revogar a sessão na Microsoft é uma operação separada.

## Tentativas e limites

Há no máximo uma tentativa simultânea por loja e intervalo de trinta minutos entre tentativas. Se a Microsoft recusar o acesso ou pedir verificação, novas tentativas ficam bloqueadas até o administrador revisar e salvar o acesso novamente. Uma tentativa já iniciada termina em até cinco minutos pelo limite do workflow. A pausa da integração impede a obtenção de novas credenciais e o recebimento de dados.

A forma manual de renovar a sessão continua disponível quando a Microsoft exige intervenção. Salvar usuário e senha não garante login permanente ou dispensa de MFA. O robô só informa login concluído depois que o relatório volta a ficar acessível; os dados continuam passando pelas validações e confirmações de recebimento existentes.

## Implementação

- `migrations/0008_powerbi_credentials.sql`: conteúdo cifrado, revisão e estado limitado da tentativa; nenhuma coluna para credencial em claro.
- `lib/cloud/powerbi-credentials.ts`: gerenciamento administrativo e entrega autenticada ao executor. As credenciais ficam fora de `documents`, `state` e do backup exportado pela aplicação.
- `components/cloud/powerbi-credentials.tsx`: formulário exclusivo de administradores, senha digitada opcionalmente visível e ausência de recuperação da senha salva.
- `powerbi-bridge/src/credential_login.py`: tentativa pela interface, origem restrita, encerramento em verificação e ocultação de erros que possam conter valores dos campos.
- Vendas diárias e campanhas usam o mesmo fluxo opcional. O agendamento e as permissões do GitHub existentes não mudam.

## Testes

79 testes do sistema/integração e 63 do robô aprovados com dados fictícios. Incluem cifragem, descriptografia somente pelo executor, ausência de senha nos retornos administrativos e na auditoria, origem, pausa, revisão, remoção, chave incorreta, limite de tentativas, bloqueio após MFA/senha incorreta, fluxo da interface simulado, origem Microsoft falsa e erros sem dados sensíveis.

O login com as credenciais reais depende do preenchimento pelo responsável no painel. Nenhuma senha real foi preenchida ou reutilizada pelo agente neste bloco. Não foram contratados serviços ou alterados planos.

## Publicação em 29/10/2026

Migração 0008 aplicada, chave AES criada somente como segredo de produção e configurações existentes preservadas. Deployment final `6be49e62-52c9-43b8-b4d2-a41d05caa58e`; coletor privado no commit `727877c744464f95ff20f1d78523e329a2bb58ef`, sem alterações de workflows ou horários.

Área administrativa real conferida com campos vazios, senha oculta e salvamento disponível após preenchimento. Identificadores específicos e `autocomplete="new-password"` evitam confundir o acesso do site com o do Power BI. Largura de celular conferida sem rolagem lateral. Nenhum acesso fictício foi salvo em produção para testar login.

Teste local com sessão já válida: exportação CIMED aprovada em 14,3 s, sem busca de credenciais ou upload nesse ensaio. O login com usuário/senha foi testado com interface e rede simuladas; permanece necessária a confirmação com os dados reais preenchidos pelo responsável.
