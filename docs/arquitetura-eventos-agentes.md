# Como o Pingo distribui trabalho e avisa a equipe

Há três caminhos. O Pingo distribui trabalho aos agentes, o OpenBot pede ações pelo MCP e o navegador acompanha o que precisa da equipe. Fechar o painel não interrompe a distribuição no servidor.

Entre o webhook e a ação, o agente pode [consultar contexto por assunto e conferir a validade da decisão](contexto-agentes.md).

## 1. De onde vem o trabalho

```mermaid
flowchart LR
    C[Chat] --> E[(Eventos da conta)]
    F[Funil e leads] --> E
    M[Campanhas de e-mail] --> E
    E --> R[Distribuição do Pingo]
    E --> W[Webhooks gerais da conta]
    R --> D[(Decisão e versão)]
    R --> T[Fila por agente]
    T --> O[Webhook do OpenBot]
    O --> P[MCP do Pingo]
    P -. Consulta sob demanda .-> B[(Base de conhecimento da conta)]
    B -. Até três trechos com fonte .-> O
    P --> A[(Ação e histórico)]
    A -. Mudança no CRM .-> E
```

O webhook geral segue as inscrições da integração. O webhook do agente entrega um trabalho com identificador próprio. Eventos próximos sobre o mesmo assunto podem entrar no mesmo trabalho. Uma resposta HTTP de sucesso indica recebimento. Com confirmação habilitada, o agente informa a conclusão por `work_done`.

