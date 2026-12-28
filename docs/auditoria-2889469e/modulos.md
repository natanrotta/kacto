# Fronteiras, regras e testes de aceitação

[Voltar ao parecer](README.md) · [Inventário com links para 302 casos de uso](inventario.md) · [Eventos](eventos.md)

Cada linha liga uma área a uma regra que deve sobreviver a um refactor. A coluna da direita contém teste proposto ou ponto de revisão. Defeitos reproduzidos estão identificados no [caderno de ensaios](ensaios.md). O inventário cobre as pastas e contratos. A leitura manual foi mais profunda em eventos, agentes, campanhas, contatos, negócios, filas e contexto. Esta matriz não certifica cada combinação de dados e permissões.

## 1. Identidade e limites da conta

| Módulo da API | Comportamento e responsabilidade | Garantia a exigir |
|---|---|---|
| [account](../../apps/api/src/modules/account) | Cria, lista e revoga tokens de API com seleção de agentes. A URL e o perfil MCP definem a experiência de uso. A permissão efetiva vem da credencial e da conta. | Revogar durante um trabalho e tentar reabrir o mesmo trabalho com token diferente. Uma resposta repetida também precisa respeitar o acesso atual. |
| [auth](../../apps/api/src/modules/auth) | Cadastro, verificação, sessão, renovação, login externo, recuperação de senha e troca de perfil. O stream revalida a sessão durante o heartbeat. | Com duas abas, trocar de conta durante leitura lenta. A resposta antiga não entra no cache da nova sessão. Testar revogação durante a reconexão. |
| [user](../../apps/api/src/modules/user) | Entidade, persistência, transação de cadastro e cache por usuário. Evicção após mutação com TTL de segurança. | Falhar a evicção, alterar o usuário por outra instância e comprovar que decisão de acesso usa sessão e vínculo atuais. Revisar o mínimo de atributos guardados no Redis. |
| [team](../../apps/api/src/modules/team) | Convite, aceitação, vínculo e alteração de acesso. A validação administrativa e a liberação do trabalho de um membro saem do repositório. | Convite emitido antes de reduzir permissões do administrador. Remover atendente durante handoff e verificar vínculo, recurso liberado, histórico e SSE. |
| [platform](../../apps/api/src/modules/platform) | Calcula recursos selecionados, ativos e revogados. A gravação usa versão da conta e registro de mudança. | Desligar módulo entre aprovação e execução. Verificar painel, endpoint, MCP, worker e pendência. Extrair uma operação de aplicação quando houver um segundo ponto de entrada, evitando duplicação nas rotas. |
| [oauth](../../apps/api/src/modules/oauth) | Consentimento, troca e renovação de credencial vinculada ao recurso, à conta e ao agente. Revalida revogação e agente ativo. | Desativar agente com autorização ainda válida. Repetir ação após troca de política. Comparar resultado com token direto usando o mesmo escopo. |

**Decisão.** Centralizar a composição da identidade efetiva e passar ao caso de uso só os dados que ele precisa. Dados do token, acesso do membro, recursos da conta, perfil MCP, papel no trabalho e política de execução são dimensões diferentes. O catálogo de ferramentas é uma superfície de descoberta. O domínio continua responsável por validar o efeito.

## 2. Dispositivos, canais e atendimento

