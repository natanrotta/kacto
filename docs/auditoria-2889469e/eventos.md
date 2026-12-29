# O que cada evento pode disparar

[Voltar ao parecer](README.md) · [Regras de negócio](modulos.md)

O contrato expõe **50** tipos de conta, **49** tipos para webhook geral, **42** para assinatura por agentes, **13** para a decisão de responsável e **29** no conjunto de histórico. São conjuntos sobrepostos. Uma marca indica participação no contrato. O envio ainda depende de módulo, conta, inscrição, origem, escopo e estado do recurso.

| Fato da conta | Webhook | Agente | Decisão de responsável | Histórico |
|---|:---:|:---:|:---:|:---:|
| `contact.created` | sim | sim | — | sim |
| `contact.updated` | sim | sim | — | sim |
| `contact.tagged` | sim | sim | — | sim |
| `contact.untagged` | sim | sim | — | sim |
| `contact.merged` | sim | sim | — | sim |
| `contact.deleted` | sim | sim | — | sim |
| `deal.created` | sim | sim | sim | sim |
| `deal.updated` | sim | sim | — | sim |
| `deal.tagged` | sim | sim | — | sim |
| `deal.untagged` | sim | sim | — | sim |
| `deal.stage_moved` | sim | sim | sim | sim |
| `deal.won` | sim | sim | sim | sim |
| `deal.lost` | sim | sim | sim | sim |
| `deal.reopened` | sim | sim | sim | sim |
| `deal.assigned` | sim | sim | — | sim |
| `deal.removed` | sim | sim | — | sim |
| `deal.note_added` | sim | sim | — | sim |
| `lead.received` | sim | sim | sim | sim |
| `chat.started` | sim | sim | sim | sim |
| `chat.assigned` | sim | sim | — | sim |
| `chat.updated` | sim | sim | — | sim |
| `chat.deleted` | sim | sim | — | sim |
| `chat.message_received` | sim | sim | sim | — |
| `chat.message_sent` | sim | sim | — | — |
| `chat.message_delivered` | sim | sim | — | — |
| `chat.message_read` | sim | sim | — | — |
| `chat.message_failed` | sim | sim | — | — |
| `chat.message_edited` | sim | sim | — | — |
| `chat.message_deleted` | sim | sim | — | — |
| `chat.message_reacted` | sim | sim | — | — |
| `chats.waiting` | sim | sim | — | — |
| `scheduled_message.sent` | sim | sim | — | — |
| `scheduled_message.failed` | sim | sim | — | — |
| `scheduled_message.canceled` | sim | sim | — | — |
| `email.delivered` | sim | — | — | — |
| `email.opened` | sim | sim | sim | — |
| `email.clicked` | sim | sim | sim | — |
| `email.bounced` | sim | sim | sim | — |
| `email.complained` | sim | sim | sim | — |
| `email.unsubscribed` | sim | sim | sim | — |
| `email_campaign.started` | sim | — | — | — |
| `email_campaign.paused` | sim | — | — | — |
| `email_campaign.completed` | sim | — | — | — |
| `action.requested` | sim | — | — | sim |
| `action.decided` | sim | sim | — | sim |
| `action.failed` | sim | — | — | sim |
| `handoff.opened` | sim | — | — | sim |
| `handoff.assumed` | sim | sim | — | sim |
| `handoff.closed` | sim | sim | — | sim |
| `deal.stalled` | — | — | — | sim |

As origens normalizadas são `dashboard`, `mcp`, `api`, `whatsapp`, `import`, `webhook`, `system`. Canal, dispositivo, autor, campanha, webhook e etapa são dimensões separadas.

**O navegador usa outro contrato.** Os 12 avisos ao vivo são `ai_action.updated`, `message.created`, `message.updated`, `message.reaction`, `media.updated`, `chat.updated`, `device.updated`, `history_sync.progress`, `email_campaign.updated`, `deal.updated`, `bulk.progress`, `contact_import.progress`. Mesmo quando o nome coincide, não represente a contagem de avisos SSE como o total de fatos.

## Como ler a matriz

