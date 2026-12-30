# Integridade do CRM e regras de produto

**Decisões de produto.** O atendimento é uma flag informativa do chat. Toda entidade excluída fica na lixeira por 30 dias. O [diagnóstico técnico](processamento-do-crm.md) descreve a base `develop` em `7d36ad77`. “Hoje” indica o comportamento observado nessa revisão. A [política vigente](operating-policy.md) precisa incorporar a regra de exclusão antes da ativação do expurgo.

## Atendimento em aberto ou fechado

**Encerrar** marca o atendimento como **Fechado**. **Reabrir** marca **Em aberto**. Só uma alteração explícita muda a flag. O chat, seu histórico e sua posição na caixa permanecem os mesmos ao mudar a flag.

- A flag não interfere em recebimento, envio, responsável, distribuição, prioridade, prazos do canal ou agendamentos. Alterá-la não gera mensagens, webhooks ou novos atendimentos.
- Arquivar, desarquivar, excluir e restaurar preservam a flag. Só excluir inicia o prazo da lixeira.

### Filtro de atendimento na lista de chats

Em **Chats → Filtros → Atendimento**, escolher uma opção por vez. Trocar o filtro só muda a lista. As opções são independentes da janela de envio do canal e de quem respondeu por último.

| Opção | Chats exibidos |
| --- | --- |
| Todos | Padrão. Inclui os dois estados. Limpar o filtro de atendimento volta a esta opção e preserva os demais filtros. |
| Em aberto | Apenas os chats com atendimento em aberto. |
| Fechado | Apenas os chats com atendimento fechado, inclusive os que receberam mensagens depois do encerramento. |

**Padrão.** Chats novos e antigos sem flag começam em **Em aberto**. Preservar estados já definidos. A idade do chat, o tempo sem resposta e a janela do canal não determinam o estado.

Combinar a opção com a busca de chats, aba e demais filtros dentro das permissões atuais. Respeitar a ordenação existente. Se um chat deixar de corresponder, retirar a linha da lista e manter a conversa selecionada enquanto houver acesso. Sem resultados, permitir limpar o filtro.

**Exemplo de aceite.** Ana filtra por **Em aberto** e encerra um atendimento. A linha sai da lista e a conversa continua na tela. O cliente escreve e Ana responde no mesmo chat. O atendimento continua fechado. A conversa aparece em **Fechado** e **Todos**, com os demais filtros iguais. Só volta a **Em aberto** quando alguém a reabre.

## Decisões e consequências

Hoje uma exclusão de contato pode apagar negócios, notas e respostas, embora o contato ainda exista. O conector QR também pode reservar uma saída pendente após a exclusão do chat. Corrigir esses dois fluxos é condição para oferecer recuperação confiável.

| Decisão | Regra de produto | Custo ou consequência |
| --- | --- | --- |
| O cliente voltou a escrever. Qual conversa usar? | Uma entrada válida desarquiva o chat. Durante os 30 dias, uma mensagem direta inédita, posterior à exclusão e de identidade confirmada, reativa o contato no mesmo ID e só o chat elegível daquele dispositivo que saiu junto dele. | Conservar a flag. Se o chat foi excluído diretamente, usar outro. Negócios e demais chats conservam os prazos. Recibos, grupos, importações e histórico sincronizado não reativam. |
| Quem pode excluir e restaurar? | Para exclusão individual, exigir acesso de escrita e autorização sobre o alcance. Reservar exclusões em massa, mudanças globais destrutivas e lixeira ao administrador autorizado da conta. | Apenas uma sessão humana de administrador pode consultar e restaurar. O autor sem esse perfil, suporte, agentes e integrações não acessam a lixeira, inclusive por ID ou contagem. |
| O que acontece se o negócio mudar após a prévia? | Se o impacto mudar, invalidar o conjunto e pedir nova prévia. | Preservar a edição concorrente. Nenhum item do lote é aplicado parcialmente. |
| Ao mudar o endereço de um webhook, quem recebe os eventos antigos? | Pausar as entregas até o administrador confirmar que o destinatário continua o mesmo ou encerrar as pendências anteriores. | Interrompe a entrega durante a troca, mas evita transferir dados antigos silenciosamente a outro destinatário. |

## O que fica visível

