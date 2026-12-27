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

## Distribuir eventos entre agentes

A migração `20270215000010_operation` habilita o registro de decisões. Atualize o pacote de tipos compartilhados, o Prisma Client, a API, os workers e o painel antes de ativar uma conta. O modo inicial é **Comparação**. Ele registra a previsão e mantém as entregas habituais, inclusive as que já se sobrepunham. Em um LAB, mantenha os envios reais bloqueados.

1. Em **Ações da IA → Operação → Como funciona**, abra a origem e selecione o agente. O mapa usa os canais, funis, campanhas e inscrições da conta. Os números representam a amostra de até 50 decisões recentes.
2. Em **O que ele ouve**, escolha eventos e alcance. Salve alterações de inscrição antes de configurar **Distribuição**. Em **Ações**, revise a política. A inscrição define elegibilidade, a regra delimita quando participar e a política limita o que fazer.
3. Em **Distribuição**, combine os filtros desejados. Cada regra exige todos os seus filtros. O agente pode ter alternativas. Para uma conversa livre, a maior prioridade entre os responsáveis elegíveis vence. Uma inscrição sem regra específica entra com prioridade zero. Uma pessoa com a conversa ou o negócio atribuído tem precedência. A prioridade não substitui um responsável existente.
4. Use **Simular** antes de aplicar. A simulação reutiliza os fatos e destinatários originais da amostra e considera os agentes atualmente habilitados. Não reconstrói vínculos antigos ausentes nem testa a disponibilidade do OpenBot. Sem amostra, apenas a configuração pode ser avaliada.
5. Em **Configurar**, revise as divergências, conclua trabalhos em andamento e só então escolha **Distribuição ativa**. Cada publicação gera uma versão. Em **O que aconteceu**, abra um evento para conferir a decisão, trabalhos e ações. Vários eventos podem citar o mesmo trabalho. Use o ID de ação para contabilizar o efeito uma vez.
6. Em caso de empate ativo, escolha um dos finalistas enquanto o contexto continuar válido. Se houver mudança de versão, responsável ou pedido, confira a situação atual. Restaurar uma versão cria outra revisão e mantém as decisões registradas. Não reenvia trabalhos concluídos, não desfaz ações anteriores e não restaura credenciais.

### Exemplos de configuração

| Entrada | Configuração | Resultado esperado em modo ativo |
| --- | --- | --- |
| Mensagem em dispositivo comercial livre | Lia e Caio ouvem mensagens. Lia tem prioridade 20 nesse dispositivo e Caio tem 10 | Lia recebe o trabalho. Se as prioridades forem iguais, a resposta fica em revisão |
| Mensagem em conversa atribuída ao suporte | Caio está ativo e inscrito | Caio continua. Se estiver indisponível, a equipe vê a ausência de cobertura |
| Qualificação → Proposta | Pedro ouve mudança de etapa, assume de Lia e filtra pelo funil e pela etapa de destino | A atribuição do negócio muda na transação da decisão. O repasse opcional da conversa exige um único chat individual daquele contato com Lia |
| Clique em campanha | Filtrar pelo ID da campanha e definir o responsável | O trabalho só pode editar dados, campos ou etiquetas do contato correspondente, conforme a política. Não autoriza iniciar conversa nem escolher um negócio |

Na rotina do OpenBot passe o `workId` recebido nas chamadas de escrita. O Pingo verifica o trabalho, o responsável, o recurso e a versão. Um observador só acompanha. Um colaborador pode adicionar nota a negócio próprio dentro do contexto autorizado. Ações sobre negócio a partir de uma conversa exigem um único negócio aberto correspondente. Para novo atendimento, confira o contexto de novo. Um trabalho antigo não serve como autorização permanente.

A decisão cobre início de chat e mensagem recebida, entrada de lead, criação, mudança de etapa, ganho, perda e reabertura de negócio e cinco interações de e-mail. Lotes, avisos de fila, repasses, aprovações e demais notificações conservam seus mecanismos de entrega. Webhooks gerais da conta continuam independentes. Em modo ativo, uma notificação sem decisão não autoriza escrever no chat ou negócio.

### Administrar pelo MCP

Um administrador designa em **Operação → Configurar** um token exclusivo com acesso a todos os agentes. Use o perfil completo em uma conexão de gestão separada. O Jev pode usar essa conexão quando solicitado. A resolução comum funciona no Pingo sem chamada a outro modelo.

| Ferramenta | Uso |
| --- | --- |
| `operation_get` | Consulte `config`, opções, versões e decisões. Para continuar, passe `next` como `cursor` |
| `operation_simulate` | Envie `config` inteira com as regras propostas. Confira `warnings` e `sample` |
| `operation_apply` | Envie a configuração completa com a mesma `revision`. Se a versão mudou, releia e simule novamente |
| `operation_resolve` | Passe `eventId` e um `agentId` de `finalists` para decidir um empate |
| `operation_rollback` | Passe a versão corrente em `revision` e a versão desejada em `target`. A versão zero restaura comparação sem regras adicionais |

A gestão pelo MCP não pode conceder a si própria a credencial. Para desabilitá-la, remova a seleção no painel ou revogue o token. Mantenha cada agente operacional com sua credencial restrita.
