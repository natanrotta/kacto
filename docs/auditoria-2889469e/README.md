# Kacto · Auditoria de arquitetura e operação

> Este parecer registra a linha de base. Veja a [implementação dos 14 passos e os resultados da nova rodada](implementacao.md).

Parecer sobre o commit **2889469e** da branch local `codex/kacto-operacao`. A análise inclui a orquestração da etapa 1, a base de conhecimento e o contexto modular. Usa o estado local que está em avaliação. Não presume que esse commit esteja publicado.

**Minha decisão seria manter o monólito modular e limitar a expansão de ações automáticas até fechar três falhas de consistência.** O Kacto já resolve parte difícil do problema. Ele consegue selecionar um responsável, guardar a decisão e impedir boa parte das ações de um agente antigo. Ainda é possível que uma ação autorizada use fatos vencidos, grave só parte da intenção ou envie para alguém que acabou de sair de uma campanha.

| Preciso entender | Onde abrir |
|---|---|
| O que de fato falhou e como repetir | [Ensaios, medições e scripts](ensaios.md) |
| O que cada parte faz | [23 módulos da API, 20 da web e o conector Go](modulos.md) |
| O que acorda um agente e o que autoriza uma decisão | [Matriz de 50 eventos](eventos.md) |
| Arquivos, dependências e pontos de entrada | [Inventário navegável do código](inventario.md) |
| O que mudar na plataforma e como medir | [Arquitetura proposta e referências](arquitetura.md) |
| Ordem de entrega | [Roadmap e critérios de saída](roadmap.md) |

## O exemplo que muda a prioridade

Davi pede uma proposta. Lia lê R$ 240 e prepara R$ 400. Enquanto ela calcula, uma pessoa corrige o valor para R$ 640. Lia continua sendo a responsável, o negócio continua na mesma coluna, e a política permite alterar o preço. **Quem pode agir** e **se os fatos que justificam aquela ação ainda valem** são perguntas diferentes.

Na reprodução, reconsultar o contexto detectou a mudança. Continuar a execução que já tinha passado pela conferência deixou R$ 400 no banco. A mudança de preço não altera a versão de roteamento. Isso é adequado para o roteamento. Falta validar a versão comercial no momento da gravação.

```mermaid
sequenceDiagram
    participant A as Agente
    participant P as Kacto
    participant B as PostgreSQL
    participant H as Pessoa
    A->>P: Ler negócio e decidir novo valor
    P->>B: Ler preço, dono e etapa
    B-->>A: R$ 240 e versão dos fatos
    A->>P: Pedir alteração para R$ 400
    P->>B: Conferir contexto e autoridade
    H->>B: Corrigir valor para R$ 640
    alt Caminho observado no executor
        P->>B: Gravar R$ 400 apenas pelo ID e conta
        B-->>P: Alteração aceita
    else Caminho proposto
        P->>B: Atualizar somente se a versão ainda coincidir
        B-->>P: Nenhuma linha alterada
        P-->>A: CONTEXT_STALE e blocos a reler
    end
```

A reprodução controlou a ordem das chamadas de serviço. O trabalho ativo revalida autoridade, inclusive depois da reserva da ação. Não simulei uma falha de autenticação nem atribuo este resultado a uma conversa real do OpenBot.

## Os achados que governam a decisão

**P0** bloqueia a ampliação do fluxo afetado. **P1** merece correção antes de aumentar volume ou réplicas. **P2** reduz custo de manutenção e melhora a experiência. As prioridades são recomendações desta revisão. A evidência distingue resultado medido, comportamento lido no código e hipótese a testar.

