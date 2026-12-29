# Pingo · Implementação do plano de arquitetura

Worktree `pingo-operacao`, branch `codex/pingo-operacao`, com base em `2889469e`. O [parecer](README.md) e as medições originais descrevem a situação anterior. Esta página registra as mudanças no código e o alcance dos novos testes locais. Não houve publicação em produção, ativação de regras de contas ou envio para destinatários reais.

## Resultado da rodada

| Validação | Resultado |
|---|---|
| API com PostgreSQL e Redis | 7.412 testes em 768 arquivos |
| Web | 2.240 testes em 272 arquivos |
| Navegador com catálogo de desenvolvimento | 149 cenários aprovados |
| Navegador com build de produção | 14 cenários aprovados |
| Tipos, builds de API e web, lint | Passaram. A API ainda tem 62 avisos, dos quais 51 são usos explícitos de \`any\` e 11 são variáveis sem uso. |
| Migrações e restauração local | Prisma sem diferença de esquema. O banco restaurado conservou a sequência de eventos e a fila. |

O catálogo é exclusivo do ambiente de desenvolvimento. A primeira execução tentou acessá-lo em produção. A CI agora roda o conjunto completo em desenvolvimento e repete as rotas críticas com o build de produção.

## Como a decisão chega ao efeito

```mermaid
flowchart TD
  E[Chat, funil ou campanha] --> F[Fato da conta com correlação]
  F --> D[Decisão por origem, escopo e papel]
  D -->|Comparação| C[Manter entregas atuais e registrar previsão]
  D -->|Humano, empate ou bloqueio| R[Revisar motivo]
  D -->|Ativo| W[Trabalho do responsável]
  W --> H[Webhook ou retirada pelo agente]
  H --> X[context_get com blocos e versões]
  X --> M[MCP verifica permissão e intenção]
  M -->|Exige autorização| A[Congelar pedido para aprovação]
  A --> V[Conferir política e dependências]
  M -->|Direto| I[Persistir execução antes do efeito]
  I --> V
  V -->|Revisão inválida| R
  V -->|Negócio| T[Transação de dados e histórico]
  V -->|Envio| P[Admitir e identificar tentativa]
  P -->|Resultado desconhecido| U[Conciliação humana]
  P -->|Confirmado| S[Histórico e aviso SSE]
  T --> S