O agente pode consultar a [base de conhecimento pelo MCP](openbot-mcp.md#consultar-documentos-da-conta) se precisar confirmar um preço, uma política ou um procedimento. Os documentos ficam fora do webhook. A consulta não altera a distribuição, a reserva ou a política de ações.

| Origem | Eventos cobertos pela distribuição | Filtros específicos |
| --- | --- | --- |
| Chat | Início e mensagem recebida | Canal e dispositivo |
| Entrada de lead | Lead recebido | Funil e formulário de entrada |
| Negócio | Criação, mudança de etapa, ganho, perda e reabertura | Funil, etapa de destino quando disponível e etapa anterior na movimentação |
| Campanha | Abertura, clique, devolução, reclamação e descadastro | Campanha |

As regras também aceitam origem técnica, tipo de autor e agente de origem. Todos os filtros de uma regra precisam coincidir. Várias regras oferecem alternativas. A inscrição e o alcance do agente continuam valendo. Um repasse explícito entre etapas pode habilitar o sucessor mesmo que o anterior ainda esteja atribuído.

## 2. Quem pode agir

**Comparação** registra a decisão prevista e conserva as entregas anteriores. Duas inscrições sobrepostas ainda podem receber trabalho. **Distribuição ativa** aplica a escolha antes de enviar o trabalho e exige autorização no MCP. A conta começa em Comparação.

```mermaid
flowchart TD
    A[Evento coberto] --> H{Há uma pessoa responsável?}
    H -->|Sim| B[Preservar atendimento humano]
    H -->|Não| C[Filtrar inscrições, alcance e regras]
    C --> D{Há repasse explícito aplicável?}
    D -->|Sim| R[Comparar sucessores elegíveis]
    D -->|Não| F{Já há agente atribuído?}
    F -->|Sim| G{Continua elegível?}
    G -->|Sim| O[Manter responsável]
    G -->|Não| N[Registrar indisponibilidade]
    F -->|Não| R
    R --> K{Melhor prioridade}
    K -->|Nenhum responsável| U[Sem cobertura ou só registro]
    K -->|Um vencedor| O
    K -->|Empate| T[Revisão dos finalistas pelo MCP gestor]
    T -->|Escolha ainda válida| O
    O --> V{Contexto ainda válido?}
    V -->|Sim| Q[Reservar o recurso e enfileirar]
    V -->|Não| X[Impedir atribuição obsoleta]
```

O diagrama mostra a escolha do responsável. Observadores podem receber contexto sem escrever. Colaboradores só podem tentar adicionar nota em negócio próprio dentro do escopo permitido. Ciclos de transferência e regras incompatíveis que empatem para o mesmo agente interrompem a distribuição.

O Pingo não interpreta a intenção do texto para escolher o especialista. Se dois agentes ouvem mensagens livres do mesmo dispositivo, uma prioridade fixa favorece sempre o mesmo. Para distinguir compra de suporte nessa entrada, use um único responsável de triagem ou uma atribuição prévia. Sem configuração específica, um empate fica registrado para revisão. O Pingo não chama o Jev automaticamente.

## 3. Exemplo de transferência configurável

```mermaid
sequenceDiagram
    participant L as Lia · Qualificação
    participant P as Pingo
    participant O as Pedro · Proposta
    L->>P: Solicita mover o negócio pelo MCP com workId
    P->>P: Confere autorização e executa a mudança permitida
    P->>P: Avalia a entrada em Proposta e a regra de repasse
    P->>P: Reserva o negócio para Pedro e atualiza a versão
    P->>O: Entrega novo trabalho pelo webhook
    L->>P: Tenta editar o negócio com o trabalho anterior
    P-->>L: Recusa por mudança de responsabilidade
    O->>P: Consulta contexto e pede ação pelo MCP
    P->>P: Confere responsável, versão, recurso e política
    O->>P: Confirma o trabalho com work_done
```

Transferir o negócio não transfere automaticamente o chat. O repasse conjunto exige a opção habilitada e uma única conversa individual compatível vinculada ao responsável anterior. Se o vínculo for ambíguo, o Pingo não transfere os recursos pela metade. Em campanhas, o trabalho pode enriquecer o contato dentro da política. Um clique sozinho não autoriza enviar uma mensagem.

## 4. O que chega ao navegador

```mermaid
flowchart LR
    A[Criação ou mudança de estado] --> C[(PostgreSQL confirma)]
    C --> S[ai_action.updated]
    S --> F[Filtrar conta e acesso a Ações da IA]
    F --> L[Conexão SSE do chat]
    L --> D{Mudança nas pendências}
    D -->|Entrada| P[Ponto e som]
    D -->|Saída| R[Atualizar total sem som]
    D -->|Nenhuma| H[Atualizar listas e detalhe]
```

O aviso contém o identificador da ação e o sentido da mudança, sem conteúdo da conversa. Aprovação pendente, repasse aberto e execução sem confirmação exigem atenção. O ponto permanece enquanto houver ao menos uma pendência. O navegador lê os dados ao abrir e reconcilia o estado ao reconectar. Eventos perdidos não são reproduzidos como sons. A conexão usa `GET /api/events/live`. O processamento de trabalhos e as tentativas de entrega usam filas próprias.

## Onde configurar e auditar

- **Agentes → agente → O que ele ouve** define inscrições e alcance. **Distribuição** define regras e repasses. **Ações** define o que executar, pedir aprovação ou bloquear.
- **Agentes → Distribuição** permite simular e alterar o modo da conta, escolher o token gestor e restaurar versões.
- **Pendentes** reúne as ações que pedem atenção e as execuções em andamento. **Histórico** mostra as ações. Um empate de distribuição é uma decisão sem vencedor e pode ser consultado com `operation_get` e decidido com `operation_resolve`.
- [Guia de integração do OpenBot e ferramentas MCP](openbot-mcp.md)
- [Seleção de responsáveis](../apps/api/src/modules/ai-actions/domain/value-object/operation.ts) · [Reserva](../apps/api/src/core/database/reserve-operation.ts) · [Validação das ações](../apps/api/src/modules/ai-actions/infrastructure/repository/check-operation.ts) · [Aviso em tempo real](../apps/api/prisma/migrations/20270215000011_ai_action_live/migration.sql)