| Módulo da API | Comportamento e responsabilidade | Garantia a exigir |
|---|---|---|
| [devices](../../apps/api/src/modules/devices) | Conexão, pareamento, estado, perfil, sincronização. O histórico manual é acompanhado por um mapa no processo. | **Reproduzido.** Duas instâncias do rastreador aceitam o mesmo aparelho. Persistir uma sincronização ativa por dispositivo e tornar cancelamento e progresso visíveis em qualquer réplica. |
| [messaging](../../apps/api/src/modules/messaging) | O envio por QR procura a chave de idempotência antes de incluir na outbox. A resposta de enfileiramento antecede o resultado do conector. | Repetir a mesma intenção após reinício e receber o mesmo envio. Distinguir enfileirado, confirmado, falho e incerto. Evitar apresentar aceite local como entrega ao destinatário. |
| [whatsapp-official](../../apps/api/src/modules/whatsapp-official) | Conta oficial, templates, mídia, leitura, janela de serviço, envio e retornos do provedor. O caminho de envio é próprio do canal. | Expirar a janela entre preparação e tentativa. Testar retorno fora de ordem, falha antes e depois do aceite e mídia sem disponibilidade. O operador deve saber se pode repetir. |
| [instagram](../../apps/api/src/modules/instagram) | Cadastro, tokens, comentários, mensagens, mídias e eventos próprios. A classificação de falha diferencia requisição rejeitada e resultado incerto. | Validar comentário removido, entrega sem confirmação, bloqueio de resposta incompatível e reenvio manual. Compartilhar a máquina de estados de resultado entre canais, preservando adaptadores específicos. |
| [conversations](../../apps/api/src/modules/conversations) | Inbox, identidade, atribuição, histórico de mensagens, agendamentos, mídia e relatórios. O agendamento por agente reavalia a autoridade antes da entrega. | Testar humano assumindo, janela encerrada, entrada posterior e conversa excluída antes da entrega. Separar consultas de inbox, relatórios, mutações e manutenção no repositório de 1.165 linhas. |
| [replies](../../apps/api/src/modules/replies) | Identifica chats aguardando resposta, anuncia e permite dispensar espera. A leitura contempla reserva de dez minutos. | Conferir a passagem de bot para humano sem aviso duplicado, expiração de reserva e resposta recebida durante a seleção. A espera é um estado temporal, distinto de notificação em tempo real. |
| [events](../../apps/api/src/modules/events) | Escuta PostgreSQL, distribui avisos por conta e entrega SSE. Limites de 20 streams por conta e 5.000 por réplica. | Testar navegador lento, sessão revogada e intervalo entre a primeira leitura e a assinatura. Planejar custo das releituras de sessão e limite agregado em várias réplicas. |

### O conector é uma fronteira de consistência

O aplicativo [Go](../../apps/connector) compartilha responsabilidades de persistência com Node. Mudanças em tabelas de chat, mensagens, identidade, notificações e outbox precisam de teste de contrato nos dois caminhos. A suíte Go com detector de corrida passou, com provedor real fora do cenário.

| Pacote | Fronteira de revisão |
|---|---|
| [cmd/connector](../../apps/connector/cmd/connector) e [config](../../apps/connector/internal/config) | Inicialização, posse do processo, prazos, shutdown e compatibilidade entre versões. |
| [db](../../apps/connector/internal/db) e [crypt](../../apps/connector/internal/crypt) | Contrato de leitura e gravação com a API. Validar ida e volta por dados sintéticos nas duas versões durante rollout. |
| [session](../../apps/connector/internal/session) e [wa](../../apps/connector/internal/wa) | Ciclo da sessão e entrada do WhatsApp. Histórico antigo não deve acionar uma conversa nova. Testar reconexão e repetição. |
| [httpapi](../../apps/connector/internal/httpapi) e [policy](../../apps/connector/internal/policy) | Operações do gateway, limites de contato e disponibilidade. Diferenciar canal indisponível e conta alcançando limite. |
| [outbox](../../apps/connector/internal/outbox) | Um worker por dispositivo, espera de confirmação e incerteza. Medir o que acontece quando o processo termina antes do retorno do envio. |

## 3. CRM e processamento em massa