- **Arquivar** retira o item da rotina e das novas seleções. Preserva os vínculos e permite consulta autorizada e desarquivamento. No chat, o retorno à caixa preserva a flag de atendimento.
- **Excluir** retira o item das listas, buscas, contagens operacionais, exportações comuns, sugestões e ações automáticas. A lixeira respeita o perfil de administrador, a conta, o módulo e o canal. Relatórios comuns preservam apenas o histórico autorizado, sem acesso à ficha excluída ou à lixeira. Após o expurgo, ficam somente agregados sem identificação. Previsões e totais em aberto usam apenas registros ativos.
- **Restaurar** recupera a mesma identidade e as dependências elegíveis da exclusão, preservando descadastros de marketing. Registra um novo evento, sem repetir disparos, autorizações ou webhooks antigos. Uma colisão de telefone, e-mail, nome ou destino exige resolução explícita. Nunca reunir pessoas só por coincidência de nome ou telefone.
- **Eliminar definitivamente** é automático ao vencer o prazo. A política atual prevê contatos, negócios, histórico comercial e mensagens durante a vida da conta. Formalizar a exceção para exclusões explícitas e separar dados com retenção própria antes de ativar a limpeza.

### Lixeira da conta

Em **Configurações da conta → Lixeira**, separar a lista por entidade. Abrir em **Contatos** ou na primeira categoria autorizada caso o administrador não tenha acesso a contatos. Mostrar autor, data de exclusão e vencimento. Permitir restauração individual e em lote, sem suporte.

Contar 720 horas desde a exclusão confirmada no servidor. No instante do vencimento, encerrar a recuperação e eliminar em fila o registro e seu histórico exclusivo. Uma reserva válida anterior ao limite protege o pedido até sua conclusão ou reconciliação. Uma demora na limpeza não prorroga o acesso. Cancelar a recuperação libera reservas e encaminha ao expurgo o que já venceu.

Na prévia, selecionar todos os dependentes elegíveis da mesma exclusão. Permitir desmarcar os opcionais e resolver conflitos. Excluir da prévia os dados e contagens restritos. Preservar prazos anteriores e os dos itens desmarcados. Revalidar permissões, versões e dependências antes de aplicar o conjunto.

### Identidade e mesclagem

Deduplicar a entrada por conta, canal, destino e ID externo antes de escolher a conversa. A reativação exige reserva da entrada validada antes do vencimento. Depois do limite, iniciar uma nova ficha se não houver uma ativa. Uma repetição antiga não cria outra pessoa.

Se a identidade estiver em disputa, manter uma conversa restrita, sem ficha provisória nem dados antigos. Permitir resposta à origem verificada. Coincidência de nome, telefone ou e-mail não autoriza recuperar histórico. Exigir revisão antes de unir duas fichas existentes.

A mesclagem exige acesso às duas fichas e aos dependentes, escolha da principal e resolução de conflitos. Manter telefones e e-mails distintos, autoria, negócios, restrições de marketing e acessos por canal. Cancelar durante o preparo preserva as fichas. Após a gravação final, a união é definitiva. O ID incorporado aponta para a principal e não entra na lixeira.

## Dados antigos após uma edição

| Ação | Hoje | Regra de produto |
| --- | --- | --- |
| Renomear ou recolorir tag | O mesmo ID atende contatos e negócios. A apresentação atual acompanha a edição. Eventos que guardam o rótulo preservam a escrita original. | Atualizar apenas o catálogo. Filtros continuam pelo ID. Registrar uma alteração administrativa com antes e depois, sem simular remoção e reaplicação em cada ficha. |
| Excluir uma tag | A exclusão física desfaz as duas classes de vínculos em cascata. A contagem de contatos pode omitir o impacto em negócios. Um webhook de captura ignora tags ausentes. | Exibir contatos, negócios e regras dependentes. Exigir troca ou desligamento das dependências ativas. Manter vínculos inativos para recuperação. Filtro salvo com tag indisponível exige revisão e nunca se transforma em “todos”. Recriar o nome gera outra identidade. |
| Editar modelo ou campo | A estrutura tem versões. Por padrão, os vínculos existentes conservam a versão. Há atualização individual e em lote. | Manter esse padrão para contatos e negócios. Mostrar quantos registros estão em cada versão antes de aplicar aos existentes. Uma versão nova só para novos vínculos não pode entrar por engano na repetição de uma atualização anterior. |
| Trocar tipo, remover campo, renomear opção ou exigir resposta | Trocar tipo cria outro ID. Opções removidas são arquivadas. A versão antiga ainda pode aceitar respostas. Após atualizar, campos arquivados com resposta continuam na leitura e novos campos começam sem o valor padrão. | Conservar a resposta original identificada por versão e campo. Mostrar valores retirados em modo de leitura após a atualização. Alterar rótulo mantém o ID da opção. Impedir novas escolhas de opção retirada na versão nova. Não converter tipos automaticamente. Sinalizar pendência de campo obrigatório sem impedir alterações alheias ao formulário. |
| Ocultar, desvincular, arquivar ou excluir modelo | Ocultar e desvincular preservam respostas. Arquivar esconde o modelo e pode ser revertido. Excluir o esconde e inicia remoção física de respostas e estrutura em segundo plano. | Tornar explícitos os alcances de uma ficha e de toda a conta. Preservar respostas na exclusão lógica. Só eliminar após 30 dias, inclusive nas fichas desvinculadas. |

