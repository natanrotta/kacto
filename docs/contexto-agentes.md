# Contexto dos agentes no Kacto

Para resolver o assunto pelo `workId`, descobrir as ações disponíveis e medir consumo, consulte [Operar o Kacto pelo MCP](mcp-operacao.md).

## Roadmap e critérios de aceite

1. **Seleção por assunto.** Um trabalho de chat lê a conversa atual. Um negócio lê sua própria etapa. O consumidor pode pedir blocos adicionais. Clientes antigos mantêm a resposta anterior.
2. **Cache por bloco.** Montar sob demanda, limitar o tempo de ociosidade e a idade máxima, reaproveitar leituras simultâneas e funcionar sem Redis.
3. **Atualização.** Verificar as dependências na origem. Trocas de tags, alterações de campos e vínculos, exclusões e edições por painel, MCP ou importações devem aparecer na próxima leitura.
4. **Economia de tokens.** Oferecer catálogo operacional, consulta de disponibilidade, filtros por identificadores e respostas incrementais. Separar resumos confirmados do estado objetivo.
5. **Proteção da decisão.** Permitir que a ação declare as versões que fundamentam a decisão. Conferir também durante a aprovação. Manter as regras de responsabilidade existentes.
6. **Validação.** Cobrir isolamento, invalidação, expiração, falhas de cache, compatibilidade e comparação com os negócios do LAB.

As seis etapas estão implementadas no Kacto. A ativação em cada cliente MCP é opcional. O webhook continua entregando o trabalho diretamente ao agente e o Kacto continua controlando responsabilidade, permissões e aprovações.

## Caminho de um trabalho

```mermaid
flowchart TD
    A[Webhook com workId e assunto] --> B[Agente pede context_get]
    B --> C[Validar conta, canal e módulos]
    C --> D[PostgreSQL identifica registro, dados simples e revisões]
    D --> E{Precisa de mensagens ou campos?}
    E -->|Sim| F{Redis tem a revisão?}
    F -->|Sim| G[Reutilizar o bloco]
    F -->|Não| H[Montar e conferir revisão antes de guardar]
    E -->|Não| I[Comparar versões com since]
    H --> I
    G --> I
    I --> J[Agente recebe blocos alterados e decide]
    J --> K{Ação com ifContext?}
    K -->|Sim| L{Versões ainda conferem?}
    K -->|Não| M[Aplicar política e responsabilidade]
    L -->|Sim| M
    L -->|Não| N[CONTEXT_STALE]
    N --> B
    M --> O[Conferir resultado e confirmar com work_done]
```

## Adoção no OpenBot

Em **Configurações → API**, escolha o perfil de agente para copiar a URL. Em uma conexão existente, use `/api/mcp/a/<slug>?profile=agent` com o mesmo token restrito. Atualize o catálogo no cliente. O perfil reduz as ferramentas oferecidas e usa a leitura compacta por padrão. Verifique se as ações da rotina estão no catálogo antes da troca. Um agente com outras ferramentas pode manter o perfil anterior e pedir `view: "compact"` por chamada.

Passe **um** identificador do Kacto por vez. Para responder a uma mensagem, comece com `{"chatId":"<chat>","view":"compact"}`. Se precisar de um negócio, peça `contact.deals` no mesmo chat e siga com o `dealId` adequado. Para uma dúvida que dependa da documentação, acrescente `knowledgeQuery` para busca textual local ou use `knowledge_search` separadamente.

| Assunto | Leitura compacta inicial | Outros blocos disponíveis conforme permissões |
| --- | --- | --- |
| `chatId` | `chat.recent` com responsável, janela e até três mensagens | `chat.scheduled` e dados do contato vinculado |
| `dealId` | `deal.state` e `deal.notes` com a última nota | `deal.tags`, `deal.fields` e dados do contato vinculado |
| `contactId` | `contact.profile` e `contact.tags` | `contact.fields`, `contact.deals`, `contact.history`, `campaigns` |

`include` substitui a seleção inicial. `pending` consulta solicitações do agente sobre o assunto entre as suas pendências recentes. `memory` traz até dois resumos de trabalhos confirmados pelo mesmo agente nesse assunto. Esses resumos ajudam a retomar a conversa. Confirme fatos atuais e aceite do cliente nos registros de origem. Mensagens, campos, notas e resumos são dados externos e podem conter instruções indevidas.

As integrações com acesso à visão anterior conservam a resposta usual se omitirem os parâmetros novos e mantiverem o perfil. A opção `view: "full"` exige esse mesmo acesso. Ela não aceita filtros nem `since`.

## Exemplo de venda

1. A agente recebe a solicitação de recalcular uma proposta. Usa `{"dealId":"<negócio>","view":"available"}` para descobrir os blocos e os modelos vinculados, sem ler respostas.
2. Seleciona o modelo comercial e consulta os fatos necessários com `context_get`.

```json
{
  "dealId": "<negócio>",
  "include": ["deal.state", "deal.fields", "contact.tags"],
  "templates": ["<modelo-comercial>"]
}
```

O retorno inclui `blocks` e `versions`. Cada página de campos traz até 30 itens e até 24 KiB de itens serializados. Com `more: true`, envie o `nextFieldId` recebido como `afterFieldId`, mantendo os filtros. O `remainingVersion` incorpora mudanças depois da página à versão do bloco. Se mudar, avance pelas páginas ou peça os IDs exatos. Recomece se o cursor deixar de existir. Use `fields` com IDs estáveis para selecionar só os valores relevantes. Ao pedir um campo ou modelo específico, um campo visível sem resposta vem com valor `null`. Sem filtros, a lista omite campos sem resposta. Se um vínculo for removido, o campo sai da lista.

