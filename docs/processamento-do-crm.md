# Processamento, integridade e capacidade do CRM

Diagnóstico inicial de `7d36ad77` com revisão e ensaios adicionais em `ed9cc660`. As [decisões de produto](integridade-do-crm.md) descrevem o comportamento esperado. Os resultados são locais. A [política operacional](operating-policy.md) mantém as metas vigentes. As regras de implantação e retenção abaixo ainda precisam ser implementadas e medidas.

## Onde agir primeiro

| Risco | Evidência atual | Primeira medida proposta |
| --- | --- | --- |
| Perda irreversível | Marcar um contato como excluído elimina dados dependentes. Excluir origem, dispositivo ou modelo também pode apagar histórico ou conteúdo. | Explicitar os limites da recuperação. Remover as cascatas destrutivas desses fluxos antes de habilitar lixeira. |
| Efeito após mudança de acesso ou destino | Uma saída QR pendente ainda pode ser reservada após exclusão. O lote confere a autorização por turno. O recebimento de leads usa configuração em cache. A saída HTTP pode enviar pendências à URL nova. | Conferir permissão e revisão no ponto do efeito. Bloquear mudanças de destinatário sem decisão sobre pendências. |
| Repetição ou trabalho abandonado | O cursor protege a execução de um lote, mas duas submissões podem gerar dois lotes. Alguns fluxos só procuram pendências no início do processo. | Deduplicar a intenção, limitar tentativas por efeito e reconciliar pendências periodicamente. |
| Atraso sob carga | Há duas filas de entrega com 32 consumidores cada e nenhum orçamento geral por prioridade no adaptador. A caixa excedeu o orçamento SQL local. | Medir espera por classe e conta, limitar concorrência e reduzir consultas antes de aumentar réplicas. |

## Filas, prioridade e paralelismo

O PostgreSQL guarda a operação, o fato e o resultado. O pg-boss agenda a execução. Redis atende cache e limites de acesso. O [inventário](../scripts/job-inventory.json) contém **33 filas, 10 agendamentos e 143 posições de consumo configuradas** somando as concorrências em um processo que registra todas as filas. Essa soma não mede conexões simultâneas nem vazão. Confirmar com `node scripts/job-inventory.mjs`.

O [adaptador](../apps/api/src/core/provider/queue/pg-boss-job-queue.ts) cria filas `stately`, usa chave única, busca um job por vez por consumidor e recebe notificações com sondagem de 5 s. Um job em andamento pode ter outro aguardando na mesma chave. Para antecipar o que aguarda, o produtor precisa informar `runAt`. Há suporte a enfileiramento dentro da transação quando o contexto está disponível. Duplicar o sinal deve levar o consumidor a reler o estado persistido.

| Prioridade aprovada e aplicação sugerida | Como o trabalho se divide hoje | Proteção necessária |
| --- | --- | --- |
| P0 · autenticação e fatos essenciais | E-mail transacional 4. Publicação de eventos da conta e do dispositivo em filas distintas, 4 cada. Entrada diferida 4. | Reservar capacidade para gravar, publicar e recuperar fatos. Um receptor HTTP lento não deve consumir essa reserva. |
| P1 · mensagens | O [conector QR](../apps/connector/internal/outbox/worker.go) envia a partir de `message`, um consumidor por dispositivo. As entregas HTTP de conta/agente e dispositivo usam 32 consumidores por fila. | Preservar a ordem de cada linha. Limitar destinos lentos separadamente e distinguir envio ao cliente de notificação de integração. |
| P2 · agendamentos, restauração individual e IA | Agendamentos 4, distribuição a agentes 8 e ações 4. As entregas de agente compartilham `event-deliver` com as de conta. | Medir atraso desde o vencimento. Revalidar acesso e abandonar trabalhos obsoletos. |
| P3 · campanhas, importações e lotes | E-mail 4, importação de contatos 2, `crm-bulk` 2 e atualização de modelos 2. | Uma conta progride em turnos. Impedir que um item em espera ocupe um executor ou impeça outra conta de avançar. |
| P4 · relatórios, limpeza e manutenção | Remoção de modelos 2, manutenção diária 1. Há também [admissão por conta](../apps/api/src/core/provider/work-capacity.ts) para trabalhos pesados, inclusive fora das filas. | Limitar tempo e tamanho da transação, salvar progresso e reservar uma oportunidade de avanço mesmo sob carga contínua. |

**Limite atual.** A prioridade expressa a importância para o serviço. O adaptador não implementa uma ordem global P0–P4. Ele define o grupo apenas se a carga contiver `accountId`. Em filas com concorrência maior que um, configura `groupConcurrency` em metade da concorrência arredondada para cima. [Eventos de conta](../apps/api/src/modules/webhooks/infrastructure/provider/job-event-delivery-queue.provider.ts) carregam a conta. [Dispositivo](../apps/api/src/modules/webhooks/infrastructure/provider/job-webhook-queue.provider.ts) e [entrada diferida](../apps/api/src/core/database/event-inbox.ts) levam outras chaves. Uma conta com muitos dispositivos não recebe a mesma proteção nessa camada. O grupo limita concorrência. A chave de cada linha preserva a ordem.

**Decisão.** Migrar gradualmente para BullMQ, começando por P3, com Redis dedicado às filas. Manter pg-boss nos fluxos ainda não migrados. Registrar a intenção e o resultado no PostgreSQL. Drenar reservas, trocar a geração e validar o executor antes de liberar outra fila para a mesma conta. Se Redis cair, preservar as intenções e suspender novas admissões pesadas. Reconciliar antes de retomar.

