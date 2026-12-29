# Caderno de ensaios

[Voltar ao parecer](README.md) · [Matriz de módulos](modulos.md)

## O que foi testado

Base local `codex/kacto-operacao` em `2889469e`, nove commits após o `develop` local em `8a1b14fb`. Node 26.13.0, Yarn 1.22.22, Go 1.27.4, PostgreSQL 15 com pgvector e Redis 8 em contêineres descartáveis. O runner do Playwright usa uma pilha própria com Redis 7. O conector usou outro banco separado do banco dos testes Node. As portas foram verificadas antes do runner de navegador, que limpa os recursos de E2E no início e no fim.

| Verificação | Resultado | Interpretação |
|---|---|---|
| Migrações no banco vazio | 68 concluídas | Não mede migração concorrente com escrita numa base cheia. |
| API Vitest, inclusive specs de PostgreSQL e Redis habilitadas | 7.396 passaram em 761 arquivos | 243,80 s. Inclui reserva concorrente, mudança de dono, reenvio e isolamento. |
| Web Vitest | 2.238 passaram e 1 falhou em 272 arquivos | O mesmo `UnreadDot` está em dois registros do catálogo. |
| Playwright em Chromium | 149 passaram | 5,9 min de suíte. Inclui operação, inbox, pipeline, templates e base de conhecimento, com integrações simuladas. |
| Conector `go test -race -count=1 -p 1 ./...` | 9 pacotes passaram | Inclui persistência e outbox. Sem sessão física de WhatsApp. |
| `yarn type-check` | 5 tarefas concluídas, uma em cache | Inclui os tipos dos E2E. |
| Build de produção web e lint web | Passaram | 12 arquivos JS citados no HTML, 2.531.469 bytes somados, 745.137 bytes após gzip nível 6 por arquivo. É inventário de scripts/preloads, não uma medição de rede ou de renderização. |
| ESLint API em modo de leitura | 95 erros de formatação corrigíveis, 62 avisos | Usei `ESLINT_USE_FLAT_CONFIG=false ./node_modules/.bin/eslint . --ext .ts` em apps/api. O script do pacote usa `--fix` e mudaria os arquivos. |
| Laboratório adicional | 5 sondas executadas, mais o plano SQL | Uma sonda que conclui pode ter reproduzido o defeito. Seus registros mostram o comportamento observado. |