1. O contrato [account-events.ts](../../packages/shared-types/src/account-events.ts) distingue o conjunto de histórico do que alimenta integrações. `deal.stalled` é legado. Um contato pode continuar existindo depois que os fatos de mensagem daquele contato saíram da retenção.
2. O catálogo [agent-queue.ts](../../packages/shared-types/src/agent-queue.ts) permite assinar fatos. `action.decided` segue o retorno da ação e sai da seleção comum. A rotina [AgentGatherer](../../apps/api/src/modules/webhooks/application/service/agent-gatherer.ts) escolhe o assunto e aplica a inscrição, o escopo, a origem e o autor. Um trabalho pode agregar vários fatos.
3. A escolha de responsável alcança o subconjunto de [operation.ts](../../packages/shared-types/src/operation.ts). Lotes agrupados têm tratamento próprio. O código exclui o próprio autor agente, preserva o humano, compara as regras do evento e mantém um agente atribuído ainda elegível, salvo repasse explícito. Sem regra específica para aquele agente e evento, a seleção prévia pode entrar com prioridade zero. Incompatibilidade na melhor regra do mesmo agente resulta em `ambiguous`. Empate entre finalistas vira `tie`. O gestor pode resolver pelo MCP, sujeito à revisão e ao estado atual. [Decisor](../../apps/api/src/modules/ai-actions/domain/value-object/operation.ts) · [Validador](../../apps/api/src/modules/ai-actions/application/dto/operation.dto.ts).
4. Em `compare` a decisão é registrada e os destinatários anteriores permanecem. Em `active`, para fatos cobertos, filtra-se a lista e tenta-se reservar. Um observador pode receber contexto. Um colaborador só pode tentar adicionar nota dentro dos limites de posse do negócio. Em eventos sem decisão própria, não suponha autoridade de escrita só porque chegou um webhook. O [controle no MCP](../../apps/api/src/modules/ai-actions/infrastructure/repository/check-operation.ts) pode recusar o trabalho sem decisão aplicável.
5. [Live events](../../packages/shared-types/src/events.ts) são avisos transitórios que orientam o painel a reconciliar a leitura. A lista de avisos não é uma fila de comandos. A recuperação de trabalhos deve vir dos registros persistidos.

## Três percursos que precisam permanecer verdadeiros

| Percurso | O que observar | Condição que bloqueia |
|---|---|---|
| Cliente escreve no dispositivo de vendas | Conversa, identidade vinculada, evento, regra vigente, reserva, entrega, chamada e resultado. Uma mensagem posterior pode invalidar o trabalho. | Uma pessoa já assumiu, outra mensagem tornou o pedido antigo, a equipe perdeu acesso ou há empate. |
| Lia muda Qualificação para Proposta | Fato com etapa anterior e atual. Pedro só assume por regra de repasse aplicável. Transferir o chat junto exige uma única conversa compatível. | Etapa mudou de novo ou há dois chats candidatos. A tentativa não deve resultar em transferência parcial. |
| Campanha registra clique | O fato pode gerar trabalho sobre o contato. Conferir se o clique permanece válido e quais operações a política permite. | Um clique não concede permissão para mandar mensagem ou alterar o negócio. Um descadastro posterior precisa bloquear nova admissão de envio. |

## Onde dois eventos podem interferir

O [agrupador](../../apps/api/src/core/database/gather-agent-work.ts) reúne fatos por agente e assunto. A [checagem de operação](../../apps/api/src/modules/ai-actions/infrastructure/repository/check-operation.ts#L47) seleciona o evento mais recente que tenha uma decisão, ordenado por `seq`. Um aviso informativo posterior pode integrar o mesmo trabalho sem ter uma decisão própria. A permissão de uma ação precisa ser explicável pela decisão escolhida, inclusive se o agente estiver reagindo a outra parte do pacote.

**Teste que falta provar.** Entregar dois fatos do mesmo assunto, primeiro como responsável e depois como observador, nas duas ordens e em páginas de relay distintas. Misturar também mensagem e atualização de chat sem decisão própria. Comparar quais ações são possíveis e qual evento as fundamenta. Se as permissões forem incompatíveis, separar os trabalhos ou exigir a indicação da causa. A leitura do código motivou esse teste. Não foi observado um envio indevido por essa via.

## Decisão de produto proposta

Atribuir uma intenção operacional explícita a cada combinação de evento e papel. Inicialmente, considerar eventos sem regra executável como informação. Se o negócio exigir que uma atribuição, retorno ou etiqueta autorize uma ação, criar regra, reserva, validade e teste próprios. Sem isso, o agente pode gastar uma rodada lendo dados para descobrir que o Kacto recusará qualquer escrita. Medir recusas por ausência de decisão agrupadas por tipo, sem colocar identificadores pessoais em séries temporais.

Para uma entrada compartilhada entre vendas e suporte, escolher um único triador. Pergunta mista exige um dono da resposta e, se necessário, uma tarefa interna separada. Escalar para revisão quando faltar intenção clara, houver conflito ou a ação for irreversível. Jev pode propor um destino entre finalistas autorizados. A gravação continua sob responsabilidade do Kacto e só ocorre se a situação continuar válida. Evita-se um segundo modelo em cada evento simples.
