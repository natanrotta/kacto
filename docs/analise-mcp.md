# MCP do Kacto • diagnóstico e guia de operação

Para os contratos atuais de trabalho, administração, histórico e consumo, consulte [Operar o Kacto pelo MCP](mcp-operacao.md). Esta análise registra a revisão indicada abaixo.

A revisão considera `develop` em `64853e68`. Comparei o [catálogo](../apps/api/src/modules/public-api/infrastructure/provider/mcp-catalog.ts), as [rotas públicas](../apps/api/src/modules/public-api/infrastructure/route/public-api.routes.ts), os casos de uso do painel e as consultas que produzem os indicadores. Os testes usam dados sintéticos. As conclusões sobre desempenho descrevem o trabalho que a API faz por chamada. A latência em produção ainda precisa ser medida.

## O que mudou para o agente

Em relação a `develop`, o catálogo passou de 94 para **105 ferramentas** e de 2 para **7 prompts**. As 11 novas ferramentas são consultas. As 48 ações registradas em `AGENT_ACTIONS` continuam sob a política do agente. Há ainda quatro operações de controle de trabalho, ações e agendamentos. A disponibilidade efetiva depende da identidade e dos módulos.

| Pergunta | Como investigar | Erro que a mudança evita |
| --- | --- | --- |
| O cliente recebeu o envio? | `messages_status` com o dispositivo e o `messageId` do Kacto | Reenviar quando o provedor já pode ter aceitado a mensagem |
| Quanto trabalho foi concluído? | `reports_agent_work` com o início e o fim do período | Contar entregas de webhook como conclusões |
| O webhook chegou ao destino? | `work_attempts` com `workId` | Atribuir uma falha de transporte à decisão do agente |
| O que o agente tentou executar? | `work_executions`, depois `actions_get` se houver decisão pendente | Confundir ação solicitada com ação executada |

Os [prompts](../apps/api/src/modules/public-api/application/service/mcp-prompts.ts) são `service_review` para comparar atendimento entre semanas, `queue_review` para investigar a fila e `shift_review` para organizar a passagem de turno. Há ainda `team_review` para comparar a equipe e `sales_review` para investigar conversão e tempo por etapa. O servidor só oferece cada prompt quando todas as ferramentas necessárias estão disponíveis.

## Cobertura por área

| Área | O que já pode ser feito | Lacuna ou limite que ainda importa |
| --- | --- | --- |
| Descoberta | `account_overview` mostra apenas seções autorizadas. `devices_list` e `devices_capabilities` detalham os canais visíveis. | O painel descreve o catálogo completo. O cliente deve consultar `tools/list` da própria conexão para saber o que pode chamar. |
| Atendimento | `chats_list` filtra por responsável, período da última mensagem, situação da resposta e janela de atendimento. `messages_search` encontra a mensagem e `messages_list` lê o entorno. `chats_transcript` resume o texto com limite de tamanho. | Algumas operações, inclusive `chats_get`, `chats_waiting` e envio, ainda dependem do conjunto completo de módulos de canal. |
| Mensageria | Enviar, agendar, consultar status, ler mídia, responder a interações, marcar leitura e transferir atendimento. | A API pública também tem upload de mídia, reenvio e consulta de uma interação por ID. O MCP ainda não tem equivalentes diretos para esses três casos. |
| Contatos | Buscar, criar, atualizar, importar, aplicar etiquetas, consultar campos personalizados e acompanhar operações em lote. | `contacts_get` traz uma prévia. Use `contacts_chats`, `contacts_deals` e `contacts_history` para obter as páginas completas. |
| Comercial | Consultar funis, etapas, negócios, responsáveis, notas, histórico, motivos de perda, valores e movimentações. | `reports_stage_time` depende de eventos preservados. `reports_conversion` usa a origem do contato e as etiquetas atuais. |
| Campanhas | Gerenciar campanhas e modelos, acompanhar totais, entregas, aberturas e cliques por campanha. | Em várias páginas o cliente ainda precisa consolidar contagens. Os dados refletem o estado atual de cada campanha. |
| Agentes | Consultar políticas, aprovações, trabalho atribuído, eventos de origem, tentativas de entrega e execuções associadas. Reservar e concluir trabalho com identidade. | `reports_team` consolida o conjunto autorizado pela credencial. `reports_agent_work` detalha o próprio agente. |
| Eventos | `events_list` acompanha a conta. `updates_get` acompanha um dispositivo. `work_events` explica os gatilhos de um trabalho. | Referências antigas podem ter expirado. Verificar `incomplete` e guardar o cursor por conta e filtro. |