Nomes ativos são únicos por conta para tags e para modelos, e por modelo para campos, sem distinguir maiúsculas e minúsculas. Se o nome só existe na lixeira, o administrador pode restaurar ou criar um item independente. Quem só pode criar não vê o anterior. Restaurar depois do reúso exige desocupar ou trocar o nome. O novo ID não herda vínculos ou respostas.

Para migrar fichas existentes, selecionar os vínculos e revisar impacto, versão e padrões. **Preencher campos vazios** começa desmarcado. Zero é uma resposta. Se a seleção ou os vazios aprovados mudarem, exigir nova prévia.

**Exemplo de aceite.** “VIP” passa a “Premium”. O cartão mostra Premium, o histórico diz que a equipe aplicou VIP e o filtro retorna as mesmas pessoas. Se a equipe excluir a tag, uma campanha ainda em preparação pede revisão do filtro. Uma campanha cuja lista já foi confirmada mantém os IDs e confere a elegibilidade de cada envio.

**Outro exemplo.** “Prazo” era texto com resposta “a combinar” e passou a data. A ficha antiga permanece na versão anterior até a atualização. Depois, a data começa vazia, a resposta antiga continua consultável e o relatório não soma texto e datas na mesma coluna.

## Exclusão e retorno por recurso

| Recurso | Comportamento observado | Decisão e limite da restauração |
| --- | --- | --- |
| Contato | Marca contato e chats vinculados. A exclusão comum apaga negócios e respostas. A mesclagem tem regras próprias de transferência. | Excluir logicamente os dependentes da mesma operação, interromper agendamentos e retirar o contato dos envios futuros. Restaurar apenas os registros retirados por essa exclusão. Não desfazer uma mesclagem nem vincular automaticamente a uma conversa nova. |
| Negócio | A exclusão física remove inclusive notas, tags associadas e valores próprios. O contato permanece. Há evento de remoção. | Preservar dados e o último estado fora do quadro. Restaurar na origem e etapa válidas, com responsável ainda elegível. Se faltarem, pedir destino e deixar sem responsável. Restaurar um ganho não registra nova venda. |
| Chat | Sai da caixa, as mensagens ficam. Uma mensagem mais recente que o pedido pode manter o chat ativo mesmo com retorno de sucesso. A identidade excluída pode ter novas entradas descartadas. | Informar conflito se chegou mensagem concorrente. Preservar o histórico privado e a flag de atendimento. Cancelar pendências ainda não reservadas junto com a exclusão. Para envios em curso, informar o risco de entrega e conferir o recibo. Se já houver outro chat ativo da mesma identidade no dispositivo, restaurar o antigo somente como histórico. |
| Origem do pipeline | A exclusão física elimina etapas e negócios associados, com registro das remoções. O contato fica. | Transferir os negócios para destino compatível ou incluí-los explicitamente na exclusão. Rever integrações e saldo na transação final. Preservar atribuição histórica e prazos independentes. Restaurar com captação pausada. |
| Etapa | Base e Concluído são fixas. Os cartões de uma etapa retirada vão para Base e a etapa é apagada. | Exigir destino aberto na mesma origem, sugerindo Base. Revalidar o saldo e mover os negócios junto com a retirada da etapa em uma transação final. Restaurar a etapa não move cartões de volta. |
| Grupo de origens | O padrão é protegido. Ao apagar outro grupo, as origens passam ao padrão. | Manter essa transferência com confirmação, preservar o grupo inativo e sua ordem anterior. Restaurá-lo vazio evita desfazer reorganizações posteriores. |
| Campanha de e-mail | Tem pausa e cancelamento. Cancelar marca destinatários em fila ou em envio como ignorados. Uma aceitação externa pode chegar depois. | Pausar conserva a possibilidade de retomar. Cancelar é terminal. Exigir cancelamento ou conclusão antes de excluir logicamente. Preservar métricas, lista confirmada, recibos e supressões. Reconciliar envios em curso. Restaurar só para consulta. Reenviar exige outra campanha. |
| Agente de IA | A exclusão desativa, marca a linha e limpa instruções. Descartar trabalhos, cancelar solicitações e liberar responsáveis são passos separados. | Interromper a execução de imediato. Garantir a liberação das conversas para a fila e dos negócios para reatribuição mesmo após falha. Preservar autoria. Recuperar somente como inativo, sem credenciais, instruções apagadas, concessões ou pendências antigas. |
| Membro humano | A participação na conta é distinta do agente de IA e da identidade da pessoa. | Aplicar a [continuidade aprovada](operating-policy.md). Remover só a participação afetada, pausar agendas pessoais e preservar integrações da conta ainda autorizadas. |
| Dispositivo | A remoção física pode levar chats e mensagens por cascata. | Separar desconectar, desabilitar o canal e retirar o dispositivo. Ao excluir, encerrar a sessão e revogar as credenciais. Preservar apenas o identificador necessário aos vínculos históricos pelo prazo aplicável. Restaurar o dispositivo desconectado. |