O teste que falhou é [useCatalog.spec.ts, linha 27](../../apps/web/src/modules/development/presentation/hooks/useCatalog.spec.ts#L27). Encontrou 116 entradas para 115 nomes únicos. [BrandMark](../../apps/web/src/shared/components/layout/BrandMark.catalog.tsx#L52) e [AssigneeMenu](../../apps/web/src/shared/components/ui/AssigneeMenu.catalog.tsx#L258) registram o mesmo componente. O exemplo pode permanecer nos dois. O registro canônico precisa ser único. O teste falha antes das demais comparações daquele caso, que precisam ser executadas após o ajuste.

## Laboratório reproduzível

Os arquivos nesta pasta são diagnósticos complementares e não são automaticamente executados pela suíte. Use apenas um banco descartável. O script cria uma pasta temporária na árvore de testes, roda o Vitest e retira somente os arquivos temporários que criou. Os comandos abaixo partem da raiz do worktree com dependências instaladas, tipos compartilhados e Prisma gerados. Portas e nomes devem estar livres. A senha é aleatória e restrita a este ensaio.

```bash
set -eu
export POSTGRES_PASSWORD="$(openssl rand -hex 16)"
export DATABASE_URL="postgresql://postgres:$POSTGRES_PASSWORD@127.0.0.1:55496/audit_2889"
pg=$(docker run --rm -d -e POSTGRES_PASSWORD -e POSTGRES_DB=audit_2889 -p 127.0.0.1:55496:5432 pgvector/pgvector:pg15)
redis=$(docker run --rm -d -p 127.0.0.1:6398:6379 redis:8-alpine)
until docker exec "$pg" pg_isready -U postgres -d audit_2889 -h 127.0.0.1; do sleep 1; done
(cd apps/api && yarn prisma:deploy)
bash docs/auditoria-2889469e/ensaios/executar.sh
docker exec -i "$pg" psql -X -U postgres -d audit_2889 < docs/auditoria-2889469e/ensaios/plano.sql
docker stop "$pg" "$redis"
unset POSTGRES_PASSWORD DATABASE_URL
```

### 1. Descadastro durante o envio

[Experimento](ensaios/campanha.ts) com duas pessoas fictícias, repositórios Prisma, audiência real e `FakeEmailCampaignProvider`. Na primeira chamada do provedor, gravei uma supressão para o endereço seguinte. O repositório confirmou que a supressão existia no momento da segunda chamada. Mesmo assim, o provedor recebeu os dois endereços. Nenhum envio externo.

A [leitura da audiência](../../apps/api/src/modules/email-marketing/application/use-case/sends/send-account-emails.use-case.ts#L154) registra um retrato do lote. A [reserva do envio](../../apps/api/src/modules/email-marketing/infrastructure/repository/prisma-email-sends.repository.ts#L214) testa status do destinatário e da campanha, sem atualizar o retrato de supressões. O efeito observado existe mesmo com um único worker. O teste normal já cobre a supressão registrada antes do lote.

**Critério de correção.** Sob a mesma decisão de admissão, revalidar conta, campanha, contato ativo, endereço atual e ausência de supressão. Gravar o destinatário efetivo e o motivo ao pular. Testar a supressão concluída antes da admissão, a corrida simultânea e a alteração de endereço durante nova tentativa. Um envio já aceito pelo provedor é uma fronteira distinta. Não prometer cancelamento retroativo.

### 2. Operações simultâneas no CRM

[Experimento](ensaios/negocio.ts) com as funções reais de planejamento e execução das ações MCP, repositórios e histórico. A intercalação é controlada em código e usa origem de sistema. Não atravessa autenticação HTTP, despacho do OpenBot ou o controle de autoridade de um trabalho ativo.

- Planejar R$ 240 e uma etiqueta válida. Excluir a etiqueta. Executar. A operação rejeitou, mas `value_cents=24000` e o evento `deal.updated` permaneceram. [Duas operações separadas](../../apps/api/src/modules/public-api/application/action/deals.action.ts#L657) chamam casos de uso que abrem suas próprias transações.
- Conferir a versão e planejar R$ 400. Outra gravação colocou R$ 640. Uma segunda conferência explícita acusou `CONTEXT_STALE`. Ao continuar a primeira execução sem essa segunda conferência, o valor terminou em R$ 400 e `routing_version` ficou em zero durante as alterações de preço. Essa versão mede atribuição, etapa e status. [Trigger](../../apps/api/prisma/migrations/20270215000010_operation/migration.sql#L32).
- Planejar A → C com `fromStageId=A`. Mover A → B. Replanejar rejeitou o pedido antigo. Executá-lo diretamente moveu B → C. [O executor descarta a etapa esperada](../../apps/api/src/modules/public-api/application/action/deals.action.ts#L420). Em distribuição ativa há uma segunda verificação de autoridade que reduz a janela. A janela que interessa é depois da última verificação e antes da escrita.

**Critério de correção.** Testar os mesmos cenários com duas conexões e barreiras entre a última checagem e o primeiro UPDATE, inclusive na execução aprovada. Um conflito preserva o estado do vencedor, devolve um erro de negócio e não emite fato de alteração do perdedor. O registro da recusa pode permanecer na auditoria.

### 3. Retomada de importação

[Experimento](ensaios/importacao.ts) com um CSV de uma linha inédita. Injetei uma falha na primeira chamada de `recordBatch` depois de gravar o contato. Havia um contato e zero linhas processadas. Na retomada, um contato, uma linha, zero criações, uma atualização e estado `COMPLETED`. A deduplicação de pessoas funcionou. A classificação do resultado original foi perdida.

[O lote e o cursor são gravados em momentos diferentes](../../apps/api/src/modules/contacts/application/use-case/imports/run-contact-import.use-case.ts#L62). Persistir o resultado com a escrita, identificado por importação e posição, ou usar uma transação curta para uma unidade inteira. Validar arquivo com linha repetida, cancelamento durante lote e reinício em cada fronteira. O relatório final e os eventos devem ser equivalentes à execução sem interrupção.

### 4. Contexto de contato

[Experimento](ensaios/contexto.ts) com cinco modelos de oito campos preenchidos. Instrumentei `pg.Client.query` e as funções `head` e `find`. As chamadas incluem comandos auxiliares do driver. A contagem de chamadas permaneceu igual nas três rodadas. A medição exclui transporte HTTP, cliente MCP, LLM e autenticação. Três rodadas locais tiveram cargas de máquina diferentes. A terceira foi a validação final dos scripts, sem as suítes completas em paralelo. Os valores de tempo não são capacidade de produção.

| Leitura por chamada | Amostras por rodada | Chamadas ao driver | head / find | p95 em ms, rodadas 1 / 2 / 3 |
|---|---:|---:|---:|---:|
| Cinco modelos, cache vazio | 1 | 36 | 6 / 5 | Uma leitura por rodada, 33,5 / 56,0 / 22,2 |
| Mesmos campos, Redis quente | 50 | 1 | 1 / 0 | 4,0 / 10,6 / 1,7 |
| Mesma versão com `since` | 50 | 1 | 1 / 0 | 4,9 / 15,2 / 1,2 |
| Um campo por ID, Redis quente | 50 | 1 | 1 / 0 | 3,5 / 9,9 / 1,0 |
| Perfil isolado | 50 | 1 | 1 / 0 | 1,5 / 8,6 / 0,5 |
| Cinco modelos, cliente Redis desconectado | 20 | 36 | 6 / 5 | 13,5 / 54,2 / 5,9 |

Uma alteração fora dos 30 itens visíveis manteve `more=true` na projeção original e a releitura incremental devolveu `unchanged=true`. A consulta explícita do campo trouxe o novo valor B. Isso é coerente com o hash da projeção. Seria incorreto inferir que o registro inteiro está igual. Também confirmei que uma mudança de nome invalida a versão do perfil.

**Critério de correção.** Uma consulta de dependências, uma leitura em conjunto e uma confirmação compartilhada para os blocos caros, com número de idas ao banco independente do número de modelos. Medir SQL real e aproveitar a mesma validação apenas para dados do mesmo retrato. Validar edição, remoção e ocultação durante o preenchimento, falha de Redis e 20 requisições simultâneas em duas instâncias. Tratar tempo limite de Redis separadamente de desconexão imediata.

### 5. Sincronização manual de histórico

[Experimento](ensaios/sincronizacao.ts) com dois `HistorySyncTracker` e um repositório simulado compartilhado. Uma instância rejeitou a segunda criação local. A outra aceitou o mesmo dispositivo e gerou um identificador diferente. Isto reproduz a limitação do rastreador em memória. Não houve dois aparelhos conectados. Repetir com duas APIs e um conector simulado ao implementar a reserva durável.

### 6. Consulta de autoridade em conta com volume

[SQL reproduzível](ensaios/plano.sql) em tabela temporária que copiou estrutura e índices de `account_event`. Cem mil eventos publicados, uma conta, 75 mil mensagens recebidas e 25 mil atualizações de negócio. Plano genérico parametrizado. Busquei uma mensagem mais nova para um chat em que não havia nenhuma. Esse é o predicado de [checkOperation](../../apps/api/src/modules/ai-actions/infrastructure/repository/check-operation.ts#L118), sem o restante do MCP.

| Variante | Plano | Blocos locais por consulta | Tempos das duas execuções |
|---|---|---:|---|
| Índices atuais | Seq Scan, 100.000 linhas descartadas | 4.348 | 43,267 e 26,034 ms |
| B-tree experimental em `(account_id, chat_id, type, ordinal)` | Index Scan | 3 | 0,045 e 0,012 ms |

O índice ocupou 11 MB na amostra. O experimento terminou em rollback. Nenhuma migração foi aplicada ao produto. Comparar também a versão com `WHERE chat_id IS NOT NULL`, medir custo de inserção, WAL, planos com várias contas e retenção real. Uma cláusula parcial pelo tipo do evento precisa ser reconhecível pelo planejador com parâmetros. [EXPLAIN](https://www.postgresql.org/docs/15/using-explain.html) · [Índices multicoluna](https://www.postgresql.org/docs/15/indexes-multicolumn.html) · [Predicados de índices parciais](https://www.postgresql.org/docs/15/indexes-partial.html).
