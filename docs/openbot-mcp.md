# OpenBot com webhooks de agente e MCP

O Pingo envia um trabalho à rotina de webhook do OpenBot. O agente usa o MCP do Pingo para consultar o contexto, agir e confirmar a conclusão. Não é preciso interpretar a saída do modelo em outro serviço.

## Configurar cada agente

1. Crie um agente e uma rotina de webhook no OpenBot. Guarde a URL HTTPS e a chave de assinatura `whsec_…` da rotina.
2. No Pingo, abra **Ações da IA → Agentes**. Configure o destino do agente com essa URL e a chave do receptor. Escolha `chat.message_received`, restrinja o escopo às conversas atribuídas e habilite a confirmação por `work_done`. Para testar, bloqueie o envio real e libere apenas as operações necessárias sobre o CRM.
3. Gere um token de API restrito a esse agente. Cadastre no OpenBot uma conexão MCP Streamable HTTP com `https://<host>/api/mcp/a/<slug-do-agente>` e o cabeçalho protegido `Authorization: Bearer <token>`. Dê acesso a essa conexão apenas ao agente correspondente. Mantenha as credenciais fora das instruções e do chat.
4. Salve as regras permanentes do agente e as instruções da rotina. Use `data.workId` e `data.chatId` do evento. Consulte `context_get`, confira a atribuição e as últimas mensagens e execute as ações necessárias. Registre a resposta e só então chame `work_done` com o identificador recebido. Antes de repetir uma operação, consulte `work_executions` e o histórico para evitar notas ou mudanças duplicadas.
5. Libere a fila. Confira a tentativa de entrega e a confirmação separadamente. Um HTTP 2xx indica recebimento pela rotina. Para conferir repasses humanos pendentes, consulte `actions_list`. Uma conversa já respondida pode estar fora de `reports_unanswered` e ainda aguardar um humano.

Use o webhook **do agente** para essa rotina. Os webhooks da conta são independentes. A chave do receptor ativa Standard Webhooks. A API aceita `responseWebhookReceiverSecret` somente junto com `responseWebhookUrl`, cifra a chave e não a devolve. Para rotacionar, informe a URL atual e a nova chave. Trocar a URL sem fornecer chave gera uma chave do Pingo. Editar outros campos preserva a chave existente.

## Simular localmente

Use uma base local e um dispositivo de teste nunca pareado, desconectado e sem conexão automática. Defina `NODE_ENV=local` e `DEV_SIMULATOR_DEVICE_ID` com o ID desse dispositivo na API e no processo de simulação. Reinicie a API e atualize o catálogo MCP no OpenBot. Use uma conversa individual desse dispositivo já atribuída ao agente.

Em `apps/api`, configure o ambiente, defina `CHAT_ID` com o ID da conversa e injete uma entrada fictícia com

```sh
yarn tsx src/simulate-chat.ts "$CHAT_ID" "Quanto custam cinco licenças?"
```

Na rotina de teste, use `work_simulate_reply({workId, text})` para responder e mantenha `messages_send` bloqueado. Cada trabalho ativo aceita uma resposta simulada. Repetir a chamada antes da confirmação devolve o mesmo ID. A mensagem fica marcada com `[Simulação]` e gera eventos locais sem envio ao provedor. As alterações de CRM persistem, por isso use registros de teste.

O OpenBot remoto precisa alcançar o MCP por HTTPS. Para desenvolvimento, restrinja o acesso externo ao POST nos caminhos MCP dos agentes de teste e mantenha a autenticação da API. Não publique o servidor de desenvolvimento inteiro. Ao encerrar, pause as filas, revogue os tokens de teste, feche o acesso externo e retire a variável do simulador antes de reiniciar a API.
