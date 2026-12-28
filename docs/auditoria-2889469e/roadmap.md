# Plano de correção e validação

[Implementação, evidências e limites da validação](implementacao.md)

[Voltar ao parecer](README.md) · [Proposta de arquitetura](arquitetura.md) · [Laboratório](ensaios.md)

A sequência abaixo é uma recomendação de implementação. Os números de desempenho são metas iniciais de laboratório, sujeitos a revisão pela linha de base de produção. Não houve mudança em tráfego, permissões, campanhas ou distribuição das contas.

## Primeira entrega · Impedir os efeitos incorretos

| Passo | Recorte implementável | Teste que libera a entrega |
|---|---|---|
| 0. Restaurar uma referência confiável | Remover o registro canônico duplicado de `UnreadDot`. Separar checagem de lint e formatação. Transformar as intercalações do laboratório em testes que exijam o resultado correto. | Catálogo e suíte completos verdes. Os novos testes falham antes das respectivas correções. A CI não modifica a árvore silenciosamente. |
| 1. Corrigir a admissão de e-mail | No módulo de campanhas, admitir um destinatário por vez com base no endereço, status de campanha e supressão atuais. Gravar a decisão individual numa transação curta, com motivo quando pulado. Preservar a chave de repetição do efeito já iniciado. | Com A e B no mesmo lote, descadastrar B durante A. Só A chega ao provedor falso. B fica pulado com motivo. Testar também pausa, troca de endereço e queda depois de o provedor receber. |
| 2. Corrigir a edição composta | No módulo de pipeline, combinar valor e conjunto de etiquetas com seus históricos. Fazer o MCP direto e aprovado usarem o mesmo comando. Registrar sucesso apenas após o commit. | Excluir etiqueta durante a edição. O preço e as etiquetas originais permanecem, nenhum fato de mudança parcial aparece e a tentativa fica explicável. |
| 3. Validar dono e fatos ao efetivar | Propagar etapa de origem, condição de status, revisão de responsabilidade e dependências de preço, respostas e etiquetas até a transação. Distinguir conflito comercial e perda do direito de agir. | Duas conexões concorrentes, uma confirmação válida. Se preço ou etapa mudar, o perdedor não sobrescreve. A→B→A não restaura autoridade antiga. Repetir com aprovação e com contato vinculado diferente. |
| 4. Tornar tentativas recuperáveis | Registrar a intenção antes de executar ações diretas fora de trabalhos. Usar identidade estável por intenção. Acrescentar contrato legível para resultado incerto, repetição e reconciliação. | Queda depois da confirmação externa, antes de gravar retorno. Uma nova tentativa recupera a mesma intenção ou exige revisão. Nenhum segundo envio automático de resultado incerto. |

O passo 1 pode avançar em paralelo aos passos 2 e 3. A expansão da automação de cada fluxo espera os testes de consistência daquele fluxo. Reverter uma correção de descadastro que falhou requer suspender a admissão afetada enquanto se corrige a causa. Retornar ao comportamento anterior por simples reversão de código pode recriar o defeito.

## Segunda entrega · Tornar o resultado previsível sob volume e reinício

| Passo | Recorte implementável | Teste que libera a entrega |
|---|---|---|
| 5. Persistir progresso | Registrar resultado por unidade de importação e cursor. Persistir sincronização manual por dispositivo, progresso, expiração e cancelamento. Evitar dois donos ativos, mesmo em réplicas diferentes. | Interromper entre escrever e contar, reiniciar e comparar o resultado com execução contínua. Cancelar a sincronização por outra réplica. |
| 6. Medir e ajustar PostgreSQL | Levantar tamanho e planos por conta. Avaliar o índice de mensagem posterior e alternativa parcial. Corrigir orçamento de conexões e divergência entre runbook e infraestrutura. | Comparar conjuntos de 100 mil e 1 milhão de fatos, leitura positiva e negativa, conta dominante e várias pequenas. Registrar p95, blocos, vazão de INSERT, WAL e tamanho. |
| 7. Limitar custo do contexto | Ler os modelos faltantes em lote, compartilhar confirmação de revisão e adotar página de IDs e limites de resposta. Associar condições a atributos usados. | Cinco modelos custam número de consultas limitado, sem uma busca e uma confirmação por modelo. Meta inicial de até cinco chamadas ao driver por leitura fria de campos isolados e uma quente. Alterar o 31º campo, descobrir e ler a alteração sem pedir visão completa. |
| 8. Controlar degradação | Separar cache descartável de controles de uso críticos. Instrumentar concorrência de montagem, recuperação após falha e expulsões. Definir limite de consultas concorrentes por conta e por processo. | Dois processos, 20 leituras simultâneas da mesma chave, reinício do Redis e atraso artificial de rede. Nenhuma exposição entre contas. O banco permanece dentro do orçamento e o atendimento das demais contas continua. |
| 9. Tornar a operação observável | Propagar correlação da origem até o resultado. Medir a idade após vencimento, volume retido, retries, quarentena, decisões vencidas e tentativas incertas. Documentar quem resolve cada estado terminal e como. | Selecionar um caso e explicar a sequência completa sem consultar payload privado ou correlacionar horários manualmente. Derrubar o listener por uma janela e confirmar recuperação. |
| 10. Separar execução por função | Mesmo código com inicialização HTTP, worker e modo local combinado. Incluir prontidão de banco e registro dos consumidores, drenagem e supervisão. Migrar tarefas diárias para agendamento recuperável quando necessário. | Retirar uma réplica durante envio e durante importação. Confirmar recuperação sem duplicação. Não considerar um processo apto só porque responde ao HTTP. |