| ID | Prioridade | Achado e consequência | Evidência | Primeira intervenção |
|---|---|---|---|---|
| 01 | P0 | Um endereço suprimido entre dois envios do lote ainda chegou ao provedor simulado. | [Reproduzido](ensaios/campanha.ts) | Revalidar destinatário e supressão na admissão individual. |
| 02 | P0 | `deals_update` rejeitou a etiqueta, mas persistiu R$ 240 e publicou o fato de alteração no log. Outro processo pode agir sobre uma mudança parcial. | [Reproduzido](ensaios/negocio.ts) | Um comando transacional para valor, tags e eventos. |
| 03 | P0 | Preço e etapa esperada podem mudar entre validar e efetivar. A execução de movimento perde `fromStageId`. | [Reproduzido no executor](ensaios/negocio.ts) | Condição de escrita e revalidação sob a transação que altera o recurso. |
| 04 | P1 | Retomar importação trocou uma criação por uma atualização no relatório. | [Reproduzido](ensaios/importacao.ts) | Gravar resultado original e progresso junto do efeito. |
| 05 | P1 | Cinco modelos consumiram 36 chamadas ao driver com cache frio ou Redis desconectado. O custo reaparece simultaneamente numa degradação. | [Medido](ensaios/contexto.ts) | Leitura em lote e uma revalidação por conjunto coerente. |
| 06 | P1 | O campo fora da página mudou e `unchanged` permaneceu verdadeiro. O agente pode interpretar uma página como registro completo. | [Reproduzido](ensaios/contexto.ts) | Cursor e versão da seleção, descoberta de IDs e dependências explícitas. |
| 07 | P1 | A busca de mensagem posterior descartou 100 mil linhas numa conta sintética. | [Plano SQL](ensaios/plano.sql) | Validar índice pela carga de escrita e pelo plano real. |
| 08 | P1 | Sincronização manual aceita duas execuções para o mesmo dispositivo em instâncias diferentes. | [Reproduzido com dois rastreadores](ensaios/sincronizacao.ts) | Job durável por dispositivo com posse temporária. |
| 09 | P1 | Comparação é padrão. Só 13 tipos participam do decisor. Há entregas informativas que não concedem autoridade. | [Contrato e implementação](eventos.md) | Explicitar capacidade na entrega, observar candidatos e bloquear ativação ambígua. |
| 10 | P1 | Ação direta sem trabalho executa antes de tentar gravar histórico. Falha posterior pode deixar efeito sem trilha completa. | [Código](../../apps/api/src/modules/ai-actions/application/use-case/actions/run-agent-action.use-case.ts#L250) | Registrar intenção também na execução avulsa e reconciliar resultado incerto. |
| 11 | P1 | API, filas e rotinas compartilham processo. A prova de vida permanece positiva sem demonstrar prontidão dos consumidores. | [Boot](../../apps/api/src/main.ts) e [saúde](../../apps/api/src/core/http/app.ts#L198) | Prontidão por função, orçamento de conexões e idade da fila. |
| 12 | P1 | As chaves com TTL do cache e de contadores podem competir pelo mesmo Redis sob pressão. | [Configuração](../../infra/data/docker-compose.data.yml#L68), risco sem teste de saturação | Isolar classes de serviço e observar expulsões. |
| 13 | P1 | O modelo de recuperação varia entre entrada externa, webhook, ação, importação e agendamento. A entrada esgotada perde o corpo. | [Código](../../apps/api/src/core/database/event-inbox.ts#L105) | Definir diagnóstico e recomposição por classe de falha, sem reenvio cego. |
| 14 | P1 | Há uma janela inicial entre leitura e assinatura SSE. Muitas alterações podem invalidar várias consultas por aviso. | [Cliente](../../apps/web/src/shared/contexts/LiveEventsProvider.tsx) e [hook](../../apps/web/src/modules/ai-actions/presentation/hooks/useAiActions.ts#L22), hipótese de impacto | Reconciliar na abertura e agregar invalidações por recurso. |
| 15 | P1 | O catálogo web falha por registro duplicado de `UnreadDot`. | [Teste executado](ensaios.md) | Manter apenas um registro canônico e rodar novamente. |
| 16 | P2 | O adaptador público conhece 17 módulos e acumula decisões de negócio. Há referências recíprocas entre o executor em massa e CRM. | [Inventário](inventario.md) | Extrair comandos, reduzir dependência de implementação e ampliar teste de fronteiras. |
| 17 | P2 | O HTML inclui referências a 12 JS, entre eles o editor. O peso inicial merece medição em navegação fria. | [Build](ensaios.md) | Inspecionar a cadeia de imports e a rede nas rotas reais antes de separar chunks. |
| 18 | P2 | A verificação sem correção automática acusa 95 erros de formato e 62 avisos na API. | [Execução](ensaios.md) | Separar formatação automática de validação em CI. |

## O que já funciona e deve ser preservado

- [Histórico do funil](../../apps/api/src/modules/pipeline/infrastructure/repository/deal-transaction.ts) compartilha a transação de cada mudança isolada. A publicação numera eventos após o commit. É uma base útil para corrigir o comando composto.
- [Reserva](../../apps/api/src/core/database/reserve-operation.ts) bloqueia chat e negócio em ordem definida, protege o humano e trata repasse ambíguo. [Testes de operação](../../apps/api/src/modules/ai-actions/infrastructure/repository/operation.db.spec.ts) incluem disputa pelo mesmo chat, empate e transferência de volta.
- [Controle de ações](../../apps/api/src/modules/ai-actions/application/use-case/actions/run-approved-action.use-case.ts) reavalia agente e política. [O agendamento](../../apps/api/src/modules/conversations/infrastructure/repository/prisma-scheduled-messages.repository.ts#L384) volta a verificar a autoridade antes da entrega.
- A leitura modular usa revisões, filtros por conta e canal, tempo de ociosidade e idade máxima. O cache quente reduziu de 36 para uma as chamadas medidas. Vale manter a abordagem e corrigir a montagem fria.
- O Kacto já tem filas persistentes, chaves de idempotência, observação de trabalhos, SSE, testes de arquitetura e virtualização em React. Uma troca generalizada de stack desviaria o esforço das falhas demonstradas.

## Limites do parecer

A auditoria avaliou a árvore presente no worktree. Não usei telemetria de produção, credenciais de clientes, disparos reais nem um serviço externo de IA. Não testei desastre de datacenter, failover de banco, vários dias de retenção, saturação real de Redis ou desempenho em dispositivos de clientes. Os ensaios locais mostram comportamentos possíveis, sem estabelecer sua frequência em produção. A aprovação para escalar deve depender das provas do [roadmap](roadmap.md).