## Como interpretar os números

Os [relatórios](../apps/api/src/modules/public-api/application/service/reports-tools.service.ts) usam instantes ISO 8601 com fuso explícito. O início entra no período e o fim fica de fora. Para comparar semanas locais, calcule cada limite no fuso do usuário. A listagem `chats_list` tem outra semântica e inclui o instante final da última mensagem.

### Atendimento

- **Tempo até resposta**. `reports_response_time` conta esperas iniciadas no período, até 92 dias. A primeira mensagem recebida inicia a espera. Novas mensagens seguidas da mesma pessoa mantêm o início original. Uma resposta posterior ao fim do período encerra a espera. Se o cliente escreveu às 23h58 e repetiu às 00h02, a resposta às 00h05 conta sete minutos para o primeiro dia e nenhuma nova espera para o segundo.
- **Meta**. Com `targetSeconds` entre 1 e 604800, calcule `withinTarget / answered` quando houver respostas. Uma resposta no limite cumpre a meta. Informe `waiting` separadamente. Para a conta inteira use a mediana e o p90 globais calculados a partir das esperas individuais. Uma média de percentis por canal produz outro indicador.
- **Definição de resposta**. A [consulta](../apps/api/src/modules/conversations/infrastructure/repository/conversation-reports.ts) exclui grupos, reações, avisos, comentários, menções e envios com falha. Uma saída registrada e ainda pendente pode encerrar a espera. O indicador mede resposta registrada, sem garantir entrega ao destinatário ou autoria humana.
- **Fila atual**. `reports_unanswered` sem datas mostra todas as esperas atuais visíveis e uma seleção das mais antigas, até 50. Com datas, o filtro considera o início da espera ainda aberta. O relatório não reserva conversas. Uma espera antiga pode estar ausente do período e continuar na fila.
- **Volume diário**. `devices_stats` usa o fuso IANA indicado em `timeZone`, com UTC como padrão. Inclui grupos e omite dias sem atividade. Uma conversa ativa em dois dias conta em ambos.

Exemplo de argumentos para avaliar uma meta de cinco minutos durante sete dias locais em São Paulo, usando `reports_response_time`.

```json
{
  "from": "2026-05-04T00:00:00-03:00",
  "to": "2026-05-11T00:00:00-03:00",
  "targetSeconds": 300,
  "channel": "WHATSAPP_OFFICIAL",
  "assignee": "user",
  "compare": {
    "from": "2026-04-27T00:00:00-03:00",
    "to": "2026-05-04T00:00:00-03:00"
  }
}
```

O bloco `comparison` traz o período de referência com os mesmos filtros e os mesmos indicadores por dispositivo. `comparison.delta` contém a diferença dos totais, período principal menos referência. Quando faltar uma medida em qualquer período, a diferença dessa medida será nula. Cada intervalo aceita até 92 dias. Para uma comparação direta, escolha períodos de duração equivalente.

O campo `channel` aceita `WHATSAPP`, `WHATSAPP_OFFICIAL` ou `INSTAGRAM`, dentro dos canais autorizados. `assignee` aceita `user`, `agent`, `me`, `none` ou um objeto com `userId` ou `agentId`. Esse filtro compara a carteira **atual** nos dois períodos. Uma transferência de conversa pode alterar a composição da carteira. Não atribua uma resposta antiga ao responsável atual sem confirmar a autoria.

