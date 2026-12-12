# Bloco 1 — Organização visual de Metas

Escopo autorizado: organizar Metas em abas, permitir recolher os demais painéis e lembrar a preferência de visualização. Nenhuma regra de cálculo, meta, venda, permissão ou configuração do robô foi alterada.

Publicado no deployment `493d17a4-0bcd-4209-bff6-6ef718723671`. A publicação confirmou preservação da configuração e das contagens dos registros comerciais.

## Organização

- **Planejamento:** meta geral do mês, dias/rateio, ajustes individuais e cards dos setores.
- **Dia a dia:** alertas e acompanhamento diário, mantendo a data compartilhada.
- **Histórico e resumo:** histórico por período, correção administrativa de hoje e resumo mensal.

Há um seletor de mês comum no topo. O seletor do resumo também continua sincronizado com o mês da página. As áreas inativas permanecem montadas, mas ocultas e fora da navegação por teclado, para preservar filtros e campos em edição durante a troca de aba. Nenhum formulário é enviado automaticamente ao alternar ou recolher.

Os painéis de meta geral, distribuição, ajustes individuais, setores, alertas, acompanhamento, histórico e resumo têm recolhimento independente. Os títulos continuam visíveis. Atalhos dos alertas abrem a aba e expandem o painel correto, inclusive se o endereço já estava com o mesmo fragmento. O foco é direcionado ao título de destino. A navegação das abas usa o componente acessível já disponível no projeto.

## Preferências

`lib/goals/layout.ts` valida uma preferência versão 1 contendo somente a aba e os estados dos painéis. As chaves são separadas por modo e identidade autenticada; o armazenamento é local ao navegador/origem. Não há gravação de linhas de vendas, senhas, tokens ou valores de formulário nessa preferência. O estado não é sincronizado entre aparelhos.

A preferência é carregada antes da gravação inicial, evitando sobrescrever a escolha salva com o padrão durante a montagem. Conteúdo inválido, versão desconhecida e campos não reconhecidos recebem tratamento seguro. Um navegador que bloqueia o armazenamento mantém a interface utilizável e informa que não foi possível guardar a preferência.

“Restaurar visualização” volta à aba Planejamento, abre os painéis principais e recolhe o ajuste individual por data. Não modifica o mês selecionado nem dados comerciais. Filtros permanecem durante a troca de abas, mas não são persistidos após recarregar a página; a preferência salva é apenas visual.

## Validação

69 testes aprovados, incluindo validação de preferências, isolamento por identidade/modo e resolução dos atalhos sem modificar as outras preferências. Build de produção, TypeScript e Functions aprovados.

Na interface publicada foram verificados: uma única aba visível por vez, filtro preservado entre abas, modo de edição preservado sem envio de formulário, painel recolhido preservado após recarregar, aba lembrada após recarregar, atalho que reexpande o painel inclusive no mesmo fragmento, link direto ao histórico recolhido, teclado Home/ArrowRight e restauração da visualização inicial. Em 390 px, a largura do corpo permaneceu igual à largura disponível; abas têm rolagem própria quando necessária. Preferências de teste foram restauradas ao padrão ao concluir. Captura local em `.sites-runtime/bloco-01-metas-abas.png` (diretório ignorado).
