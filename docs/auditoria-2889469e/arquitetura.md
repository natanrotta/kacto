# Arquitetura atual e direção técnica

[Voltar ao parecer](README.md) · [Provas e medições](ensaios.md) · [Ordem de entrega](roadmap.md)

## O caminho que existe

```mermaid
flowchart TD
  QR[WhatsApp QR] --> G[Conector Go]
  M[WhatsApp oficial, Instagram, e-mail] --> EXT[Adaptadores Node]
  EXT -->|quando há trabalho adiado| IN[(event_inbox)]
  IN --> EXT
  G --> D[(PostgreSQL)]
  EXT --> D
  UI[Painel React] --> API[API do Kacto]
  API --> CRM[Casos de uso e transações]
  CRM --> D
  D --> EV[(account_event)]
  EV --> R[Distribuição da conta]
  R --> W[Webhook geral]
  R --> A[Seleção de agentes]
  A -->|evento coberto| T[Decisão e eventual reserva]
  T --> J[(agent_work)]
  A -->|outras assinaturas| J
  J --> Q[pg-boss e entregas]
  Q --> O[OpenBot ou consumidor MCP]
  O --> C[context_get]
  C --> D
  C --> K[(Redis por bloco)]
  O --> X[Ação MCP com trabalho]
  X --> F{Política e autoridade}
  F -->|aprovável| H[Revisão humana]
  H -->|aprovada e revalidada| CRM
  F -->|direta e permitida| CRM
  F -->|recusada| L[Auditoria]
  D -. aviso de atualização .-> S[LISTEN e SSE]
  S --> UI
```

O diagrama resume os caminhos principais. Há também eventos de dispositivo, notificações internas e respostas de ações. A seta do banco para o log representa gravação transacional nos fluxos que a implementam. O webhook geral pode entregar o mesmo fato a uma integração paralela. Se ela também executa ações, precisa passar pela mesma autoridade de negócio para que a coordenação seja efetiva.

## 1. Dados e transações

A instalação descartável ficou com 85 modelos no schema Prisma. No schema público migrado contei 127 chaves estrangeiras, 65 restrições CHECK, 49 triggers não internos e 322 índices, incluindo os de unicidade. São objetos com papéis diferentes. Para investigar uma regra, ler o Prisma isoladamente omite comportamentos reais de retenção, reserva e notificação.

[Esquema](../../apps/api/prisma/schema.prisma) · [Migrações](../../apps/api/prisma/migrations) · [Operação transacional do CRM](../../apps/api/src/modules/pipeline/infrastructure/repository/deal-transaction.ts) · [Tratamento de deadlock](../../apps/api/src/core/database/transaction.ts)

