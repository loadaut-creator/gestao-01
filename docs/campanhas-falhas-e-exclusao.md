# Campanhas: diagnóstico e exclusão

Cada falha da coleta aparece automaticamente no cartão da campanha com alerta acessível, descrição e ações para revisar a campanha, abrir o relatório, importar uma planilha ou consultar a integração. A atualização continua disponível para nova tentativa. Os avisos diferenciam login, exportação, tempo excedido, período, colunas, setor, lista vazia e divergência de totais. Falhas antigas ou desconhecidas apresentam instruções gerais sem inventar uma causa. O aviso é atualizado durante a coleta e ao voltar à janela; não depende de contato com o assistente.

O robô envia somente códigos permitidos, sem relatórios, nomes de vendedores, credenciais ou mensagens livres no diagnóstico. O histórico retorna o último resultado de cada campanha para não esconder um erro por causa do volume de coletas das demais campanhas.

## CIMED em Todos os setores

A exportação apresentou subtotais de vendedor que não fechavam com o detalhamento por filial em três grupos de linhas. A leitura anterior usava as filiais e bloqueava a reconciliação. O coletor agora usa o subtotal de vendedor do próprio BI quando disponível, sem somá-lo novamente às filiais. Quando não existe subtotal de vendedor, usa as linhas detalhadas. A lista resultante precisa reconciliar com o subtotal de cada cargo selecionado. Linhas anônimas participam da conferência, mas não são atribuídas ao vendedor anterior nem recebem nomes inventados. Total geral não é vendedor. Saldos negativos são excluídos depois da reconciliação, conforme preferência do administrador.

## Excluir campanha

Administradores têm uma lixeira no topo de cada cartão. O diálogo identifica a campanha, explica a remoção de seu ranking e exige digitar seu nome antes da exclusão. Cancelar não grava nada. Gerentes e colaboradores não recebem esse botão; o endpoint DELETE também exige administrador, origem válida e revisão atual.

A exclusão remove somente a campanha escolhida e encerra coletas pendentes dela. Uma coleta em andamento não pode recriá-la. Registra auditoria e usa transação: falhas ou revisão desatualizada não deixam exclusão parcial. Vendas diárias e outras campanhas são preservadas. Nenhuma campanha real foi excluída durante os testes.

Validação inicial: 87 testes do sistema e 73 do robô aprovados, incluindo reconciliação, dados incompletos, diagnósticos, revisão, exclusão isolada e rollback. A exportação real da CIMED passou na conferência local com 4.689 nomes em Todos os setores, sem envio durante esse teste.

Após publicação, a atualização pelo botão do site foi confirmada em nuvem: execução `41729907340`, commit privado `fb80aa27e58878965e578ad9cce083db01b200c2`, resultado `upload_confirmed`, 19,70 segundos de coleta. O servidor confirmou 4.692 vendedores às 19:20 de 03/11/2026 (Brasília). A diferença de quantidade em relação ao ensaio local reflete a exportação mais recente. Não foram alterados o setor escolhido pelo usuário, o período da campanha, os horários de automação ou as credenciais.