```

A previsão de sobreposição compara duas regras por vez. A decisão efetiva também considera os demais candidatos, o dono atual, a intervenção humana e as transferências. O modo de comparação preserva as entregas anteriores. Use pausa explícita para conter um incidente. A interface permanece em Agentes e Histórico.

## Os 14 passos

| Passo | Mudança | Como conferir |
|---|---|---|
| 0 | Um registro canônico de UnreadDot, lint sem escrita e regressões em PostgreSQL | Catálogo, lint, testes de arquitetura e testes de navegador |
| 1 | A admissão bloqueia destinatário, campanha e contato e verifica a supressão antes de iniciar o envio. Um endereço alterado depois do início impede redirecionar a tentativa. | [Campanha](../../apps/api/src/test/roadmap-campanha.db.spec.ts) exercita pausa, troca de endereço e descadastro de B durante A |
| 2 | O comando do funil grava preço, etiquetas e fatos em uma transação. O editor envia uma requisição conjunta quando ambos mudam. | [Comando](../../apps/api/src/modules/pipeline/application/service/deal-command.ts) e [testes dos três caminhos](../../apps/api/src/test/roadmap-negocio.db.spec.ts) |
| 3 | A edição do negócio verifica a versão de roteamento, política, vínculo, etapa, status, valor e dependências selecionadas sob bloqueio. | Duas decisões de preço, ida e volta de etapa, troca de política na aprovação e contato substituído |
| 4 | A execução direta deixa uma intenção durável antes do efeito. A repetição com argumentos diferentes gera `INTENT_CONFLICT`. | [Queda em processo isolado](ensaios/queda.cjs) e índice único parcial por conta |
| 5 | Importação mantém recibo por unidade de escrita e cursor por lote. A sincronização manual reserva o dispositivo no PostgreSQL por cinco minutos renováveis. | Retomada após morte do processo, disputa de réplicas, cancelamento remoto e expiração |
| 6 | Índice composto por conta, chat, tipo e ordinal, com criação concorrente. Orçamento de conexões por réplica no runbook. | [Comparativo de 24 casos](ensaios/postgres.jsonl) e [script](../../scripts/benchmark-events.cjs) |
| 7 | Modelos ausentes são lidos em lote e validados em conjunto. Páginas de campos têm cursor e a versão inclui alterações seguintes. | [Teste de 40 campos em cinco modelos](../../apps/api/src/test/roadmap-contexto.db.spec.ts) e [contrato de contexto](../contexto-agentes.md) |
| 8 | Cache de contexto separado e descartável, Redis principal com noeviction. A admissão limita montagens simultâneas e agrupa requisições idênticas por leitor. | [Ensaio de dois processos](ensaios/redis.sh) e métricas de espera, quantidade, ocupação e expulsões |
| 9 | Correlação na fila e nos fatos. A consulta de operação relaciona evento, decisão, trabalho, ação e resultado por IDs da conta. | [SQL de diagnóstico](../../infra/operation-health.sql) e [triagem](../../infra/RUNBOOK.md#triage-by-account) |
| 10 | Um executável com três funções, prontidão dependente de banco e registro dos consumidores, manutenção diária com checkpoint. | [Procedimento de implantação](../../infra/RUNBOOK.md#process-roles) e testes de retomada |
| 11 | O editor mostra o modo em vigor e simula interseções de canal, dispositivo, campanha, funil e etapa. O histórico mostra papel e justificativa disponíveis. | [Editor](../../apps/web/src/modules/ai-actions/presentation/components/RoutingEditor.tsx) e [teste de escopo](../../apps/api/src/modules/ai-actions/domain/value-object/rule-overlaps.spec.ts) |
| 12 | O painel reconcilia a primeira conexão e a retomada SSE. Invalidações são agrupadas e o aviso sonoro depende da entrada de uma pendência. | [Testes React](../../apps/web/src/modules/ai-actions/presentation/hooks/useAiActions.spec.tsx). Sem consulta periódica das pendências |
| 13 | A edição composta e a movimentação ficam no domínio de pipeline. Pedidos congelados têm versão, erros compartilhados têm três traduções e o teste de ciclos cobre os módulos de negócio. | CI separa o catálogo de desenvolvimento das medições do build de produção |

## Contrato de repetição

- Para um trabalho recebido use o mesmo `workId`. Para uma ação direta avulsa forneça `intentId` estável e único por agente. Nas ferramentas que já pedem `idempotencyKey`, ele serve de identidade quando `intentId` é omitido. Mantenha a mesma ferramenta, dados e condição. Uma chave omitida nos dois campos identifica apenas a execução registrada no servidor e não permite reconhecer outra requisição avulsa.
- Um retorno `executing` ou `unconfirmed` exige aguardar ou conciliar com o provedor pelo ID original. Nunca troque a chave para forçar uma nova tentativa. A conciliação deve registrar o resultado pelo Histórico. O ID do destinatário continua sendo a chave da campanha.
- `CONTEXT_STALE` indica fatos que precisam ser relidos. `AGENT_NOT_ASSIGNEE` exige verificar a distribuição e o responsável. A transação de negócio não engloba chamadas de rede. Contato, campos personalizados e notas salvos em operações separadas no editor têm seus próprios limites transacionais.

## Evidência de laboratório

- PostgreSQL 15 com pgvector, Redis descartável e dados sintéticos. Em cinco modelos houve três consultas ao driver com cache frio, uma com cache aquecido e três com o cache indisponível. O p95 em 50 leituras aquecidas foi 1,6 ms. A alteração depois dos 30 primeiros itens ficou visível na versão e na página seguinte.
- Dois processos, 20 leituras simultâneas de uma chave por processo e atraso de 35 ms na leitura de revisão. Cada processo fez 3, 1, 3, 3 e 1 consultas nas fases fria, aquecida, sem Redis, primeira após reinício e aquecida novamente. O contador no Redis principal seguiu de 1 para 2. Outra conta não leu o contato. O limite é local a cada processo e conta montagens, não conexões SQL.
- 10 mil contatos em 53,1 s e três turnos. As contagens de contatos gravados, linhas criadas e linhas processadas bateram. O p95 da consulta de uma linha de chat de outra conta foi 2,60 ms em 100 leituras antes e 0,65 ms em 3.526 durante o teste. O aquecimento e os tamanhos de amostra diferentes impedem inferir ganho. O teste mede acesso ao registro, sem transporte de mensagens.
- Em 1 milhão de fatos, a busca sem mensagem posterior da conta dominante caiu de 53.531 para 6 blocos e de 167,515 para 0,307 ms no p95. O índice parcial ainda leu 53.532 blocos no plano genérico. A busca positiva variou de 0,353 a 0,357 ms. O índice composto usou 115.253.248 bytes. Na amostra de 5 mil inserções a vazão caiu de 44.190 para 41.894 linhas/s. WAL é uma medida da instância e pode incluir outras transações.
- Dois processos filhos encerrados por SIGKILL. Dois contatos gravados antes do avanço do cursor foram contabilizados uma vez cada. O provedor local registrou um único recibo antes da queda. A repetição encontrou a execução original e o verificador de interrupções a marcou como incerta com relógio avançado.
- Banco limpo com as três migrações aplicadas e diferença de schema vazia. A prontidão retornou 200 nos três modos. O worker retornou 404 para a rota de aplicação. Todos encerraram com código zero sob SIGTERM.
- Restaurei um dump de \`audit_roles\` em \`audit_restore\` sem workers ativos. Nas duas bases, a [cadeia sintética](ensaios/trace.sql) retornou o mesmo evento, revisão, agente, trabalho, ação e evento de resultado. Permaneceram 20 jobs do pg-boss, um checkpoint e zero eventos sem publicação. Consultar o mesmo evento com outra conta não retornou a cadeia.
- Em Chromium, Agentes, Chat e Funil carregaram 3.891.378 bytes de JS decodificado por navegação, em 906–916 ms até o ponto verificado. O funil usa cartões de teste. Os limites iniciais de CI são 4 MiB e 12 s. O JS já ocupa cerca de 93% do limite e merece acompanhamento.

## Como repetir em ambiente descartável

Use os serviços locais de [ensaios](ensaios.md). Reserve o banco `audit_2889` na porta 55496 e o Redis na 6398. Exporte DATABASE_URL somente no shell de testes. O segundo Redis usa a porta 6397 durante o teste de falha. Prepare também o banco vazio `audit_roles` no mesmo servidor para o ensaio de queda. Use migrações e build da branch.

```sh
yarn shared:build
yarn workspace @pingo/api prisma migrate deploy
yarn workspace @pingo/api build
bash docs/auditoria-2889469e/ensaios/executar.sh
bash docs/auditoria-2889469e/ensaios/redis.sh
node scripts/benchmark-events.cjs
(
  export DATABASE_URL="${DATABASE_URL%/*}/audit_roles"
  yarn workspace @pingo/api prisma migrate deploy
  node docs/auditoria-2889469e/ensaios/queda.cjs
)
yarn type-check
yarn lint
yarn build:web
API_TEST_DATABASE_URL="$DATABASE_URL" API_TEST_REDIS_PORT=6398 REDIS_PORT=6398 REDIS_HOST=127.0.0.1 REDIS_DB=6 JEV_API_KEY='' yarn workspace @pingo/api test --maxWorkers=1 --minWorkers=1
yarn workspace @pingo/web test --maxWorkers=2 --minWorkers=1
yarn workspace @pingo/web test:e2e
E2E_PRODUCTION=1 yarn workspace @pingo/web test:e2e ai-actions/operation.spec pipeline/volume.spec conversations/inbox-reply.spec
```

O teste de restauração usa uma base descartável com as migrações aplicadas e um worker já encerrado. Após o teste de queda, carregue [trace.sql](ensaios/trace.sql) em \`audit_roles\` vazio e restaure a saída de \`pg_dump -Fc\` em um novo banco \`audit_restore\` com \`pg_restore --no-owner --exit-on-error\`. Mantenha os processos consumidores desligados no destino. Em cada base, execute [operation-health.sql](../../infra/operation-health.sql) com as variáveis do psql \`account_id=audit-only\` e \`event_id=event-lab\`. Só prossiga depois de conciliar os eventos pendentes e as tentativas incertas.

## Limites de liberação

`JEV_API_KEY` é opcional no servidor e fica fora do frontend. A chave estava vazia durante os testes. Não houve chamadas reais ao Jev, ao OpenBot ou a canais de clientes nesta rodada. Não há medição de tokens reais de modelos, de latência de rede dos provedores nem de restauração de um backup de produção. Os limites de carga são referências locais. Antes de expandir a ativação, verifique sinais de entrega e incidentes por origem em uma conta controlada. O SQL fornece diagnóstico sob demanda e as métricas OpenTelemetry precisam de um coletor configurado no ambiente.