## Terceira entrega · Operação compreensível para o usuário

| Passo | Recorte implementável | Teste que libera a entrega |
|---|---|---|
| 11. Explicar a decisão no produto existente | Mostrar em Agentes e Histórico o modo efetivo, quais eventos permitem agir, papel do destinatário e motivo de bloqueio. Incluir simulação de sobreposição por dispositivo, canal, campanha, funil e etapa. | Duas inscrições em uma origem produzem um responsável ou revisão explícita no modo ativo. O usuário consegue explicar a diferença para comparação. Um observador não executa. |
| 12. Reconciliar o painel | Tratar a primeira abertura SSE, perda de sessão e rajadas. Aplicar atualização específica, agrupar invalidações simultâneas e preservar rascunhos. | Inserir uma pendência exatamente entre o primeiro GET e `ready`. Ela aparece sem depender de nova alteração. Reconectar não repete o som. Uma rajada não gera uma releitura completa por evento. |
| 13. Reduzir acoplamento | Extrair de public-api os comandos que ainda coordenam escritas. Ampliar teste de fronteiras e controlar imports recíprocos. Padronizar erros, catálogo e schema por versão. Medir carregamento da web. | Mesmo conjunto de regras em painel, MCP e execução aprovada. Teste de contrato em CI cobre os três caminhos. Rotas críticas têm orçamento de JS e de renderização. |

## Bateria de aceitação antes de ampliar o uso

| Cenário | Resultado obrigatório |
|---|---|
| Lead novo, qualificação, proposta e repasse | Uma resposta por intenção. Depois da transferência, o trabalho antigo perde autoridade. Uma confirmação de preço sem aceite não fecha venda. |
| Cliente pede suporte enquanto negocia | Chat pode ficar com suporte e negócio com comercial. O comercial não envia uma segunda resposta pela mesma conversa. |
| Mesmo número recebe uma dúvida e um pedido de compra | Um responsável fala. O triador cria a tarefa interna apropriada ou pede esclarecimento. O histórico registra o motivo. |
| Campanha, clique de máquina, clique válido e descadastro | Clique de máquina não vira oportunidade automaticamente. Clique válido não autoriza envio por WhatsApp. Endereço suprimido antes da admissão é pulado. |
| Alteração de tag, preço, resposta ou política durante aprovação | A ação deixa de ser válida quando muda uma dependência usada. Mudança irrelevante permite continuar. O agente relê só o bloco necessário. |
| Aplicação cai depois de efetivar uma ação | Resultado conhecido é recuperado, resultado incerto exige conciliação. O operador não precisa adivinhar se deve reenviar. |
| Conta grande importa 10 mil linhas com chat ativo de outra conta | Nenhuma perda, duplicação ou bloqueio prolongado. Comparar p95 do chat da conta menor com a execução isolada e registrar a diferença. |
| Troca de conta, permissão revogada e histórico expirado | A aba não mantém conteúdo indevido. A tentativa posterior é recusada e o motivo permanece explicável pelo prazo definido. |

## Indicadores que decidem o próximo passo

1. **Integridade.** Zero respostas externas duplicadas por intenção, zero mutações parciais de comandos indivisíveis, zero chamadas para quem já estava suprimido no ponto de admissão e zero vazamento entre contas nos testes com falhas.
2. **Tempo.** Medir commit até decisão, decisão até entrega devida, aceite até ação confirmada e commit até aviso visível. Publicar separadamente a janela intencional de agrupamento. Meta inicial de p95 até 2 s para aviso visível com stream saudável, em laboratório.
3. **Custo.** Chamadas SQL, tempo de pool, uso de memória, bytes e tokens por trabalho concluído. Incluir releituras, modelos, chamadas de ferramenta e buscas de conhecimento. Comparar cache frio, quente, expirado e indisponível.
4. **Recuperação.** Medir o item mais antigo vencido, tempo de recuperação, quantidade de incidentes sem explicação e taxa de desistência. Testar restauração de backup em ambiente separado e conciliar outbox antes de permitir saída.
5. **Adoção.** Estrear com conta sintética, medir decisões lado a lado com envio real desabilitado no caminho experimental e ativar por conta e origem. Suspender apenas o caminho afetado quando alguma garantia falhar. Mudar de ativo para comparação pode voltar a entregar a múltiplos agentes. Usar pausa explícita durante contenção.

Nenhuma destas entregas depende de criar um canvas ou de pedir ao operador que desenhe processos. O objetivo é fazer o produto explicar o que já executa.
