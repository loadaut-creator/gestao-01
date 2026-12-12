# Revisão móvel das alterações recentes — 03/11/2026

Revisados os cartões de campanha, avisos de falha e ações de recuperação, formulário de edição, confirmação de exclusão, menu móvel e campo do relatório do robô na Importação BI.

Conferências visuais em larguras de 320 e 390 pixels, além de orientação horizontal 768 × 432. Os avisos foram simulados com dados fictícios em prévia local; não foram provocadas falhas nem exclusões em campanhas reais.

## Ajustes aplicados

- Orientações e botões dos avisos de falha usam 14 px no celular.
- Setas de ordenação receberam alvos de toque de 44 × 44 px.
- Título e botão de fechar o editor ficam lado a lado; a abertura respeita o cabeçalho fixo, sem esconder o título.
- Em telas de até 360 px, o avatar decorativo do cabeçalho administrativo é ocultado para separar a marca dos dados do usuário.

O campo do link e seu botão Salvar já tinham altura de 44 px, fonte de entrada de 16 px e largura dentro do painel. A confirmação de exclusão permaneceu centralizada, com rolagem interna em telas baixas. O menu móvel não apresentou cortes. Nas dimensões verificadas não houve rolagem horizontal da página; tabelas mantêm sua própria área de rolagem quando necessária.

Validação: compilação de produção e API concluídas; verificação visual e medidas dos controles no navegador. São simulações de tamanho de tela, sem teste físico em aparelhos iOS ou Android.

Publicação confirmada: `807cb158-e6fa-439e-a2c9-b304d2818bf5`. Na versão publicada, a página de campanhas não apresentou excesso de largura em 320 px, e os controles de ordenação mediram 44 × 44 px. Contagens de registros e configurações de produção permaneceram iguais durante a publicação.