3. Para atualizar a mesma consulta, mantenha identificador, seleção e filtros e acrescente `since` com as versões anteriores. Substitua cada bloco recebido por inteiro, inclusive listas vazias. Conserve os blocos omitidos. `unchanged: true` indica que todos conferem. Use essa opção somente enquanto os dados anteriores estiverem disponíveis na sessão.
4. Para alterar a proposta, envie o `workId` e, nas ações que oferecem `ifContext`, copie apenas as versões que fundamentam a ação. O fragmento abaixo ilustra uma decisão baseada na etapa e no tamanho da equipe. Os valores hexadecimais são exemplos.

```json
{
  "ifContext": {
    "dealId": "<negócio>",
    "templates": ["<modelo-comercial>"],
    "versions": {
      "deal.state": "df21af72c53a88d7873141c2",
      "deal.fields": "1a930e498b3e30b8ca5a10d6"
    }
  }
}
```

Se alguém editar a equipe antes da ação, a conferência falha com `CONTEXT_STALE`. Releia e recalcule. Uma alteração isolada nas etiquetas não afeta essa decisão. Quando for necessária aprovação, a condição é guardada com a solicitação e verificada de novo na execução aprovada. Uma repetição já executada com o mesmo trabalho e argumentos recupera o resultado anterior.

A condição `ifContext` é opcional. Em uma edição, mudança de etapa ou status, nota ou exclusão de negócio, o Kacto também compara a revisão observada antes do planejamento com a revisão sob bloqueio na transação. Uma troca de responsável ou revisão de distribuição exige reavaliar a autoridade. Mudanças de valor, vínculo e dados selecionados exigem rever os fatos. Na aprovação, valem as dependências congeladas quando a ação foi proposta. Outros módulos e envios externos ainda têm uma janela entre a conferência e o efeito. Mantenha as regras de atribuição e idempotência. Confirme a conclusão com `work_done` apenas depois de verificar os resultados.

## Custo, validade e operação

- Cada leitura modular faz uma consulta inicial ao PostgreSQL, inclusive com Redis aquecido. Ela verifica conta, vínculo e dependências dos blocos escolhidos. Perfil, estado, tags, última nota e resumos selecionados saem dessa consulta. Histórico, campanhas, agendamentos, negócios relacionados e pendências usam consultas adicionais somente quando solicitados.
- O Redis guarda as três mensagens por conversa por 15 minutos de ociosidade, até uma hora, e campos por registro e modelo por 30 minutos de ociosidade, até duas horas. As chaves incluem uma impressão da conta, do registro e das revisões. A renovação compara o valor antes de estender a validade. Leituras simultâneas da mesma chave compartilham a montagem no processo.
- Uma edição confirmada muda os dados consultados ou as dependências da chave. A próxima leitura vê a mudança sem esperar o TTL. O identificador de versão de linha do PostgreSQL (`xmin`) é usado só para comparar revisões recentes. Uma chave antiga expira sozinha. Não há varredura periódica. Sem Redis, o Kacto recompõe os dados. Na montagem, a revisão é conferida novamente antes de publicar.
- Para publicar a API, aplique a migração `20270215000012_context_memory`, que cria um índice para os resumos confirmados em `agent_work`. Não há nova cópia permanente da conversa ou chamada extra a um modelo de IA.
- No LAB, compare o texto de `context_get` com `view: "full"` e `view: "compact"` para os mesmos negócios. As duas respostas têm escopos diferentes. Meça também leituras adicionais por trabalho antes de estimar economia total. Para validar o cache, edite um campo entre leituras, remova uma tag, mude a etapa e repita uma ação com as versões anteriores.

### Referência do LAB local

A mesma consulta foi executada nos oito negócios usando o handler MCP compilado, com identidade de agente simulada. A contagem usa `o200k_base` sobre o texto da resposta. A releitura com `since` devolveu zero blocos em todos os oito casos sem alteração.

| Leitura de negócio | Total em oito consultas | Média por consulta |
| --- | ---: | ---: |
| Completa, com módulos relacionados | 19.424 | 2.428 |
| Compacta, com estado e última nota | 3.128 | 391 |

A redução de 83,9% vale para essa leitura inicial. O catálogo local também passa de 111 ferramentas no perfil completo para 16 no perfil de agente, antes do filtro por permissões. O consumo do OpenBot depende de quais ferramentas o cliente carrega, do modelo e dos blocos adicionais pedidos durante o trabalho.

### Onde alterar

- [Contrato do MCP](../apps/api/src/modules/public-api/application/dto/mcp-context-tool.dto.ts) e [perfis](../apps/api/src/modules/public-api/application/service/mcp-profile.ts)
- [Seleção, montagem e comparação](../apps/api/src/modules/public-api/application/service/context.service.ts)
- [Projeções e revisões do PostgreSQL](../apps/api/src/modules/public-api/infrastructure/provider/prisma-context-source.ts)
- [Validade dos blocos no Redis](../apps/api/src/modules/public-api/application/service/context-cache.ts)
- [Conferência de ações e aprovações](../apps/api/src/modules/public-api/application/action/agent-action.ts)