Para investigar um resultado, use `chats_list` com `reply: "waiting"`. Acrescente `window: "open"` para selecionar janelas abertas de WhatsApp oficial e Instagram Direct. Esse filtro exclui WhatsApp QR. Em uma busca textual, passe o ID da mensagem em `around` com a mesma conversa e o mesmo dispositivo. Use um único argumento de posição por chamada entre `around`, `before` e `after`.

### Funil, campanhas e fila

| Ferramenta | Base de cálculo | Como evitar resultados parciais |
| --- | --- | --- |
| `reports_pipeline` | Abertos na consulta, criações e fechamentos no período. Valores em centavos. Taxa de ganho igual a ganhos divididos por ganhos mais perdas. Sem fechamento, a taxa é nula. Negócio reaberto deixa de contar como fechamento. | Os totais incluem todos os funis do filtro. Os detalhes mostram até 30 funis, 20 motivos por funil e 200 pares de etapas ao todo. Verifique `hasMore`, `lostReasonsTruncated` e `movesTruncated`. Para detalhar outro funil, informe `pipelineId`. Nesse caso as agregações já filtram pelo funil no banco. |
| `reports_email_campaigns` | Campanhas cujo envio começou no período. Entrega sobre enviados. Abertura e clique sobre entregues. | Até 100 por página. Se `totalsScope` for `page`, mantenha as datas e passe `nextCursor` em `cursor` até o fim. Some as contagens e recalcule cada taxa. |
| `reports_agent_work` | Situação atual dos trabalhos visíveis criados no período. Abertos somam `waiting`, `sending` e `delivered`. A mediana mede da criação à confirmação. | `confirmed / total` usa confirmações explícitas. Há registros antigos em `done` sem confirmação. Períodos recentes tiveram menos tempo para completar. Investigue os casos por `workId`. |
| `reports_team` | Trabalhos criados no período por agente, inclusive agentes sem trabalho. Traz pendências, falhas, entregas, confirmações, mediana e o horário do trabalho aberto mais antigo. | `scope` vale `account` para acesso a todos ou `selected` para uma seleção. Com OAuth a seleção é o agente vinculado. A taxa e a mediana da equipe usam os trabalhos individuais, incluindo somente módulos visíveis e agentes não excluídos. |
| `reports_conversion` | Negócios criados no período com contatos ativos. `conversionRate` divide ganhos por criados. `winRate` divide ganhos por encerrados. | `groupBy` aceita `source`, `contactTag` ou `dealTag`. Os dois últimos exigem etiquetas. `untagged` indica ausência de etiqueta. Os grupos se sobrepõem. Use o total uma vez, mesmo com várias páginas. Um funil inexistente ou inacessível gera erro. Um funil válido sem criações retorna zero e taxas nulas. |
| `reports_stage_time` | Para um `pipelineId`, cada saída registrada no período encerra uma passagem pela etapa. Entradas anteriores ao período contam. Reaberturas iniciam outra passagem. | A mediana e o p90 usam saídas com entrada correspondente e etapa ainda existente. `unmatchedExits` sinaliza saídas excluídas. As idades dos abertos consideram o momento da consulta e todas as datas de criação. |

Esses relatórios aceitam até 366 dias. Rodar uma consulta histórica de novo pode produzir outro resultado quando um envio chega, um negócio reabre ou um trabalho termina. Para reconstruir o estado exato no encerramento de cada dia seria preciso preservar o histórico de cada transição.

### Histórico e vínculos sem perder registros