| Módulo da API | Comportamento e responsabilidade | Garantia a exigir |
|---|---|---|
| [contacts](../../apps/api/src/modules/contacts) | Cadastro, histórico, tags, mesclagem e importação. Importação procura por e-mail e depois telefone, preserva valores existentes e processa lotes de 100. | **Reproduzido.** Reinício antes de gravar progresso pode reclassificar criação como atualização. Verificar duplicados entre lotes, conflito de identificadores e manutenção de tags. |
| [pipeline](../../apps/api/src/modules/pipeline) | Agrupamento, etapas, cartões, responsáveis, valor, etiquetas, notas, status, leads e relatórios. O histórico atômico existe por operação. Mover no painel pode reabrir. O MCP exige a ação de status no caso de negócio fechado. | **Reproduzido.** Comandos compostos do MCP podem confirmar apenas parte da mudança. Testar o contrato específico de cada entrada, com invariantes de persistência comuns. Etapa final deve ser compatível com ganho e perda. |
| [custom-fields](../../apps/api/src/modules/custom-fields) | Modelos versionados, vínculo específico do registro, visibilidade, preenchimento, migração e apagamento. Até cinco modelos por registro e 60 campos por modelo. | Verificar versão fixada, campo oculto, opção arquivada, valor limpo e remoção de vínculo durante rollout. Diferenciar ausente, oculto e sem resposta no contrato sem expor valores restritos. |
| [bulk](../../apps/api/src/modules/bulk) | Execução de operações em massa por comando, cursor e relatório. O worker usa uma transação por item e compara o cursor. | Usar como referência para importação. Revalidar acesso durante lote e demonstrar progresso de uma conta pequena ao lado de uma grande. Romper dependências mútuas com os três módulos de CRM por contratos de item. |
| [activity](../../apps/api/src/modules/activity) | Histórico dos fatos da conta, regras de visibilidade, filtros e retenção. O log também alimenta distribuição assíncrona. | Testar rollback, quarentena, concorrência de publicação e expiração junto a trabalho pendente. Diferenciar fato de negócio, atualização do painel e tentativa de entrega. |

**Decisão.** O dono do negócio deve oferecer um comando de edição que aceite subconjuntos de valor e tags. A API, o painel e o MCP podem continuar com contratos externos diferentes. Todos devem usar a mesma semântica de transação para uma intenção indivisível. Onde o produto permite resultado parcial, como importação em massa, deve haver resultado individual durável e explícito.

## 4. Campanhas, automação e inteligência

| Módulo da API | Comportamento e responsabilidade | Garantia a exigir |
|---|---|---|
| [email-marketing](../../apps/api/src/modules/email-marketing) | Guarda público, cópia, envio programado e rastreamento. O turno considera limite diário, o maior consumo local ou do provedor, pausa e descadastro. O ID do destinatário segue como chave de idempotência. | **Reproduzido.** Mudança de supressão após montar o lote não impede a segunda chamada simulada. Testar ainda troca de endereço, clique de máquina, pausa durante o envio e limite de validade da deduplicação pelo parceiro. |
| [webhooks](../../apps/api/src/modules/webhooks) | Distribui fatos da conta, entregas por alvo e entregas ao agente. O destino e a assinatura são resolvidos por tentativa. Há reserva, ciclo, repetição e operação manual. | Definir o que acontece com uma tentativa antiga depois de trocar URL, pausar agente ou remover recurso. Guardar o identificador da decisão e do efeito sem copiar o corpo para o log. |
| [ai-actions](../../apps/api/src/modules/ai-actions) | Regras, comparação, reserva, trabalhos, ações, aprovações, repasses e confirmações. Trabalho recebido e trabalho terminado são etapas diferentes. | Exercitar atraso de aprovação, empate, ida e volta de dono, conversa nova e alteração de política. Exigir que o adaptador real implemente a checagem de operação e separar testes de compatibilidade da lógica de autorização. |
| [public-api](../../apps/api/src/modules/public-api) | Expõe REST/MCP, resolve ações, monta contexto e integra os demais módulos. Importa valores de 17 dos outros 22 módulos. | Mover transações e validações finais para os módulos donos. Gerar catálogo, validação de entrada e exemplos a partir de um contrato testado. Testar o mesmo comando direto, aprovado e repetido. |
| [ai](../../apps/api/src/modules/ai) | Documentos por conta, extração, fragmentos, embeddings e consulta. A busca híbrida combina rankings em uma transação de leitura consistente. A integração pode recorrer a texto se falhar o embedding da pergunta. | Manter teste de recuperação com pergunta e fonte esperada, isolamento entre contas, substituição e exclusão. Medir custo e precisão da busca antes de mudar índices ou modelos. |

## 5. React e os contratos de apresentação

A web deveria mostrar estados que o servidor já consegue comprovar. O vínculo entre uma tela e o cache é uma decisão de produto porque pode mudar a resposta que o operador dá ao cliente.