**Padrão sugerido para comandos de negócio.** O módulo dono recebe a intenção completa, uma chave de repetição e as condições observadas. Ele controla o início e o fim da transação. Restrições de uma linha devem ir ao banco quando possível. Regras envolvendo várias linhas exigem disciplina de ordem dos locks, leitura coerente e teste de concorrência. O PostgreSQL permite reavaliar condições sobre a linha atualizada. A aplicação precisa incluir a condição que realmente pode invalidar a decisão. [Isolamento do PostgreSQL](https://www.postgresql.org/docs/15/transaction-iso.html) · [Bloqueios](https://www.postgresql.org/docs/15/explicit-locking.html) · [Transações no Prisma](https://www.prisma.io/docs/orm/v7/prisma-client/queries/transactions).

```mermaid
flowchart LR
  I[Intenção com chave] --> K{Já executada?}
  K -->|sim, mesmo escopo| P[Retornar resultado autorizado]
  K -->|nova| TX
  subgraph TX[Transação curta no Kacto]
    V[Revalidar conta, dono e fatos] --> B{Ainda válido?}
    B -->|sim| E[Aplicar o conjunto de mudanças]
    E --> A[Gravar histórico e efeito pendente]
  end
  B -->|não| N[Conflito e nova leitura]
  A --> C[Commit]
  C --> W[Worker ou resposta local]
  W --> R{Resposta externa conhecida?}
  R -->|sim| F[Concluir e registrar resultado]
  R -->|não| U[Reconciliar antes de repetir]
```

Para editar negócio, uma única transação deve validar as tags da conta, ler e bloquear o negócio, validar o dono e a vigência do preço, fazer as alterações e anexar os eventos. Uma comparação de versão da linha de negócio não detecta, por si, a mudança de uma tag numa tabela de relacionamento ou uma resposta personalizada em outro registro. Definir revisões das dependências relevantes ou proteger a leitura e a alteração em ordem consistente. Um novo vínculo inserido em paralelo também precisa obedecer ao protocolo de escrita. Repetir em deadlock só quando tudo o que será repetido estiver dentro do banco.

Ao enviar para fora, persistir a intenção e confirmar a transação antes da rede. O destinatário, o identificador lógico do envio e a revisão aprovada devem permanecer correlacionados. Se o efeito já pode ter ocorrido, buscar confirmação, deduplicar pelo mecanismo do parceiro ou encaminhar para revisão. A propriedade “um job em execução” é insuficiente para provar “o cliente recebeu uma vez”. [Transactional outbox da AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html).

**Operação de dados.** Para cada tabela grande, registrar responsável, crescimento por conta, retenção, restauração e consultas dominantes. Priorizar `message`, `account_event`, `webhook_delivery`, `agent_work`, `ai_action` e `document_chunk`. Medir leituras e custo de escrita com [pg_stat_statements](https://www.postgresql.org/docs/15/pgstatstatements.html), planos parametrizados, WAL e filas de autovacuum. O [plano de 100 mil eventos](ensaios.md) é uma hipótese forte de índice. Só considerar particionamento após demonstrar que retenção e manutenção se tornaram o gargalo.

## 2. Eventos e garantias

| Registro ou sinal | Autoridade | Recuperação e cuidado |
|---|---|---|
| Entrada externa adiada | [EventInbox](../../apps/api/src/core/database/event-inbox.ts) armazena a entrada e usa uma chave opaca na fila. | Reserva de 120 s, contagem limitada, nova tentativa após 30 s para estado de espera e expiração após um dia. Estados terminais removem o corpo. Inspecionar motivo sem copiar conteúdo sensível. |
| Fato da conta | [appendAccountEvents](../../apps/api/src/core/database/append-account-event.ts) inclui origem, ator, assunto e vínculos. Contrato inválido pode cair em quarentena. | Numerar no relay após confirmação e consumir por `seq`. Separar momento do fato, ordem interna e momento da publicação. Um ID ou horário de origem não resolve todas as corridas. |
| Reserva e trabalho | [Relay](../../apps/api/src/modules/webhooks/infrastructure/repository/prisma-account-event-relay.repository.ts) confirma a decisão e reúne fatos por assunto. | `eventId` descreve o fato. `workId` descreve a tarefa agrupada. Uma tentativa de webhook ou uma ação não equivale a nenhum dos dois. |
| Webhook de saída | [Entrega por linha](../../apps/api/src/modules/webhooks/application/service/line-deliverer.ts) usa reserva e resolução de destino a cada tentativa. | Orçamento e classificação de falha por alvo. Um retorno HTTP indica aceitação do transporte. Observar confirmação e execução separadamente. |
| Aviso no painel | [Listener](../../apps/api/src/modules/events/infrastructure/provider/pg-live-events.listener.ts) e [controlador SSE](../../apps/api/src/modules/events/infrastructure/controller/live-events.controller.ts). | Um cliente pode não ver um aviso. Reconectar, reler o mínimo consistente e não reproduzir sons antigos. |

O PostgreSQL entrega notificações depois do commit e pode reunir avisos iguais da mesma transação. Para começar a acompanhar uma fonte com segurança, estabelecer a assinatura e então reconciliar o estado. O Kacto deve continuar a usar o registro durável para recuperar perdas. [NOTIFY](https://www.postgresql.org/docs/15/sql-notify.html) · [LISTEN](https://www.postgresql.org/docs/15/sql-listen.html).

**Mudança proposta.** Documentar versão do contrato por tipo, compatibilidade de leitores, causa original e correlação entre entrada, evento, decisão, trabalho, ação e envio. Reutilizar identificadores que já existem, inclusive origem e `aiActionId`. Um trabalho agregado pode ter várias causas. Manter os vínculos em vez de sobrescrever tudo pelo último evento. Guardar motivos de quarentena e uma forma explícita de recompor a partir da origem quando o payload já expirou. Se não houver material para replay, mostrar essa limitação ao operador.

**Retenção.** A [rotina diária](../../apps/api/src/core/service/background/daily.ts) e a [limpeza de fatos](../../apps/api/src/modules/activity/infrastructure/repository/prisma-account-event-feed.repository.ts#L195) têm janelas distintas. Os fatos `chat.message%` e `email.%` expiram em 30 dias. A decisão está ligada ao evento com exclusão em cascata. Uma mensagem persistida pode sobreviver à explicação de quem foi escolhido. Estabelecer o prazo de auditoria necessário e testar um trabalho ainda aberto ou aprovado após a expiração. Quando exigido, preservar só a decisão mínima, versão e motivo por prazo definido.

## 3. Filas, processos e capacidade

O [bootstrap](../../apps/api/src/core/service/background/background-jobs.ts) inicia consumidores no processo da API. O [adaptador pg-boss](../../apps/api/src/core/provider/queue/pg-boss-job-queue.ts) define chave por trabalho, política `stately`, limite de repetição 3, validade de 300 s e descarte dos concluídos após um dia. Há também limites de negócio. O webhook pode ter até três tentativas por ciclo. Não multiplicar esses números mecanicamente. O job pode apenas mandar o consumidor inspecionar um registro, e o registro pode já estar liquidado.

| Grupo | Como acorda | Verificação prioritária |
|---|---|---|
| Entrada adiada, relay, webhooks e agentes | Inserção, aviso e job de vencimento. Varreduras periódicas recuperam trabalho perdido. | Derrubar o processo após commit e antes da solicitação de trabalho. Inspecionar idade do item, tentativas, progresso das demais contas e duplicação. |
| Campanhas e agendamentos | Hora, retomada, fila e reserva de envio. | Conferir permissão e destinatário na admissão. Injetar timeout após aceite, cancelamento e limite diário. |
| Importações, bulk e campos | Progresso por lote, item ou modelo. | Interromper antes e depois do cursor. O progresso e a classificação devem corresponder aos efeitos já gravados. |
| Base de conhecimento, mídia e perfil de dispositivo | Processamento assíncrono com estado de domínio. | Interromper durante extração e trocar a origem durante processamento. O resultado antigo não substitui a revisão atual. |
| Espera de resposta, avisos e tarefas diárias | Relógio para vencimentos e manutenção. | Medir atraso e última conclusão. O timer diário local depende de um processo ativo no horário e usa trava em transação de até 30 minutos. Avaliar agendamento persistente por tarefa e data. |
| Histórico manual e conector | O histórico manual é local à API. A saída QR fica no Go. | Tornar o histórico recuperável. Testar rollout com envio em voo. O worker Go admite até 3 min de envio, o processo aguarda até 25 s e o Compose oferece 45 s. Uma interrupção pode deixar resultado incerto. |

[Conector](../../apps/connector/cmd/connector/main.go#L27) · [Worker de saída](../../apps/connector/internal/outbox/worker.go#L54) · [Configuração de produção](../../infra/app/docker-compose.prod.yml) · [Rastreador manual](../../apps/api/src/modules/devices/application/service/history-sync-tracker.service.ts).

**Orçamento de banco.** Por réplica, os três limites configuráveis ou definidos no código somam até 32 conexões de pool com os padrões atuais. São 20 de Prisma, quatro do pg-boss e oito de admissão. Adicionar conexões dedicadas de escuta, conector, manutenção e reserva operacional. Por exemplo, seis processos com os três pools nos máximos somariam 192 antes desses adicionais. Isso é um teto possível. O [runbook](../../infra/RUNBOOK.md#L413) menciona 100 e o [Compose de dados](../../infra/data/docker-compose.data.yml#L32) configura 200. Confirmar o valor implantado e unificar o cálculo.

**Evolução.** Manter [pg-boss](https://github.com/timgit/pg-boss). Dar ao mesmo binário perfis de inicialização HTTP, trabalhadores e combinado local. Orçar a soma de pools antes de escalar processos. [O relay](../../apps/api/src/modules/webhooks/infrastructure/job/account-events.job.ts) permite quatro distribuições e 32 entregas simultâneas por processo. A fila de agentes permite oito inspeções simultâneas. Isso não exige uma conexão exclusiva por operação de rede. Medir tempo à espera do pool, idade do item vencido mais antigo, vazão por conta e saturação antes de mudar paralelismo. O limite por grupo só ajuda quando o payload carrega o identificador da conta que o adaptador reconhece.

**Node.js.** Medir atraso do event loop e utilização no processo que atende HTTP e no que processa lotes. O [importador](../../apps/api/src/modules/contacts/application/use-case/imports/run-contact-import.use-case.ts) lê e interpreta o arquivo a cada turno, antes de iniciar seu orçamento de 20 s. Há limite de 5 MiB e 10 mil linhas. Medir custo com arquivo máximo e reutilizar staging paginado, se necessário. Usar pool de threads para CPU comprovadamente cara. Para espera em SQL e chamadas remotas, priorizar limites de concorrência, cancelamento e tempo máximo. [Guia do Node](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop) · [perf_hooks](https://nodejs.org/api/perf_hooks.html) · [worker_threads](https://nodejs.org/api/worker_threads.html) · [Piscina](https://github.com/piscinajs/piscina).

## 4. Processo decisório

Um evento pode produzir observação, trabalho acionável ou revisão. A [matriz](eventos.md) descreve quais combinações existem hoje. A proposta é declarar o alcance no próprio trabalho e validá-lo no servidor. Exemplo em português para um agente que recebeu um clique de campanha.

> Você pode enriquecer o contato vinculado. O clique não autoriza abrir uma conversa. Se houver pedido explícito de atendimento, aguarde o evento do canal.

No protocolo, o equivalente caberia em dados compactos com assunto, identificador da decisão, revisão de regras, operações elegíveis, motivos de restrição e validade. Esses dados orientam o agente. O servidor sempre recalcula a permissão que vale na gravação. O perfil de ferramentas continua enxuto.

**Exclusividade por recurso.** A conversa tem um responsável pela fala. Um negócio pode ter outro dono para a venda. A passagem conjunta precisa ser deliberada. Campanha, suporte e venda podem editar o mesmo contato. Resolver dois eventos diferentes corretamente ainda pode gerar duas propostas incompatíveis sobre um campo compartilhado. Usar revisão do campo ou grupo de campos e, para ações externas equivalentes, uma identidade de efeito ligada à intenção e ao destinatário. Não bloquear toda a conta e não impedir duas operações legítimas por coincidirem no texto.

**Quando usar Jev.** Primeiro resolver os casos determinísticos com dono humano, origem, canal, etapa e regra de repasse. Usar triagem semântica quando o mesmo número recebe tipos diferentes de pedido. Em empate real, Jev pode propor uma opção autorizada, justificar e transferir para revisão se faltar evidência. A resolução só vale se a versão, o responsável e o recurso continuarem vigentes. Medir percentual de triagens revertidas e respostas em duplicidade antes de elevar autonomia. Como contraponto de produto, o [Chatwoot](https://github.com/chatwoot/chatwoot) e sua [discussão sobre conversas sem dono](https://github.com/chatwoot/chatwoot/issues/10376) ajudam a revisar quando atribuir, manter ou devolver responsabilidade.

## 5. Contexto e cache

| Informação | Onde deve viver | Como manter válida |
|---|---|---|
| Dono, etapa, status, preço, consentimento e campos decisivos | Entidade de origem no PostgreSQL. | Revisão de negócio, condição no momento de gravar e regra de concorrência explícita. |
| Últimas mensagens e respostas dos modelos vinculados | Projeção transitória no Redis. | Hoje a conversa usa 15 min de ociosidade e máximo de 1 h. Campos usam 30 min e máximo de 2 h. Chaves incorporam dependências e escopo. |
| Resumos confirmados | Trabalho concluído do agente e assunto. | Consultar sob demanda, no máximo dois. Tratar como memória, nunca como prova de consentimento, pagamento ou preço atual. |
| Conhecimento da empresa | Documento e fragmentos por conta. | Manter fonte e versão do conteúdo. Se o documento fundamenta preço ou política, conferir a revisão antes de confirmar. |
| Estado de interação | React e cache de consultas conforme sessão. | Rascunho local, leitura do servidor por recurso e filtros, reconciliação por evento ou reconexão. |

**O que uma leitura economiza.** O [serviço](../../apps/api/src/modules/public-api/application/service/context.service.ts) primeiro lê a [projeção do PostgreSQL](../../apps/api/src/modules/public-api/infrastructure/provider/prisma-context-source.ts). Perfis e etiquetas baratos vêm dali. As revisões de mensagens e modelos permitem reaproveitar blocos no Redis. O serviço calcula o hash dos valores antes de omitir os blocos iguais em `since`. A economia medida é no que volta ao agente. O trabalho de identificar dependências continua e a leitura pode fazer outras consultas quando pedida. O [ensaio anterior](../contexto-agentes.md) comparou respostas de escopos diferentes. A economia de 83,9% daquela amostra não representa custo total por atendimento.

**Montagem e coerência.** Hoje cada modelo ausente no cache pode chamar o repositório e repetir a consulta inicial para validar o preenchimento. Reunir os modelos faltantes em uma consulta em lote ou um pequeno conjunto fixo de consultas. Uma leitura composta de histórico, campanhas e campos pode observar instantes diferentes. Para exibição, permitir projeções independentes. Para decisão, declarar as dependências necessárias e comparar as versões na escrita. Não manter transação aberta enquanto o modelo raciocina.

**Página e limite de tokens.** O perfil [agent](../../apps/api/src/modules/public-api/application/service/mcp-profile.ts) tem 16 ferramentas antes dos filtros. `view=available` informa modelos. Um modelo pode ter até 60 campos e a resposta modular retorna no máximo 30, sem cursor próprio. Por isso escolher o modelo ainda pode deixar IDs invisíveis. A saída usa [corte de texto](../../apps/api/src/modules/public-api/application/service/tool-answer.ts) por string. Uma única string curta não garante resposta total pequena. Adicionar descoberta paginada de ID, rótulo e tipo sem valor, cursor ordenado com revisão, indicação de truncamento por bloco e orçamento total de resposta. Para o agente, preferir o ID conhecido do campo. Uma decisão que precisa de um dado omitido deve parar e buscá-lo.

**Conhecimento.** O contexto com `knowledgeQuery` faz busca textual separada. `knowledge_search` pode recorrer à busca híbrida. A versão de um bloco de negócio não cobre uma política de preço recuperada da documentação. Devolver referência com revisão do arquivo e vincular decisões sensíveis a ela. O [repositório](../../apps/api/src/modules/ai/infrastructure/repository/prisma-knowledge.repository.ts#L98) já combina os rankings de texto e vetor num retrato consistente. Validar precisão por idioma, conta e documento antes de considerar índices aproximados. Usar [pgvector](https://github.com/pgvector/pgvector) como referência para comparar busca exata e aproximada.

**Redis.** O [cache](../../apps/api/src/modules/public-api/application/service/context-cache.ts) tem limite de idade e [renovação condicional](../../apps/api/src/core/provider/cache/redis-cache-provider.ts). [withCache](../../apps/api/src/shared/util/with-cache.ts) reúne montagens concorrentes na instância. A reserva distribuída de publicação evita que todos publiquem, mas concorrentes de outras réplicas ainda podem consultar o banco. Medir a amplificação em duas APIs. Renovar apenas próximo a um limiar se o custo do GET mais EVAL e reenvio do valor for relevante e a mudança de TTL efetivo for aceitável. Usar `xmin` apenas como marcador transitório, conforme as [colunas de sistema do PostgreSQL](https://www.postgresql.org/docs/15/ddl-system-columns.html).

O Compose configura Redis com 700 MB e `volatile-lru`. O [limitador](../../apps/api/src/core/http/middlewares/rate-limit-store.ts) e o cache usam a mesma configuração de servidor. Chaves expirantes de ambos concorrem por memória. Separar instâncias ou outro mecanismo durável para controles cuja perda não seja aceitável. Um prefixo ou número de banco lógico não reserva memória. Testar indisponibilidade, lentidão e pressão de memória separadamente. [Políticas de expulsão](https://redis.io/docs/latest/develop/reference/eviction/) · [Cache-aside](https://redis.io/docs/latest/develop/use-cases/cache-aside/).

## 6. React em tempo real

O projeto já usa [virtualização na conversa](../../apps/web/src/modules/conversations/presentation/components/MessageTimeline.tsx), [lista de chats](../../apps/web/src/modules/conversations/presentation/components/ChatListView.tsx) e [quadro](../../apps/web/src/modules/pipeline/presentation/components/StageColumn.tsx). Preservar o comportamento de scroll e arraste. Avaliar custo real com [React Profiler](https://react.dev/reference/react/Profiler) e rede antes de trocar bibliotecas. [React Virtuoso](https://github.com/petyosi/react-virtuoso) e o [exemplo de alturas dinâmicas do TanStack Virtual](https://github.com/TanStack/virtual/blob/main/examples/react/dynamic/src/main.tsx) permitem comparar estratégias.

- Manter o TanStack Query responsável pelos dados do servidor, chaves por recurso e filtros, limpeza nas mudanças de sessão e rascunho perto do formulário. Verificar eventos atrasados entre contas. [Chaves](https://tanstack.com/query/latest/docs/framework/react/guides/query-keys) · [Reaproveitamento estrutural](https://tanstack.com/query/latest/docs/framework/react/guides/render-optimizations).
- A primeira conexão bem-sucedida não causa reconciliação automática no [provider](../../apps/web/src/shared/contexts/LiveEventsProvider.tsx). Se o listener PostgreSQL já estiver ativo, um evento entre o primeiro GET e a inscrição dessa aba pode passar despercebido. Testar com duas abas e barreira artificial. Revalidar no primeiro `ready` se existir leitura iniciada antes da assinatura ou emitir uma revisão reconciliável.
- O [hook de ações](../../apps/web/src/modules/ai-actions/presentation/hooks/useAiActions.ts) ignora o fallback de 30 s da conexão compartilhada. Não há consulta periódica normal de pendências. Preservar isso. Em interrupção, explicitar “reconectando” e reconciliar sem som. Emitir som apenas em nova entrada e considerar deduplicação por aba ativa.
- No evento de ação, o hook invalida listas, agentes, detalhe e às vezes resumo. Isso não equivale sempre a quatro chamadas HTTP. Agrupar chaves afetadas no mesmo quadro de renderização e aplicar atualizações pontuais quando o evento trouxer dados suficientes. Medir requisições, cancelamentos e renderizações por rajada. [Invalidação no TanStack Query](https://tanstack.com/query/latest/docs/framework/react/guides/query-invalidation).
- Medir a rota de login e a primeira abertura do chat com cache vazio. O editor aparece entre os preloads do HTML produzido. Avaliar importação sob demanda e composição dos chunks, preservando a separação da galeria de desenvolvimento.

## 7. Diagnóstico de ponta a ponta

A [observação de jobs](../../apps/api/src/core/provider/queue/job-observation.ts) já registra idade, atraso, duração e tentativa. Estender a correlação do request para compromisso de negócio, fato, decisão, despacho, ferramenta e resultado. Tratar uma tarefa agregada com vários eventos como múltiplos vínculos na telemetria. [OpenTelemetry para Node](https://opentelemetry.io/docs/languages/js/instrumentation/) · [Mensageria](https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/) · [Implementação pública](https://github.com/open-telemetry/opentelemetry-js).

Indicadores essenciais incluem atraso descontando a espera intencional, trabalho vencido mais antigo, recusas por versão, empates, troca humana, incerteza de envio, chamadas SQL por bloco, respostas omitidas, custo por resolução e tempo até a pendência ficar visível. Usar rótulos de cardinalidade limitada para métricas. IDs ficam em trilhas de acesso controlado. Evitar texto de mensagem, corpo de webhook, dados pessoais, token ou credencial em métricas e logs. Uma ação real deve poder ser explicada com origem, regra, responsável, condição de validade, resultado e próximo passo.