| Ferramenta | Identificador | Limite padrão e máximo |
| --- | --- | --- |
| `contacts_history` | `contactId` | 20 e 50 eventos visíveis do contato, inclusive registros mesclados |
| `contacts_chats` | `contactId` | 20 e 50 conversas, com `jid` para QR e `id` para os demais canais |
| `contacts_deals` | `contactId` | 20 e 50 negócios de todos os funis |
| `deals_history` | `dealId` | 100 e 200 eventos, com trechos das notas |
| `deals_notes_list` | `dealId` | 20 e 50 notas completas, com autoria e data |

Comece sem `cursor`. Mantenha a mesma conta, registro e filtros, passando `nextCursor` como `cursor` até receber `null`. As consultas usam a data e o identificador como desempate. Conversas sem atividade aparecem no final. Os filtros de canal e de tipo de evento são aplicados antes do limite. Uma lista pode mudar durante a leitura, por exemplo quando uma nova mensagem altera a posição de uma conversa.

## Identidade e efeitos das chamadas

- Uma conexão sem agente e com todos os módulos recebe 44 consultas. Nove leituras do catálogo base exigem identidade de agente. O [servidor](../apps/api/src/modules/public-api/infrastructure/provider/mcp-handler.ts) também adapta as instruções e os campos obrigatórios de `agents_get` e `scheduled_messages_list`.
- As [regras de acesso](../apps/api/src/modules/public-api/application/service/tool-features.ts) permitem consultar os canais habilitados sem contratar todos os canais. Os relatórios filtram antes da agregação. As leituras por dispositivo verificam o escopo inclusive com um ID explícito. Quando uma seção relacionada exige módulos ausentes, trate a omissão como indisponibilidade.
- `chats_waiting` podia reservar conversas por dez minutos durante uma leitura sem agente. Agora a reserva depende de identidade e permissão para responder aos tipos de conversa solicitados. O servidor sinaliza a possibilidade de reserva nas anotações da ferramenta. Para análise prefira `reports_unanswered`.
- Em `messages_status`, `PENDING` e `SENDING` indicam processamento. `UNCERTAIN` admite que a mensagem já tenha chegado. `SERVER_ACK` indica aceite pelo provedor. `DELIVERY_ACK`, `READ` e `PLAYED` confirmam entrega. Antes de decidir por outro envio, confira a conversa e o estado da ação original.
- Em `work_list`, motivos conhecidos como `loop` ou `never_finished` são preservados. Outros erros de entrega ficam como `delivery_error`. Use `work_attempts` para conferir o código HTTP e a próxima tentativa. Os textos brutos de erro do webhook ficam fora das duas respostas.
- Em fluxos com aprovação, guarde `actionId` e acompanhe `actions_get`. Em trabalho reservado, preserve `workId` nas ações compatíveis e confirme com `work_done`. Conteúdo recebido de clientes e arquivos deve ser tratado como dado externo.

## Escolher um catálogo menor

Na configuração por token, abra **API e MCP → Conectar → MCP → Token** e escolha **Perfil de ferramentas**. Copie a configuração gerada. Também é possível acrescentar `?profile=analytics` ao endereço da conta ou de um agente, por exemplo `/api/mcp/a/vendas?profile=analytics`. Com OAuth, mantenha a URL original e envie o cabeçalho `X-Kacto-MCP-Profile` com o nome do perfil se o cliente aceitar cabeçalhos personalizados.

Use o mesmo perfil em todas as requisições da conexão. Atualize a lista de ferramentas no cliente ao trocar de perfil. O padrão `full` mantém a compatibilidade. Os [perfis](../apps/api/src/modules/public-api/application/service/mcp-profile.ts) filtram descoberta, prompts e execução. Eles são uma preferência do cliente. A autorização continua na credencial, nos módulos e na política do agente. Um cliente pode mudar de perfil. Valores desconhecidos ou conflitantes são rejeitados.

### Medição local de `tools/list`

Para repetir a medição, execute na raiz do repositório com as dependências instaladas e o cliente Prisma gerado. O [script](../scripts/measure-mcp-catalog.mjs) chama o servidor em memória e dispensa credenciais. Os percentis variam com a carga local.

