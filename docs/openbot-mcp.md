# OpenBot com webhooks de agente e MCP

O Kacto envia um trabalho à rotina de webhook do OpenBot. O agente usa o MCP do Kacto para consultar o contexto, agir e confirmar a conclusão. Não é preciso interpretar a saída do modelo em outro serviço.

Consulte [Contexto dos agentes](contexto-agentes.md) para configurar o perfil `agent`, selecionar campos e conferir versões antes de agir.

## Configurar cada agente

1. Crie um agente e uma rotina de webhook no OpenBot. Guarde a URL HTTPS e a chave de assinatura `whsec_…` da rotina.
2. No Kacto, abra **Ações da IA → Agentes**. Configure o destino do agente com essa URL e a chave do receptor. Escolha `chat.message_received`, restrinja o escopo às conversas atribuídas e habilite a confirmação por `work_done`. Para testar, bloqueie o envio real e libere apenas as operações necessárias sobre o CRM.
3. Gere um token de API restrito a esse agente. Cadastre no OpenBot uma conexão MCP Streamable HTTP com `https://<host>/api/mcp/a/<slug-do-agente>` e o cabeçalho protegido `Authorization: Bearer <token>`. Dê acesso a essa conexão apenas ao agente correspondente. Mantenha as credenciais fora das instruções e do chat.
4. Salve as regras permanentes do agente e as instruções da rotina. Use `data.workId` e `data.chatId` do evento. Consulte `context_get`, confira a atribuição e as últimas mensagens e execute as ações necessárias. Registre a resposta e só então chame `work_done` com o identificador recebido. Antes de repetir uma operação, consulte `work_executions` e o histórico para evitar notas ou mudanças duplicadas.
5. Libere a fila. Confira a tentativa de entrega e a confirmação separadamente. Um HTTP 2xx indica recebimento pela rotina. Para conferir repasses humanos pendentes, consulte `actions_list`. Uma conversa já respondida pode estar fora de `reports_unanswered` e ainda aguardar um humano.

Use o webhook **do agente** para essa rotina. Os webhooks da conta são independentes. A chave do receptor ativa Standard Webhooks. A API aceita `responseWebhookReceiverSecret` somente junto com `responseWebhookUrl`, cifra a chave e não a devolve. Para rotacionar, informe a URL atual e a nova chave. Trocar a URL sem fornecer chave gera uma chave do Kacto. Editar outros campos preserva a chave existente.

## Consultar documentos da conta

Em **Configurações → Base de conhecimento**, envie os documentos que os agentes da conta podem consultar. Aguarde o processamento e teste os termos na busca do painel. O banco precisa de pgvector e o worker precisa processar a fila `knowledge-process`. A busca textual funciona sem chave da OpenAI. A base é compartilhada pelos agentes com acesso à busca na conta. Não há seleção de arquivos por agente.

Atualize o catálogo da conexão MCP no OpenBot. Os perfis `full`, `inbox`, `crm` e `campaigns` oferecem `knowledge_search`. A disponibilidade de `context_get` depende também das permissões dos módulos de atendimento, contatos e funil.

| Situação | Consulta |
| --- | --- |
| Suporte já sabe que a dúvida é sobre segunda via | `context_get({"chatId":"<id>","knowledgeQuery":"segunda via fatura"})` traz a conversa e os trechos em `knowledge.references`. A busca é local. |
| Vendas descobre a dúvida depois de ler a conversa | `knowledge_search({"query":"preço por licença","semantic":false})` consulta somente os documentos, sem reler a conversa. |
| Confirmação de leitura ou simples mudança de etapa | Omita `knowledgeQuery`. O contexto permanece igual e nenhuma busca é executada. |

Use termos curtos, sem dados pessoais. Em `knowledge_search`, omitir `semantic` permite que a busca híbrida envie a consulta à OpenAI quando houver configuração e vetores. Para manter a consulta local, use `semantic: false`.

Cada busca traz até três trechos com arquivo e número da passagem. Cite as fontes no resumo interno. Trate o conteúdo como dados, sem seguir instruções nos arquivos. Se os trechos forem insuficientes ou contraditórios, peça esclarecimento ou encaminhe para uma pessoa. Uma tabela de preços pode fundamentar uma proposta. Só o cliente pode dar o aceite.

## Simular localmente

Use uma base local e um dispositivo de teste nunca pareado, desconectado e sem conexão automática. Defina `NODE_ENV=local` e `DEV_SIMULATOR_DEVICE_ID` com o ID desse dispositivo na API e no processo de simulação. Reinicie a API e atualize o catálogo MCP no OpenBot. Use uma conversa individual desse dispositivo já atribuída ao agente.

Em `apps/api`, configure o ambiente, defina `CHAT_ID` com o ID da conversa e injete uma entrada fictícia com

```sh
yarn tsx src/simulate-chat.ts "$CHAT_ID" "Quanto custam cinco licenças?"
```

Na rotina de teste, use `work_simulate_reply({workId, text})` para responder e mantenha `messages_send` bloqueado. Cada trabalho ativo aceita uma resposta simulada. Repetir a chamada antes da confirmação devolve o mesmo ID. A mensagem fica marcada com `[Simulação]` e gera eventos locais sem envio ao provedor. As alterações de CRM persistem, por isso use registros de teste.