**Exemplo de recuperação.** Um contato tem dois negócios. Um já estava na lixeira quando o contato foi excluído. Recuperar o contato traz de volta apenas o segundo. Uma mensagem agendada para ontem continua cancelada. O sistema informa os itens que não puderam voltar e o motivo.

**Transição do legado.** Não oferecer restauração completa de dados já destruídos. Manter o tratamento anterior de identidades suprimidas até revisão explícita pela conta. Não importar retroativamente mensagens descartadas. Os novos comportamentos só entram após a migração e os testes de cada domínio.

## Ações em massa

Hoje o painel aceita até 5.000 IDs por seleção de contatos ou negócios, elimina duplicatas e recebe um protocolo HTTP 202. Há progresso persistido por item. O sistema pode contar como sucesso um negócio já na etapa ou no status pedido. Uma nova submissão comum pode criar outra operação.

**Limite de produto.** Aceitar até **1.000 registros por operação** em todos os módulos e canais, incluindo painel, API, MCP e agentes. Aplicar a regra a todas as ações em massa e importações, inclusive restauração e preenchimento retroativo em lote.

- Na seleção explícita ou filtrada, contar os alvos diretos distintos em todas as páginas antes de separar elegíveis e conflitos. Avaliar o impacto nos dependentes à parte.
- Na importação, contar as linhas de dados não vazias do arquivo, sem o cabeçalho, ou cada elemento da lista enviada via API ou MCP. Itens inválidos ou repetidos entram na contagem.
- A partir de 1.001, recusar a operação inteira antes da fila, sem aplicar os primeiros 1.000 nem gerar operações menores. Informar o limite e orientar o usuário a solicitar a execução ao suporte interno.

**Contrato de execução**

1. Fixar IDs únicos, versões relevantes, destino, autor, ação e conta na prévia. Distinguir página, seleção e todos os resultados. Mostrar elegíveis, conflitos e itens sem mudança. Se o custo dos dependentes tornar a operação insegura, encaminhar para análise interna antes do aceite.
2. Confirmar uma vez. A chave é única por conta, origem, autor e ação. Repetição idêntica devolve o protocolo autorizado. Outro conteúdo com a mesma chave gera conflito.
3. Preparar em turnos sem mutações no CRM. Isso inclui novas tags de importação. Permitir cancelamento pelo autor habilitado ou administrador. Cancelamento e gravação final disputam o mesmo protocolo.
4. Revalidar acesso, versões, destinos e dependências. Gravar o conjunto aprovado, os fatos mínimos, o resultado e a intenção de publicação na mesma transação final. Se o cancelamento vencer, descartar o preparo. Após a conclusão, não há função de desfazer.
5. Se a resposta se perder, consultar o protocolo. Após a gravação, recuperar apenas os efeitos pendentes. O relatório técnico paginado fica disponível por 15 dias. A exclusão efetivada continua sujeita à lixeira.

| Comando | Resultado esperado |
| --- | --- |
| Excluir contatos | Contar os negócios e chats afetados antes de confirmar. Tratar cada contato e seus dependentes como uma unidade. Se uma dependência impedir a exclusão, rever a prévia sem aplicar o lote. |
| Excluir negócios | Aplicar a mesma proteção da exclusão individual. Conservar contato, outros negócios, chats e autoria. |
| Mover etapa | Validar origem e destino. Para entrar em Concluído, exigir ganhar ou perder. Hoje sair de Concluído reabre. No lote, exigir confirmação explícita dessa reabertura. Preservar a ordem relativa dos cartões movidos. |
| Mudar status | Ganho e perdido vão para Concluído. Validar o motivo de perda quando informado e guardar seu rótulo. Reabrir volta à etapa anterior ou Base se indisponível. Status igual preserva a data. Alterar só o motivo deve ser uma ação explícita e auditada. |