**Piloto.** Alternar contas aptas. Começar com até dois turnos P3 no conjunto de réplicas. Limitar a um por conta até provar independência. Com seis contas ou mais, manter um. Com duas a cinco, testar até dois por conta. Com uma, até quatro. Respeitar sempre o limite global e o orçamento de banco. Manter os limites de admissão de duas importações, duas exportações e três relatórios por conta.

Avaliar a cada 5 s. Após 60 s saudáveis, testar uma vaga adicional até quatro, com capacidade reservada e ganho comprovado. Reduzir à metade sob pressão. Suspender novos itens pesados se o p95 interno de entrada ou saída atingir 2 s, a mensagem pronta mais antiga esperar 5 s ou faltar conexão em P1. Preservar o ritmo das respostas humanas. Retomar com um turno curto após 60 s de recuperação.

Antes de escalar, somar por réplica os tetos de Prisma (20), admissão (8) e pg-boss (4), mais listeners, conector, manutenção e margem do [runbook](../infra/RUNBOOK.md#process-roles). Dois processos completos já têm 64 posições potenciais nesses três pools. Separar `http` e `worker` isola o processo, mas ambos competem pelo banco. Só aumentar concorrência com folga de conexões e melhora de vazão demonstrada.

## Tentativas e fila de falhas

A fila de falhas definitivas (DLQ) reúne referências dos registros técnicos de cada domínio. O adaptador atual ainda não implementa uma visão comum.

| Mecanismo observado | Contagem e limite | Consequência |
| --- | --- | --- |
| [Job enviado pelo adaptador](../apps/api/src/core/provider/queue/pg-boss-job-queue.ts) | Execução inicial mais até 3 retries, base 30 s, recuo exponencial com variação e teto de 300 s. Expira em 5 min, manutenção diária em 35 min. Limpeza configurada em 24 h. | Mede falhas do executor. Os alvos de 30/60/120 s da política não são horários exatos. Não usar a linha técnica como única evidência de falha permanente. |
| [Trabalho que agenda o próximo turno](../apps/api/src/core/provider/queue/run-or-ask-again.ts) | Uma exceção pede outro job em 60 s. Se esse pedido funcionar, o job pode terminar com sucesso. | Um novo job tem novo contador. Uma cadeia sem limite de domínio pode continuar indefinidamente. |
| [Lote CRM](../apps/api/src/modules/bulk/infrastructure/worker/bulk-worker.ts) | Por item, mais 3 tentativas em 5/15/60 s. Recusas de negócio e erros HTTP abaixo de 500, exceto 429, encerram o item. | O primeiro lote em espera segura os seguintes da conta. Após esgotamento, registra falha e avança. |
| [Atualização de modelo](../apps/api/src/modules/custom-fields/infrastructure/job/custom-field-rollout.job.ts) e [eliminação](../apps/api/src/modules/custom-fields/infrastructure/job/custom-field-erasure.job.ts) | Limites de 500 e 1.000 por conjunto de registros, respectivamente. Espera de 5 s quando só restam linhas ocupadas. Atualização prevê 5 falhas consecutivas. Eliminação não tem teto equivalente no job. | O contador de falhas da atualização viaja no job. A recuperação no início do processo pode reiniciá-lo. Persistir orçamento por operação. |
| [Inbox de dependências](../apps/api/src/core/database/event-inbox.ts) | 3 tentativas totais, incluindo a síncrona. Nova execução após 1 s e depois 30 s. Reserva de 120 s. Varredura por minuto, expiração em 24 h quando vencida. | Remove o corpo ao concluir. Distingue aplicado, ignorado, ilegível, esgotado, expirado e resultado desconhecido. |
| [Webhook de saída](../apps/api/src/modules/webhooks/application/service/line-deliverer.ts) | Até 3 reservas totais por ciclo, incluindo a primeira. Padrão de 8–10 e 16–20 s. `Retry-After` limitado a 1 h. Reserva pelo timeout mais 30 s. | O limite pode ser menor por configuração. Falha definitiva libera a linha salvo pausa. Última reserva sem resultado pode terminar em `DEAD/outcome_unknown`. |
| [Envio QR](../apps/connector/internal/outbox/classify.go) | Para falha transitória anterior ao envio, o [worker](../apps/connector/internal/outbox/worker.go#L274) limita a 8 tentativas totais, com intervalos de 5, 10, 20, 40, 80, 160 e 320 s, sujeitos à expiração. Resultado ambíguo vai para `UNCERTAIN`. | O [reinício](../apps/connector/internal/db/outbox.go) trata envios interrompidos como incertos. Preservar a reconciliação por recibo. |

**Regra de repetição.** Cada efeito tem um identificador estável, um responsável pelas tentativas e um prazo de validade. Uma falha de transporte do job não renova o orçamento do efeito. Recusa definitiva encerra. Conflito exige decisão atualizada. Falha transitória comprovada pode repetir. Mensagem de resultado incerto requer confirmação do provedor. Webhook ambíguo só admite repetição com deduplicação garantida pelo receptor ou após comprovar ausência de aceite. Nunca antecipar um prazo de 429. Acima de 1 h, suspender até o horário solicitado ou expirar dentro da janela original de 7 dias. Um 410 pausa o destino. Persistir a reserva antes da chamada e aceitar a baixa apenas do dono da reserva e da geração vigentes.

**DLQ técnica.** Ampliar a [operação de eventos](eventos-p0.md) com uma consulta aos registros de cada domínio. Exibir conta autorizada, operação, destino opaco, item, ciclo, tentativa, horários, motivo, resultado e ação permitida. Não copiar credenciais, conteúdo de mensagens ou corpos de webhook. Separar falha definitiva de resultado incerto e de quarentena de formato.

1. A operação confere a origem da falha, o prazo, a revisão e o recibo externo pelo ID lógico. Se houver prova de aceite, concilia sem novo envio. Sem prova suficiente, mantém o caso aberto.
2. O autor do lote ou o administrador autorizado pode retomar um lote interrompido se nada foi aplicado, a causa foi corrigida e a seleção continua válida. Revalidar o acesso atual. O administrador habilitado acompanha os lotes da conta e solicita reenvios seguros da integração, com ID original, ciclo único, justificativa e prazo vigente. A equipe técnica trata a DLQ, expurgos e reconciliações complexas. Nunca reconstruir um corpo eliminado.
3. Alertar por idade e quantidade sem responsável. Reter metadados de falhas permanentes por 30 dias conforme a política. Preservar auditoria administrativa separada. Impedir que a limpeza de jobs em 24 h destrua a única evidência.

## Limites de consistência

### Entrada e saída de dados

- **Entrada externa.** [WhatsApp oficial](../apps/api/src/modules/whatsapp-official/application/use-case/webhooks/apply-webhook.use-case.ts), [Instagram](../apps/api/src/modules/instagram/application/use-case/webhooks/apply-instagram-webhook.use-case.ts) e [e-mail](../apps/api/src/modules/email-marketing/application/use-case/webhook/receive-email-webhook.use-case.ts) podem adiar itens com dependências ausentes. `event_inbox` guarda o corpo protegido e deduplica por origem, conta, destino, tipo e chave ou conteúdo. Não é um diário universal de tudo que chegou. Para cada item válido, confirmar recebimento apenas após aplicar ou persistir a pendência. Uma reentrega do envelope inteiro deve ignorar itens concluídos. Contar rejeições definitivas por motivo sem armazenar o conteúdo no log.
- **Captação.** No [webhook de origem](../apps/api/src/modules/pipeline/application/use-case/webhooks/receive-pipeline-webhook.use-case.ts), a chave de idempotência é opcional. Com chave, o recibo protege a submissão e guarda o resultado. O identificador expira após a janela de 7 dias. Sem chave, repetir pode registrar outra chegada. A reserva antecede as escritas de contato, negócio e campos. Uma interrupção parcial exige inspeção. Propor chave obrigatória em uma nova versão do contrato e reconciliação por etapa para os clientes existentes.
- **Saída.** Fato da conta ou dispositivo → publicação com sequência e entregas → reserva por destino → envio assinado → aceite HTTP → eventual confirmação do agente. Ordem por webhook de conta, por dispositivo e tipo de hook ou por agente e assunto. Falha transitória segura apenas aquela linha. Não há ordem global entre destinos. Um receptor deve deduplicar por destino e ID, pois um POST aceito pode perder a resposta. O [teste de distribuição](../apps/api/src/modules/webhooks/infrastructure/repository/account-event-delivery.db.spec.ts) também cobre quarentena, pausa e mudança de URL sem zerar tentativas.
- **Troca de destino.** Hoje o envio relê o endereço a cada tentativa. Vincular a revisão à entrega, pausar o saldo na troca de destinatário, distinguir rotação de segredo e revalidar imediatamente antes do POST. Uma requisição já iniciada pode chegar. Confirmar o saldo com o [procedimento de reconciliação](../infra/RUNBOOK.md#manual-webhook-reconciliation), dentro da janela original de 7 dias.
- **WhatsApp QR.** A [reserva do conector](../apps/connector/internal/db/outbox.go#L43) verifica canal, estado, ordem e prazos, mas não a exclusão do chat ou contato. O [envio](../apps/connector/internal/outbox/worker.go#L142) usa o endereço devolvido. Na exclusão, cancelar atomicamente saídas ainda pendentes e serializar a reserva com a exclusão. Se a reserva venceu a corrida, conferir o recibo e preservar a incerteza. Testar os dois sentidos da corrida e o reinício do conector.
- **Agendamentos.** A [criação](../apps/api/src/modules/conversations/application/use-case/scheduled-messages/create-scheduled-message.use-case.ts) grava e depois agenda, com cancelamento compensatório em erro. Uma queda entre os passos pode deixar um registro sem job. A [recuperação no início do processo](../apps/api/src/modules/conversations/infrastructure/job/scheduled-messages.job.ts) percorre páginas de 100. A [reserva](../apps/api/src/modules/conversations/infrastructure/repository/prisma-scheduled-messages.repository.ts#L445) já verifica módulos e autorização do autor humano. O [envio](../apps/api/src/modules/conversations/application/use-case/scheduled-messages/send-scheduled-message.use-case.ts) usa ID e horário como chave, cancela se o chat sumiu e verifica o agente. Adotar varredura periódica de vencidos, conferindo autor, módulo, canal, hora e reserva. Distinguir atraso operacional de suspensão deliberada. Reativar módulo ou restaurar chat não autoriza envio vencido.

### Lotes, permissões e histórico

O [armazenamento de lotes](../apps/api/src/modules/bulk/infrastructure/repository/prisma-bulk-store.ts) ordena por criação, ordinal e ID. Faz `upsert` com ID de ação de IA e `create` nas demais submissões. O [worker](../apps/api/src/modules/bulk/infrastructure/worker/bulk-worker.ts) verifica o autor no início do turno e inicia até 40 itens enquanto houver tempo no orçamento de 15 s. A transação compara o cursor e aplica um item. A varredura de um minuto recupera operações sem sinal. O [teste de duplicação](../apps/api/src/modules/bulk/infrastructure/worker/bulk-worker.db.spec.ts) cobre a reexecução do mesmo pedido persistido.

**Lacunas que afetam o contrato.**

- Uma revogação pode ocorrer durante o turno. Conferir autor, conta, módulo, canal, destino e versão dentro da unidade de escrita. Para pedidos comuns, identificar por conta, origem, autor, ação e chave idempotente, comparar o conteúdo e devolver o protocolo anterior. O cursor sozinho não une duas submissões.
- [Contatos](../apps/api/src/modules/contacts/application/use-case/contacts/bulk-contacts.use-case.ts) e [negócios](../apps/api/src/modules/pipeline/application/use-case/deals/bulk-deals.use-case.ts) têm semânticas diferentes para ausência e ação sem mudança. O [contrato atual](../packages/shared-types/src/bulk.ts) não separa todos os resultados propostos. Manter os campos existentes durante a transição. O [painel](../apps/api/src/modules/bulk/domain/bulk-visibility.ts) restringe por módulo, autor e papel. Aplicar a mesma proteção a detalhes, relatórios, cancelamento e reexecução.
- O [roteamento](../apps/api/src/core/http/routes/index.ts) protege contatos por `CONTACTS`, negócios por `PIPELINE` e modelos por um desses módulos. [Opções de tag](../apps/api/src/core/http/middlewares/account-access.ts) podem ser lidas sem gestão de tags. A exclusão de um contato pode atingir negócios e canais que o operador não administra. Exigir autorização sobre o alcance indireto ou encaminhar para administrador. Nunca revelar a existência de registros de outra conta.
- O [histórico comercial](../apps/api/src/modules/activity/infrastructure/repository/prisma-account-events.repository.ts) consulta `account_event`. Há nomes guardados no conteúdo, mas também consultas aos nomes atuais de origem e autor. [Tag de negócio](../apps/api/src/modules/pipeline/application/service/deal-events.ts) guarda ID e rótulo. A [exclusão de tag](../apps/api/src/modules/contacts/infrastructure/repository/prisma-tags.repository.ts) usa cascatas sem passar pelos casos de uso de retirada em cada ficha. Não prometer uma trilha completa retroativa.
- O [histórico privado do chat](../apps/api/prisma/migrations/20270215000041_chat_history/migration.sql) usa gatilhos e grava [mensagens internas](../apps/api/prisma/migrations/20270215000042_history_cascades/migration.sql). Responsável e setor pertencem ao chat. Etapa e status podem gerar duas linhas por conversa direta ativa do contato, excluído o notificador. Esse custo cresce com a quantidade de chats por contato, como mostra o ensaio abaixo. O [teste de audiência](../apps/api/src/modules/conversations/infrastructure/repository/prisma-chat-history.repository.db.spec.ts) cobre privacidade e contadores.

**Contrato de escrita.** Gravar a alteração e o fato essencial juntos. Conservar apenas referências e campos necessários. Para dados pessoais, indicar campo, autor e hora sem o valor antigo ou novo. Após o commit, projetar o histórico em fila. No chat, usar somente o vínculo explícito do negócio na origem, revalidar o acesso e deduplicar por fato e conversa. Substituir o gatilho anterior sem sobrepor escritores.

- O [filtro da importação de negócios](../apps/api/src/modules/bulk/application/bulk-operations.ts#L122) usa um limite de 500. O [contrato de lotes](../packages/shared-types/src/bulk.ts#L16) admite 5.000 IDs explícitos. Unificar a admissão em **1.000 registros por operação** para toda ação em massa ou importação. O [limite atual de contatos por lote](../packages/shared-types/src/contacts.ts#L58) não deve truncar a seleção nem gerar confirmações independentes.
- Paginar em leitura consistente até detectar o 1.001º alvo distinto. Em importações, contar as linhas não vazias sem o cabeçalho ou cada elemento da lista recebida antes de validar ou deduplicar. Rejeitar excessos antes da fila e devolver somente o aviso de limite de 1.000 registros por operação. Não gerar protocolo, abrir chamado, sugerir suporte, repetir automaticamente ou dividir o pedido. Se a cota estiver temporariamente esgotada, responder com 429 e indicar quando repetir. Estimar o custo dos dependentes separadamente.
- O [preparo de tags](../apps/api/src/modules/bulk/infrastructure/worker/bulk-worker.ts#L335) pode criar itens do catálogo. Isolar todo o preparo, inclusive tags, para que cancelar deixe zero alterações no CRM. Gravar a seleção aprovada inteira na transação final. O tempo de silêncio da fila não comprova conclusão.
- Publicar `batch.completed` após a gravação e a conferência dos fatos, inclusive para importações com uma única mudança. Um resumo por destino autorizado, sem repetir os itens no corpo. Validar a permissão a cada página. Expirar entrega em 7 dias, consulta do lote em 15 e diagnóstico em 30.
- O [ganho registrado](../apps/api/src/modules/pipeline/application/service/deal-events.ts#L63) não traz o valor no evento. Persistir as diferenças comerciais privadas em quantidade e centavos antes do primeiro expurgo. Fechar uma vez por conta e competência, com fuso e versão fixos. Conferir também fatos confirmados sem sequência. Identificar períodos legados sem inventar fechamentos.

### Exclusão e migração

| Caminho auditado | Evidência e cuidado |
| --- | --- |
| Contato e conversa | [Exclusão em lote](../apps/api/src/modules/contacts/infrastructure/repository/prisma-contacts.repository.ts#L635), gatilhos [de negócios](../apps/api/prisma/migrations/20270109000000_baseline/migration.sql#L363) e [de respostas](../apps/api/prisma/migrations/20270131000000_custom_field_versions/migration.sql#L123). A [entrada por identidade](../apps/api/prisma/migrations/20270218000002_identity_scopes/migration.sql#L31) distingue identidades ativas, excluídas e mescladas. A [exclusão isolada de chat](../apps/api/src/modules/conversations/infrastructure/repository/conversation-writes.ts#L11) pode retornar sucesso sem alterar a linha quando chegou mensagem mais nova. |
| Funil e dispositivo | [Negócio](../apps/api/src/modules/pipeline/infrastructure/repository/deal-writes.ts#L363), [origem](../apps/api/src/modules/pipeline/infrastructure/repository/prisma-pipelines.repository.ts#L184) e [dispositivo](../apps/api/src/modules/devices/infrastructure/repository/prisma-devices.repository.ts#L516) têm remoção física. [Mover etapas](../apps/api/src/modules/pipeline/infrastructure/repository/transfer-stage-deals.ts) lê 500 por página dentro da mesma transação com a origem travada. Páginas menores não encurtam esse bloqueio. O [grupo](../apps/api/src/modules/pipeline/application/use-case/groups/delete-pipeline-group.use-case.ts) transfere as origens para o padrão. Conferir as [relações em cascata](../apps/api/prisma/schema.prisma) e os gatilhos reais antes de cada alteração. |
| Modelo e respostas | [Plano de campos](../apps/api/src/modules/custom-fields/domain/value-object/custom-field-plan.ts), [versões e eliminação](../apps/api/src/modules/custom-fields/infrastructure/repository/prisma-custom-field-templates.repository.ts), [leitura de respostas arquivadas](../apps/api/src/modules/custom-fields/application/service/record-fields.ts) e [testes no banco](../apps/api/src/modules/custom-fields/infrastructure/repository/prisma-custom-fields.db.spec.ts). Um novo uso de `deleted_at` sem mudar a seleção do eliminador ainda pode apagar a lixeira. |
| Campanhas e agentes | [Cancelamento de campanha](../apps/api/src/modules/email-marketing/infrastructure/repository/prisma-email-campaigns.repository.ts#L324) inclui destinatários em envio. A [baixa posterior](../apps/api/src/modules/email-marketing/infrastructure/repository/prisma-email-sends.repository.ts#L327) pode guardar o recibo mantendo o status anterior. [Excluir agente](../apps/api/src/modules/ai-actions/application/use-case/agents/delete-agent.use-case.ts) executa passos sucessivos. Registrar pendências duráveis de liberação e cancelamento para que uma queda não deixe atribuições órfãs. |

**Migração segura.** Introduzir causa, autor, momento, versão e operação de exclusão sem alterar migrations antigas. Distinguir registros legados sem causa conhecida, mesclados e elegíveis para eliminação. Primeiro adaptar leitores, vínculos, unicidade entre ativos, relatórios, integrações, conector e consumidores antigos. Depois trocar os escritores, gatilhos e jobs de limpeza de forma coordenada. Não manter versões destrutivas gravando em paralelo.

Nas origens grandes, preparar transferências em turnos, revalidar o saldo e gravar a transferência e a retirada juntas. Conferir unicidade e dependências ao restaurar. Em caso de falha, preservar marcadores e impedir o retorno de cascatas destrutivas.

A [resolução de identidade](../apps/api/prisma/migrations/20270218000002_identity_scopes/migration.sql#L350) pode unir fichas. Deduplicar a mensagem antes de escolher a conversa. Adaptar leitores e a validação do [vínculo de chat](../apps/api/prisma/schema.prisma#L646) para a conversa restrita em conflito de identidade. Manter apenas uma rota ativa por origem verificada. Não criar cadastro provisório nem expor o histórico de uma ficha disputada.

### Intervenções internas

- **Intervenções solicitadas pelo cliente e erros do usuário.** O suporte registra conta, autorização, solicitante, ação, horário e protocolo disponível. Antes de executar via banco, confirmar volume, dependências e impacto com o responsável da conta. Restringir a escrita ao escopo aprovado. Para erros, só corrigir o que for verificável, preservando mudanças posteriores. Registrar a intervenção e conferir o resultado antes de repetir.
- **Execução via banco.** Preservar o protocolo, o cancelamento e a transação final única do lote, incluindo fatos e intenções de publicação. Revalidar permissões e versões. Para restaurações, exigir a seleção confirmada pelo administrador e a reserva de cada item antes das 720 horas. O chamado não concede acesso à lixeira nem prolonga a recuperação. Recusar antes de escrever se houver risco de efeitos parciais ou impacto no atendimento.
- **Conferência.** Verificar totais, isolamento, fatos de negócio, projeções, índices, cache e entregas. Evitar repetir mensagens ou webhooks. Respeitar expurgos, mesclagens e fechamentos. Informar ao solicitante o resultado, conflitos e limites da recuperação.
- **Desastres.** O suporte coordena a resposta com Operações. Registrar o incidente, o intervalo e as contas afetadas. Validar o ponto de recuperação e documentar lacunas antes da retomada. Não oferecer restauração integral da conta como recurso de correção de erros do usuário.

**Recuperação de backup.** O [script de promoção](../infra/backup/backup-promote.sh#L19) prevê 365 dias para cópias mensais. Verificar a retenção real e alinhar as cópias identificáveis a 30 dias desde a captura original. Restaurar isolado, conferir cobertura dos registros de recuperação e reaplicar alterações posteriores, restrições e revogações em ordem. Reconciliar recibos antes de reativar envios. Manter isolado o escopo sem evidência suficiente.

## Cache e custo de leitura

| Dado | Evidência | Tratamento recomendado |
| --- | --- | --- |
| Configuração de integração | [Webhook de origem](../apps/api/src/modules/pipeline/infrastructure/repository/cached-pipeline-webhooks.repository.ts) por ID público, 300 s e segunda invalidação após 2 s. O [registro de chegada](../apps/api/src/modules/pipeline/infrastructure/repository/prisma-pipeline-webhooks.repository.ts) verifica atividade e módulos, sem comparar a revisão da configuração que validou o token. | Conservar cache de mapeamento por revisão. Se uma invalidação falhar, uma leitura antiga não deve autorizar token revogado ou destino anterior. Comparar revisão na escrita e recarregar quando divergir. |
| Configuração e dados de dispositivo | [DeviceRef](../apps/api/src/modules/devices/infrastructure/repository/cached-devices.repository.ts) contém ID, conta e tipo. O prazo padrão é de 60 s. O conector também altera estado. | Conferir conta em cada acesso. Invalidar após remoção, inclusive oficial e Instagram. Ler conexão, revogação, permissões, credenciais e elegibilidade de envio na fonte. Não armazenar a sessão inteira como referência. |
| Configuração do chat e agendamento | [Cache negativo no PostgreSQL](../apps/api/prisma/migrations/20270215000032_chat_notes_and_reply_cache/migration.sql) guarda por 5 min que não há agendamento cancelável na resposta. Alterações invalidam a indicação por revisão. | Manter a decisão atômica próxima da escrita. Testar criar ou reagendar simultaneamente a uma resposta, inclusive com reserva já tomada. Não inferir que um envio foi cancelado a partir de um contador em cache. |
| Contato e identidade | [Dados do interlocutor](../apps/api/src/core/database/chat-person.ts) dependem de canal, dispositivo e identidade externa. O [contexto MCP](../apps/api/src/modules/public-api/application/service/context-cache.ts) já distingue transcrição e campos por revisão. | Buscar em lote por conta e IDs da página. Invalidar projeções derivadas após edição, mesclagem, troca de identidade, mudança de catálogo, exclusão ou restauração. Não usar telefone como chave global. |
| Conversas e mensagens | [Caixa](../apps/api/src/modules/conversations/infrastructure/repository/inbox-queries.ts) pagina por última mensagem e ID e depois carrega os detalhes. | Manter cursor estável, 20 por página e histórico nas duas direções. Carregar extras só quando solicitados. Revalidar páginas afetadas por mensagem, leitura, setor, atribuição e permissão. Evitar replicar conversas inteiras em cache persistente. |

O [auxiliar de cache](../apps/api/src/shared/util/with-cache.ts) compartilha leituras concorrentes por provedor e chave no processo, trata falha de leitura voltando à fonte e admite reserva de preenchimento. Para dados derivados, incluir conta, escopo autorizado, entidade e revisão. Invalidar após commit. Testar gravação em uma réplica enquanto outra repõe um valor antigo. Sem Redis, limitar consultas caras e medir saturação do pool. Se não for possível confirmar acesso, recusar a operação protegida. No navegador, cancelar requisições e limpar o estado da conta ao trocar de identidade.

### Índices a avaliar por consulta

Conferência em `pg_indexes` após aplicar as migrations. Incluir os índices parciais e de expressão que não aparecem integralmente no Prisma.

| Leitura ou escrita custosa | O que já existe | Próxima verificação |
| --- | --- | --- |
| Caixa e histórico | `chat(account_id,last_message_at DESC,id DESC)`, índices parciais por aba e `message(chat_id,occurred_at,id)`. Busca textual de mensagens por conta. | Medir primeira página e cursor profundo, setores e muitos excluídos. Separar custo de hidratação do custo de ordenar. Antes de outro índice em mensagens, medir o custo de escrita dos eventos internos. |
| Contatos, tags e quadro | Cursor de contatos por conta, criação e ID, busca por trigramas, índices das associações por tag e de negócios por etapa e posição. | Comparar tag popular e rara, com e sem total. Buscar por página antes de contar vínculos. Com lixeira, validar predicados ativos e unicidade nas duas direções da restauração. |
| Eventos e entregas | Fatos por conta e sequência, pendentes por conta e ordinal, históricos por assunto e data, entregas por destino, estado e sequência. | Ler a cabeça de uma linha com muitos retries futuros. Medir retenção, bloqueios, crescimento e custo de publicar para vários destinos. Uma consulta de histórico não deve percorrer todo o fluxo da conta. |
| Agendas e campanhas | Agenda pendente por horário e por chat, destinatários por estado e campanha e por campanha e ID. | Comparar vencidos contra futuros e poucas pendências no fim de campanha grande. Avaliar o plano da ordenação que favorece `SENDING` antes de criar índice adicional. |
| Lotes | Índice por conta, conclusão e criação. A consulta pessoal também filtra usuário e `seen_at IS NULL`. | O ensaio abaixo favoreceu um índice parcial curto. Medir separadamente o administrador, que inclui `user_id IS NULL`, e a escrita ao marcar como visto. |

### Filtro de atendimento

Estender [`InboxQueryDTO`](../packages/shared-types/src/conversations.ts) com um campo opcional para a flag. Omitir em **Todos** para manter os clientes atuais. O filtro `window` continua exclusivo da janela de envio do canal. Tratar uma flag ausente no registro como **Em aberto**, inclusive no filtro. Aplicar o estado na [consulta da caixa](../apps/api/src/modules/conversations/infrastructure/repository/inbox-queries.ts) antes de paginar, inclusive ao reler IDs. Incorporar o critério à validação do cursor e à chave de cache.

Reutilizar [`InboxFilterMenu`](../apps/web/src/modules/conversations/components/InboxFilterMenu.tsx) e [`useInboxFilters`](../apps/web/src/modules/conversations/hooks/useInboxFilters.ts). Mudar o filtro reinicia a paginação. Mudar a flag atualiza a linha nas [listas visíveis](../apps/web/src/modules/conversations/application/queries/inboxQueries.ts), sem alterar a última mensagem, os não lidos ou a conversa selecionada. Testar a combinação de atendimento fechado com janela de envio aberta e vice-versa, inclusive na segunda página e após reconexão.

## Ensaios e limites das conclusões

Node 26.13.0, PostgreSQL 15 com pgvector e serviços Docker descartáveis. Dados sintéticos. As medidas de tempo são de uma máquina local, não constituem previsão de capacidade.

| Verificação | Resultado observado |
| --- | --- |
| Exclusões em transação desfeita no fim | Um contato, negócio com nota, resposta e tag comum. Excluir a tag retirou ambos os vínculos. Após voltar ao ponto anterior, marcar o contato como excluído e limpar a marca recuperou a visibilidade do contato e manteve sua tag. Negócio, nota e resposta continuaram ausentes. O teste isolou os gatilhos, sem passar pela API. |
| Reserva de saída QR após exclusão | Com canal ativo, endereço mantido e uma saída `PENDING` já liberada e não expirada, executei o SQL de `ClaimNext` após marcar o chat excluído. Repeti a partir do estado inicial marcando também o contato. Nas duas situações a saída passou a `SENDING`. A transação foi desfeita, sem chamada externa. O ensaio comprova a reserva, não o recebimento. |
| Mudança de etapa e status no mesmo comando | Em uma transação descartada, 1.000 negócios de contatos distintos passaram de Base para Concluído e de abertos para ganhos. Com 0, 1 e 3 chats elegíveis por contato, surgiram 0, 2.000 e 6.000 mensagens internas. O `EXPLAIN ANALYZE` registrou 6,6, 275 e 818 ms no gatilho `chat_deal_history`, respectivamente. Um ensaio por cenário, sem medir a execução completa do lote. |
| `EVENTS_PG_MAJOR=15 bash scripts/test-event-load.sh` | Perfil curto, três contas, 240 fatos em 24 s, distribuídos em 192/24/24. Com um 429 e um 503, houve 242 POSTs, 240 efeitos únicos no receptor idempotente, nenhuma pendência ou anomalia ao final. Publicação p95 de 4.151 ms, espera p95 de 87 ms para a primeira reserva após liberação da linha e 11,7 s para escoar o saldo. |
| `EVENTS_PG_MAJOR=15 bash scripts/test-event-load.sh --catalog` | **Falhou** na caixa de entrada. O [ensaio](../apps/api/e2e/catalog-load.ts) cria 20 mil contatos, chats e negócios, com pool de 8, 10 rajadas de 4 consultas por rota e páginas de 20. Quadro dentro do orçamento com até 13 comandos de 15. A caixa atingiu 13 de 12, com 12.233 bytes. A execução parou antes de navegação e escrita. |

Duas reproduções com contagem adicional, mantendo as asserções, apontaram o mesmo excesso. Na requisição de caixa, a preparação dos detalhes consultou inclusive `device_whatsapp_official`, `device_instagram` e `whatsapp_official_account` em uma base só com QR. Investigar projeção de escopo por canal em lote e medir uma página mista. Preservar a resolução de identidade e o limite de 12. Um índice não reduz o número de comandos enviados.

**Experimento do painel de lotes.** Reproduzir apenas em banco descartável migrado. O SQL modela a [consulta pessoal](../apps/api/src/modules/bulk/infrastructure/repository/prisma-bulk-dashboard.ts) com 100 mil operações, 10 contas, 20 autores por conta e 5% ainda não vistas. Para retornar 25 linhas, o plano original filtrou 9.975 e visitou 1.814 blocos de tabela. Com o índice parcial, visitou 25 blocos e ainda ordenou os resultados. O índice de teste ocupou 56 kB. Ampliá-lo com as quatro colunas de ordenação ocupou 480 kB e manteve a ordenação neste cenário.

<details>
<summary>Reproduzir a comparação com o índice curto</summary>

```sql
BEGIN;
CREATE TEMP TABLE amostra (LIKE public.bulk_operation INCLUDING ALL);
INSERT INTO amostra (id, account_id, user_id, kind, action, total, payload,
                     created_at, finished_at, seen_at, ordinal)
SELECT md5(i::text), 'a' || (i % 10), 'u' || ((i / 10) % 20), 'deal', 'move', 40, '{}',
       now() - i * interval '10 seconds',
       CASE WHEN i >= 100 THEN now() - i * interval '10 seconds' END,
       CASE WHEN i >= 5000 THEN now() - i * interval '10 seconds' END, i::bigint
FROM generate_series(0,99999) i;
ANALYZE amostra;
PREPARE painel AS
SELECT id, kind, action, total, processed, failed, attempts, created_at,
       finished_at, retry_at, user_id
FROM amostra
WHERE account_id = 'a0' AND user_id = 'u0' AND kind IN ('contact','deal') AND seen_at IS NULL
ORDER BY finished_at ASC NULLS FIRST, created_at, ordinal ASC NULLS FIRST, id
LIMIT 50;
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF) EXECUTE painel;
CREATE INDEX teste ON amostra
  (account_id, user_id)
  WHERE seen_at IS NULL;
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF) EXECUTE painel;
SELECT pg_size_pretty(pg_relation_size('teste'));
DEALLOCATE painel;
ROLLBACK;
```

Para comparar o índice maior, repetir a transação incluindo `finished_at ASC NULLS FIRST, created_at, ordinal ASC NULLS FIRST, id` depois de `user_id` na chave. O plano e os tamanhos podem variar com as estatísticas e a distribuição.

</details>

Antes de propor uma migration, comparar consultas frequentes e lentas em janela representativa, planos parametrizados com `EXPLAIN (ANALYZE, BUFFERS)` sobre dados de teste, latência de escrita, WAL, tamanho e autovacuum. Repetir com alta proporção de itens não vistos. Criar índice concorrente em etapa própria, verificar validade e prever retirada se a escrita regredir. Nenhum índice foi aplicado à aplicação.

## Limites observados com 100 contas

No ensaio em `ed9cc660` com pg-boss e 100 vínculos de tag por conta, quatro consumidores terminaram em 9,95 s. Com 64, houve 4.737 erros em 6.800 chamadas de mensagem. O crescimento encontrou disputa por conexões. Corrigir o custo da gravação antes de ampliar concorrência.

Em um perfil anterior ao limite de produto, oito consumidores processaram 500 mil vínculos em 6 min e 6 s. Após cerca de 5 min, nenhuma conta havia terminado e todas tinham avançado além de 4.100 itens. Medir o último progresso de cada operação, inclusive entre sessões. Esperar capacidade não consome tentativas. Uma tentativa agendada só atrasa após o horário previsto.

Esses ensaios usaram gravação por item, provedor simulado e distribuição de webhooks desligada. Não validam BullMQ nem a transação final. Repetir com 100 contas simultâneas e 1.000 itens por conta. Para ampliar, comprovar p95 interno abaixo de 2 s em cada sentido, aumento máximo de 10% sobre controle comparável, zero erros de capacidade em P1 e nenhuma perda ou duplicação.

## Como aceitar as mudanças

| Ordem | Responsáveis | Evidência para avançar |
| --- | --- | --- |
| 1. Proteger dados e acesso | Produto, CRM, canais | Testar conta A/B, identificação reaproveitada, mesclagem e restauração de dependentes. Revogar acesso no meio do turno e trocar o destinatário com fila pendente. Nenhum novo efeito fora do escopo. |
| 2. Recuperar trabalho | Plataforma e integrações | Derrubar o processo após gravar, após reservar, após POST e antes da baixa. Simular notificação perdida, 429, 410 e corpo expirado. Cada item termina, aguarda prazo ou tem intervenção identificada. Nenhum reenvio cego. |
| 3. Validar limites e suporte | CRM, suporte e operações | Testar 500, 501, 999 e 1.000 sem cortes. Com 1.001 por IDs, filtro, arquivo ou lista via API ou MCP, verificar que só aparece o aviso do limite, sem link de suporte, chamado, job ou alteração no CRM. Ensaiar uma correção inviável e uma recuperação isolada após expurgo. |
| 4. Medir capacidade | Plataforma, dados e atendimento | Recuperar o orçamento da caixa e completar o catálogo. Executar os perfis `--ramp` e `--soak` do [ensaio de eventos](../scripts/test-event-load.sh) e complementar com lotes, mensagens, campanha, Redis indisponível e duas réplicas. Medir contas pequenas separadamente da conta dominante. |

Acompanhar p95 de leitura (300 ms), escrita (500 ms), consulta pesada (1.500 ms) e mensagem interna (2 s). Medir idade do trabalho pronto, excluindo esperas programadas, contra a meta de 5 s nas filas prioritárias. Alertar para falhas permanentes a partir de 1%, qualquer duplicidade de efeito ou quebra de isolamento. Separar tempo até publicar, tempo bloqueado pelo destino, tempo de execução e duração até o aceite. Usar [saúde das filas](../infra/queue-health.sql), [linha de base dos eventos](../infra/event-baseline.sql) e [diagnóstico por conta](../infra/operation-health.sql). O perfil curto não valida saturação, distribuição entre réplicas ou disponibilidade mensal.