| Módulos web | Comportamento a proteger | Prova a adicionar ou preservar |
|---|---|---|
| [auth](../../apps/web/src/modules/auth), [team](../../apps/web/src/modules/team), [platform](../../apps/web/src/modules/platform) | Sessão, convites e capacidades de acesso. | Simular troca de conta sem desmontar a aba, perda de acesso durante mutação e chegada atrasada de resposta. Verificar descarte dos dados do escopo anterior. |
| [account](../../apps/web/src/modules/account), [settings](../../apps/web/src/modules/settings), [webhooks](../../apps/web/src/modules/webhooks) | Configurações, credenciais, origens e entregas. | Exibir modo efetivo, última entrega, tentativa seguinte e acesso revogado. Uma URL copiada precisa guardar o perfil MCP escolhido. |
| [contacts](../../apps/web/src/modules/contacts), [custom-fields](../../apps/web/src/modules/custom-fields), [activity](../../apps/web/src/modules/activity) | Perfil, respostas, tags e trilha. | Manter formulário aberto em duas abas. Uma edição externa deve sinalizar conflito sem apagar um rascunho. Comparar valor visível, histórico e leitura do agente. |
| [pipeline](../../apps/web/src/modules/pipeline) | Quadro, colunas, filtros e edições. | Preservar o teste de 90 cartões que restringe a releitura às colunas afetadas. Acrescentar duas movimentações simultâneas e rollback só da mutação perdedora. |
| [conversations](../../apps/web/src/modules/conversations), [messaging](../../apps/web/src/modules/messaging), [devices](../../apps/web/src/modules/devices) | Chat, envio, sincronização e disponibilidade do canal. | Tratar retorno incerto, scroll em histórico longo, upload interrompido, reconexão e recuperação do progresso após troca de réplica. |
| [official](../../apps/web/src/modules/official), [instagram](../../apps/web/src/modules/instagram), [templates](../../apps/web/src/modules/templates) | Diferenças de canal, credenciais e templates. | Distinguir expiração da janela, template indisponível e dispositivo desligado. Revalidar ao enviar. |
| [ai-actions](../../apps/web/src/modules/ai-actions), [knowledge](../../apps/web/src/modules/knowledge) | Pendências, execução, intervenção humana e documentação. | Sinalizar uma nova pendência uma vez, reconciliar em silêncio e mostrar fonte e revisão quando a decisão usa documento. |
| [email-marketing](../../apps/web/src/modules/email-marketing) | Prévia, campanha, quota, pausa e resultado. | Separar elegíveis na prévia, efetivamente admitidos, suprimidos depois, aceitos, falhos e incertos. |
| [development](../../apps/web/src/modules/development) | Galeria e exemplos do design system. | Manter um registro canônico do componente. Usar o catálogo como verificação de consistência e preservar o bloqueio de módulos de desenvolvimento na build pública. |

**Leitura do acoplamento.** O levantamento encontrou referências estáticas recíprocas em `bulk ↔ contacts/custom-fields/pipeline` e `auth ↔ team` na web. Um par entre pastas pode ser legítimo e não significa ciclo de inicialização. O [teste atual](../../apps/api/src/test/architecture/module-boundaries.spec.ts) procura ciclos de execução em arquivos de contatos e pipeline. Expandir gradualmente para todo o grafo, separar importações de tipos e falhar primeiro apenas nas novas arestas proibidas. A regra deve impedir dependência de implementação estrangeira, sem forçar uma pasta por classe.

## 6. Padrão de entrega recomendado

1. Para cada comando, documentar ator, conta, recurso, permissão, pré-condição, efeito, chave de repetição, evento e comportamento após interrupção. Começar por edição de negócio, envio de campanha, importação e resposta de chat.
2. Compartilhar contratos públicos e validação onde possível. Manter dependência de Prisma e de SDK no adaptador. O transporte traduz erro de domínio para erro de API ou MCP e o painel traduz em uma decisão compreensível.
3. Cobrir três testes por comando crítico. Um caso permitido, um que perdeu validade durante a execução e um processo interrompido após o efeito. Incluir variações de origem e conta. Repetir com o banco real quando o comportamento depender de transação, índice ou trigger.
4. Medir a operação pelo resultado percebido. Uma resposta HTTP 200 sem trabalho concluído, um lote completo com contadores errados ou uma tela desatualizada são resultados diferentes de sucesso de negócio.