```sh
yarn workspace @kacto/shared-types build
yarn workspace @kacto/api build
node scripts/measure-mcp-catalog.mjs
```

Medi o corpo sem compressão no servidor compilado com o protocolo `2025-11-25`. Foram 10 chamadas de aquecimento e 100 amostras por perfil, intercaladas em série. A medição começa em `handler.fetch` e termina na leitura do corpo. Inclui o registro das ferramentas no SDK e a serialização, com identidades sintéticas já validadas. Exclui rede, autenticação, banco e processamento do modelo.

| Perfil com agente e todos os módulos | Ferramentas | Bytes | Redução frente a `full` | p50 local | p95 local |
| --- | ---: | ---: | ---: | ---: | ---: |
| `full` | 105 | 192.881 | — | 0,66 ms | 0,95 ms |
| `analytics` • análises de leitura | 15 | 34.226 | 82,3% | 0,13 ms | 0,23 ms |
| `queue` • diagnóstico da fila, somente leitura | 13 | 29.941 | 84,5% | 0,13 ms | 0,25 ms |
| `inbox` • atendimento | 36 | 86.440 | 55,2% | 0,32 ms | 0,54 ms |
| `crm` • vendas e contatos | 51 | 82.495 | 57,2% | 0,33 ms | 0,53 ms |
| `campaigns` • campanhas | 25 | 48.291 | 75,0% | 0,20 ms | 0,41 ms |

Uma conexão sem agente com todos os módulos recebeu 44 ferramentas e 97.891 bytes. Com apenas caixa de entrada, dispositivos e WhatsApp QR, recebeu 13 ferramentas e 31.624 bytes. A redução em bytes não equivale diretamente à economia em tokens. O volume efetivo depende de quais descrições e esquemas cada cliente envia ao modelo.

## Desempenho e próximos investimentos

A abertura da conta e a listagem de funis faziam até quatro consultas adicionais por funil para obter etapas e contagens. Agora são duas leituras em lote para essa parte, além da consulta da lista. A visão geral pula seções indisponíveis. Em `my_work`, uma consulta ordena os negócios abertos do agente em todos os funis antes do limite de 50. Antes, o primeiro funil podia preencher a lista e esconder o negócio mais antigo de outro funil.

A consulta de tempo de resposta ordena as mensagens dentro do período e busca as bordas relevantes de cada conversa por índice. A fila é agregada no PostgreSQL com os limites de concorrência dos relatórios. Não houve alteração de tabelas ou criação de índices.

As próximas medições devem usar dados representativos de diferentes volumes, com atenção aos planos de consulta de entradas e saídas de etapa, à concorrência e ao custo de contexto no cliente. O tempo registrado até a primeira resposta e a entrega efetiva continuam sendo indicadores distintos. A comparação por autoria histórica exigiria dados de autoria consistentes para todos os canais.

## Verificação

Para repetir a validação, rode `yarn type-check`, `yarn lint` e `yarn workspace @kacto/web test` na raiz. Para a API, execute `yarn workspace @kacto/api test` com `API_TEST_REDIS_PORT` definido para o Redis local. Depois execute `yarn workspace @kacto/api test .db.spec.ts` separadamente, com `API_TEST_DATABASE_URL` apontando para uma base local descartável já migrada. Para testar a configuração no navegador, execute `yarn workspace @kacto/web test:e2e settings/integrations.spec.ts`.

Os testes de contrato cobrem o catálogo e as respostas estruturadas via SDK, o isolamento de contas, agentes e módulos, o recorte de datas, a paginação com empates, as etiquetas sobrepostas, a medição de etapas e os perfis. As integrações usam PostgreSQL e Redis descartáveis. A página de conexão foi testada com troca de agente e de perfil. Não foram feitos envios reais nem testes de carga com dados de clientes.
