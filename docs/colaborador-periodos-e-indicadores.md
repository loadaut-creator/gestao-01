# Consulta do colaborador

O seletor agrupa importações pela identidade do período (tipo, referência e término, quando aplicável). Exibe somente a versão com importedAt mais recente, com desempate por ID. A escolha guarda a identidade do período, portanto uma atualização do mesmo dia troca o snapshot exibido sem prender o colaborador a uma parcial antiga. Parciais não são somadas.

O servidor escolhe a última versão antes de restringir os vendedores ao colaborador. Se o colaborador estiver ausente na última versão, uma versão anterior não é recuperada para preencher artificialmente seu resultado. O histórico completo continua disponível ao administrador.

O painel de metas diárias exibe todos os indicadores com meta individual positiva definida: meta, realizado, diferença e atingimento. Valores monetários usam reais, Clientes usa quantidade e Cliente premium usa percentual, com diferença em pontos percentuais. Dados ausentes não são convertidos em zero nem apresentados como meta atingida.

Metas registradas na fotografia do dia têm prioridade. Indicadores ainda sem meta registrada admitem referência provisória calculada a partir das metas atuais do setor somente para o dia de hoje, com identificação visível em cada cartão. Fotografias anteriores não são alteradas. O servidor fornece exclusivamente os valores individuais ao colaborador, sem liberar metas ou vendas de outras pessoas. Históricos sem meta registrada não usam a configuração atual como se fosse antiga.

Verificação: 94 testes Node aprovados; testes específicos cobrem seleção estável, ausência do colaborador na versão mais recente, períodos distintos, todos os indicadores, diferenças, zero atingido e ausência de coleta. A mudança não apaga importações e não exige migração.