**Aceite com concorrência.** A prévia de 100 cartões mostra 90 elegíveis, 5 sem mudança e 5 em conflito. O usuário aprova os 90. Se uma edição externa mudar o impacto antes da gravação, nenhum cartão é movido pelo lote. Se a gravação vencer, todos os 90 mudam juntos. Repetir a solicitação não duplica eventos.

### Quando acionar o suporte interno

| Situação | Tratamento |
| --- | --- |
| Exclusão dentro dos 30 dias | O administrador restaura os registros elegíveis pela lixeira da conta. Mesmo acima de 1.000 alvos, somente o administrador escolhe e confirma a seleção e os dependentes. Cada item precisa de reserva válida antes do vencimento. O suporte não acessa a lixeira e o chamado não reserva itens nem estende o prazo. |
| Mais de 1.000 registros | O usuário solicita atendimento. O suporte confere a conta, a autorização, o volume e o impacto. Após confirmar o escopo com o responsável, a equipe interna executa via banco com o mesmo contrato de cancelamento e gravação final única. Se a execução for insegura, recusar antes de escrever. |
| Ação equivocada | Orientar o cancelamento se o lote ainda estiver em preparo. Após a gravação, avaliar uma nova correção pontual com o responsável. Preservar edições posteriores e separar conflitos. Não substituir a conta inteira por uma cópia anterior. |
| Desastre | O suporte coordena a resposta com Operações. Delimitar o incidente, recuperar em ambiente isolado, verificar integridade e comunicar o resultado e as perdas identificadas. |

A análise é individual e a recuperação pode ser parcial ou inviável. Registrar o resultado e as limitações no chamado. Manter a mesclagem definitiva, o vencimento da lixeira e os períodos fechados. Correções financeiras entram como ajustes separados.

## O que aparece no histórico, no chat e nas integrações

| Fato | Histórico e auditoria | Chat privado | Integrações |
| --- | --- | --- | --- |
| Responsável ou setor do chat mudou | Quem alterou, de onde e para onde | Uma linha para a equipe autorizada | Somente assinatura e canal permitidos |
| Negócio mudou de origem, etapa ou status | Antes e depois, autor, negócio, horário e motivo aplicável | Somente no chat explicitamente vinculado ao negócio e autorizado. Agrupar etapa e status da mesma ação. Sem vínculo, manter apenas no histórico do negócio. | Evento de domínio com ID estável. Em lote, manter o resumo contratado por destinatário |
| Aplicar ou retirar tag, vincular modelo, alterar resposta | Registrar mudança real e versão. Para dados pessoais, guardar apenas autor, hora e campo alterado no histórico | Sem mensagem automática | Somente tipos e campos contratados |
| Editar catálogo, executar lote, excluir ou restaurar | Auditoria da operação e fatos individuais quando o registro muda | Evitar avisos técnicos e alterações globais em cada conversa | Não simular novas mensagens ou repetir fatos históricos |
| Tentar entregar, falhar ou reenviar | Registro operacional ligado ao fato original | Nenhuma linha | Mesmo evento lógico em novo ciclo autorizado |

Uma linha privada jamais chega ao cliente, altera não lidos, muda a última mensagem comercial, altera a flag de atendimento ou gera outra mensagem. Sem permissão de CRM, a pessoa não vê eventos de negócio no chat. O histórico preserva os nomes do momento quando disponíveis. Se o passado não tiver sido registrado, indicar que o valor é atual ou desconhecido.

Post-its e alterações da flag aparecem apenas para a equipe autorizada. Após a gravação, projetar o histórico em fila e entregar um resumo por integração elegível para cada lote, inclusive importações. A consulta de detalhes dura 15 dias. Uma falha de entrega não repete a alteração comercial.

## Indicadores e espera

O funil acompanha a situação atual. Preservar fechamentos mensais e registrar correções em separado no período aberto. Uma venda de R$ 10 mil em março corrigida em abril para R$ 12 mil mantém o fechamento de março e produz +R$ 2 mil de ajuste em abril, sem outra venda. Excluir ou restaurar uma ficha não anula nem recria uma venda. Depois do expurgo, conservar apenas agregados sem identificação.

Mostrar protocolo e progresso. Após 30 segundos de espera, informar o motivo no lote. Após 5 minutos sem avanço efetivo, avisar o autor uma vez por interrupção e acionar a equipe técnica se o lote estiver apto. Medir por operação e separar o aviso por usuário. A demora não cancela o lote. O [diagnóstico técnico](processamento-do-crm.md) detalha os testes de capacidade.