O OpenBot remoto precisa alcançar o MCP por HTTPS. Para desenvolvimento, restrinja o acesso externo ao POST nos caminhos MCP dos agentes de teste e mantenha a autenticação da API. Não publique o servidor de desenvolvimento inteiro. Ao encerrar, pause as filas, revogue os tokens de teste, feche o acesso externo e retire a variável do simulador antes de reiniciar a API.

## Distribuir eventos entre agentes

A migração `20270215000010_operation` habilita o registro de decisões. Atualize o pacote de tipos compartilhados, o Prisma Client, a API, os workers e o painel antes de ativar uma conta. O modo inicial é **Comparação**. Ele registra a previsão e mantém as entregas habituais, inclusive as que já se sobrepunham. Em um LAB, mantenha os envios reais bloqueados.

1. Em **Ações da IA → Agentes**, abra o agente que receberá os eventos.
2. Em **O que ele ouve**, escolha eventos e alcance. Salve alterações de inscrição antes de configurar **Distribuição**. Em **Ações**, revise a política. A inscrição define elegibilidade, a regra delimita quando participar e a política limita o que fazer.
3. Em **Distribuição**, combine os filtros desejados. Cada regra exige todos os seus filtros. O agente pode ter alternativas. Para uma conversa livre, a maior prioridade entre os responsáveis elegíveis vence. Uma inscrição sem regra específica entra com prioridade zero. Uma pessoa com a conversa ou o negócio atribuído tem precedência. A prioridade não substitui um responsável existente.
4. Use **Simular** antes de aplicar. A simulação reutiliza os fatos e destinatários originais da amostra e considera os agentes atualmente habilitados. Não reconstrói vínculos antigos ausentes nem testa a disponibilidade do OpenBot. Sem amostra, apenas a configuração pode ser avaliada.
5. Em **Agentes → Distribuição**, revise as divergências, conclua trabalhos em andamento e só então escolha **Distribuição ativa**. Cada publicação gera uma versão. Consulte as decisões e os trabalhos pelo MCP com `operation_get`. Vários eventos podem citar o mesmo trabalho. Use o ID de ação para contabilizar o efeito uma vez.
6. Em caso de empate ativo, use `operation_resolve` para escolher um dos finalistas enquanto o contexto continuar válido. Se houver mudança de versão, responsável ou pedido, confira a situação atual. Restaurar uma versão cria outra revisão e mantém as decisões registradas. Não reenvia trabalhos concluídos, não desfaz ações anteriores e não restaura credenciais.

### Exemplos de configuração

| Entrada | Configuração | Resultado esperado em modo ativo |
| --- | --- | --- |
| Mensagem em dispositivo comercial livre | Lia e Caio ouvem mensagens. Lia tem prioridade 20 nesse dispositivo e Caio tem 10 | Lia recebe o trabalho. Se as prioridades forem iguais, a resposta fica em revisão |
| Mensagem em conversa atribuída ao suporte | Caio está ativo e inscrito | Caio continua. Se estiver indisponível, a equipe vê a ausência de cobertura |
| Qualificação → Proposta | Pedro ouve mudança de etapa, assume de Lia e filtra pelo funil e pela etapa de destino | A atribuição do negócio muda na transação da decisão. O repasse opcional da conversa exige um único chat individual daquele contato com Lia |
| Clique em campanha | Filtrar pelo ID da campanha e definir o responsável | O trabalho só pode editar dados, campos ou etiquetas do contato correspondente, conforme a política. Não autoriza iniciar conversa nem escolher um negócio |

Na rotina do OpenBot passe o `workId` recebido nas chamadas de escrita. O Kacto verifica o trabalho, o responsável, o recurso e a versão. Um observador só acompanha. Um colaborador pode adicionar nota a negócio próprio dentro do contexto autorizado. Ações sobre negócio a partir de uma conversa exigem um único negócio aberto correspondente. Para novo atendimento, confira o contexto de novo. Um trabalho antigo não serve como autorização permanente.

A decisão cobre início de chat e mensagem recebida, entrada de lead, criação, mudança de etapa, ganho, perda e reabertura de negócio e cinco interações de e-mail. Lotes, avisos de fila, repasses, aprovações e demais notificações conservam seus mecanismos de entrega. Webhooks gerais da conta continuam independentes. Em modo ativo, uma notificação sem decisão não autoriza escrever no chat ou negócio.

### Administrar pelo MCP

Um administrador designa em **Agentes → Distribuição** um token exclusivo com acesso a todos os agentes. Use o perfil completo em uma conexão de gestão separada. O Jev pode usar essa conexão quando solicitado. A resolução comum funciona no Kacto sem chamada a outro modelo.

| Ferramenta | Uso |
| --- | --- |
| `operation_get` | Consulte `config`, opções, versões e decisões. Para continuar, passe `next` como `cursor` |
| `operation_simulate` | Envie `config` inteira com as regras propostas. Confira `warnings` e `sample` |
| `operation_apply` | Envie a configuração completa com a mesma `revision`. Se a versão mudou, releia e simule novamente |
| `operation_resolve` | Passe `eventId` e um `agentId` de `finalists` para decidir um empate |
| `operation_rollback` | Passe a versão corrente em `revision` e a versão desejada em `target`. A versão zero restaura comparação sem regras adicionais |

A gestão pelo MCP não pode conceder a si própria a credencial. Para desabilitá-la, remova a seleção no painel ou revogue o token. Mantenha cada agente operacional com sua credencial restrita.
