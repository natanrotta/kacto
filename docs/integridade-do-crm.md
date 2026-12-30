# Integridade do CRM e regras de produto

**Decisões de produto.** O atendimento é uma flag informativa do chat. Toda entidade excluída fica na lixeira por 30 dias. O [diagnóstico técnico](processamento-do-crm.md) descreve a base `develop` em `7d36ad77`. “Hoje” indica o comportamento observado nessa revisão. A [política vigente](operating-policy.md) precisa incorporar a regra de exclusão antes da ativação do expurgo.

## Atendimento em aberto ou fechado

**Encerrar** marca o atendimento como **Fechado**. **Reabrir** marca **Em aberto**. Só uma alteração explícita muda a flag. O chat, seu histórico e sua posição na caixa permanecem os mesmos ao mudar a flag.

- A flag não interfere em recebimento, envio, responsável, distribuição, prioridade, prazos do canal, agendamentos ou automações. Alterá-la não gera mensagens, webhooks ou novos atendimentos.
- Arquivar, desarquivar, excluir e restaurar preservam a flag. Só excluir inicia o prazo da lixeira.

### Filtro de atendimento na lista de chats

Em **Chats → Filtros → Atendimento**, escolher uma opção por vez. Trocar o filtro só muda a lista. As opções são independentes da janela de envio do canal e de quem respondeu por último.

| Opção | Chats exibidos |
| --- | --- |
| Todos | Padrão. Inclui os dois estados. Limpar o filtro de atendimento volta a esta opção e preserva os demais filtros. |
| Em aberto | Apenas os chats com atendimento em aberto. |
| Fechado | Apenas os chats com atendimento fechado, inclusive os que receberam mensagens depois do encerramento. |

**Padrão proposto.** Chats novos e antigos sem flag começam em **Em aberto**. Preservar estados já definidos. A idade do chat, o tempo sem resposta e a janela do canal não determinam o estado.

Combinar a opção com a busca de chats, aba e demais filtros dentro das permissões atuais. Respeitar a ordenação existente. Se um chat deixar de corresponder, retirar a linha da lista e manter a conversa selecionada enquanto houver acesso. Sem resultados, permitir limpar o filtro.

**Exemplo de aceite.** Ana filtra por **Em aberto** e encerra um atendimento. A linha sai da lista e a conversa continua na tela. O cliente escreve e Ana responde no mesmo chat. O atendimento continua fechado. A conversa aparece em **Fechado** e **Todos**, com os demais filtros iguais. Só volta a **Em aberto** quando alguém a reabre.

## Decisões e consequências

Hoje uma exclusão de contato pode apagar negócios, notas e respostas, embora o contato ainda exista. O conector QR também pode reservar uma saída pendente após a exclusão do chat. Corrigir esses dois fluxos é condição para oferecer recuperação confiável.

| Decisão | Regra proposta | Custo ou consequência |
| --- | --- | --- |
| O cliente volta a escrever após o arquivamento ou a exclusão. Quem recebe? | Uma entrada válida traz o chat arquivado de volta à caixa. Após exclusão, usar o chat vigente ou criar outro pela distribuição atual, sem expor o histórico excluído. Validar a identidade na conta, canal e provedor. | Hoje há entradas descartadas após exclusão. Tratar separadamente as exclusões antigas. |
| Quem pode excluir e restaurar? | Cada usuário pode restaurar o que excluiu se mantiver acesso ao registro e dependentes. Administradores autorizados podem recuperar exclusões da equipe, da API e de automações. Reservar exclusões em massa e alterações globais destrutivas ao administrador. | Revalidar escopo da conta, módulo e canal ao consultar, confirmar e executar, inclusive por item de lote. |
| O que acontece quando um negócio muda enquanto espera no lote? | Pular o item divergente, informar o conflito e permitir nova seleção. | Evita sobrescrever uma negociação recente. A equipe pode precisar revisar parte do lote. |
| Ao mudar o endereço de um webhook, quem recebe os eventos antigos? | Pausar as entregas até o administrador confirmar que o destinatário continua o mesmo ou encerrar as pendências anteriores. | Interrompe a entrega durante a troca, mas evita transferir dados antigos silenciosamente a outro destinatário. |

## O que fica visível

- **Arquivar** retira o item da rotina e das novas seleções. Preserva os vínculos e permite consulta autorizada e desarquivamento. No chat, o retorno à caixa preserva a flag de atendimento.
- **Excluir** retira o item das listas, buscas, contagens operacionais, exportações comuns, sugestões e ações automáticas. A lixeira fica restrita à conta e à permissão de origem. Relatórios de atividade passada preservam os fatos e sinalizam registros excluídos. Previsões e totais em aberto usam apenas registros ativos.
- **Restaurar** recupera a mesma identidade e as dependências elegíveis da exclusão, preservando descadastros de marketing. Registra um novo evento, sem repetir automações, disparos, autorizações ou webhooks antigos. Uma colisão de telefone, e-mail, nome ou destino exige resolução explícita. Nunca reunir pessoas só por coincidência de nome ou telefone.
- **Eliminar definitivamente** é automático ao vencer o prazo. A política atual prevê contatos, negócios, histórico comercial e mensagens durante a vida da conta. Formalizar a exceção para exclusões explícitas e separar dados com retenção própria antes de ativar a limpeza.

### Lixeira da conta

Em **Configurações da conta → Lixeira**, separar a lista por entidade. Abrir em **Contatos** ou na primeira categoria autorizada caso o usuário não tenha acesso a contatos. Mostrar autor, data de exclusão e vencimento. Permitir restauração individual e em lote, sem suporte.

Contar 30 dias corridos por item a partir da exclusão confirmada. No vencimento, encerrar a recuperação e eliminar fisicamente o registro e seus dados exclusivos. Uma reserva de restauração confirmada antes do limite protege aquele item até a conclusão. Uma demora na limpeza não prorroga o prazo.

Antes da confirmação, mostrar o alcance por tipo de dependência, pendências de envio e o que poderá ser recuperado. Se o operador não puder conhecer parte do alcance, exigir revisão autorizada sem revelar dados restritos. Recusar a confirmação se a versão ou o impacto tiver mudado.

## Dados antigos após uma edição

| Ação | Hoje | Regra de produto proposta |
| --- | --- | --- |
| Renomear ou recolorir tag | O mesmo ID atende contatos e negócios. A apresentação atual acompanha a edição. Eventos que guardam o rótulo preservam a escrita original. | Atualizar apenas o catálogo. Filtros continuam pelo ID. Registrar uma alteração administrativa com antes e depois, sem simular remoção e reaplicação em cada ficha. |
| Excluir uma tag | A exclusão física desfaz as duas classes de vínculos em cascata. A contagem de contatos pode omitir o impacto em negócios. Um webhook de captura ignora tags ausentes. | Arquivar primeiro. Exibir contatos, negócios e regras dependentes. Exigir troca ou desligamento das dependências ativas. Manter vínculos inativos para recuperação. Filtro salvo com tag indisponível exige revisão e nunca se transforma em “todos”. Recriar o nome gera outra identidade. |
| Editar modelo ou campo | A estrutura tem versões. Por padrão, os vínculos existentes conservam a versão. Há atualização individual e em lote. | Manter esse padrão para contatos e negócios. Mostrar quantos registros estão em cada versão antes de aplicar aos existentes. Uma versão nova só para novos vínculos não pode entrar por engano na repetição de uma atualização anterior. |
| Trocar tipo, remover campo, renomear opção ou exigir resposta | Trocar tipo cria outro ID. Opções removidas são arquivadas. A versão antiga ainda pode aceitar respostas. Após atualizar, campos arquivados com resposta continuam na leitura e novos campos começam sem o valor padrão. | Conservar a resposta original identificada por versão e campo. Mostrar valores retirados em modo de leitura após a atualização. Alterar rótulo mantém o ID da opção. Impedir novas escolhas de opção retirada na versão nova. Não converter tipos automaticamente. Sinalizar pendência de campo obrigatório sem impedir alterações alheias ao formulário. |
| Ocultar, desvincular, arquivar ou excluir modelo | Ocultar e desvincular preservam respostas. Arquivar esconde o modelo e pode ser revertido. Excluir o esconde e inicia remoção física de respostas e estrutura em segundo plano. | Tornar explícitos os alcances de uma ficha e de toda a conta. Oferecer arquivamento como padrão global. Preservar respostas na exclusão lógica. Separar a eliminação irreversível, inclusive dos desvinculados. |

**Exemplo de aceite.** “VIP” passa a “Premium”. O cartão mostra Premium, o histórico diz que a equipe aplicou VIP e o filtro retorna as mesmas pessoas. Se a equipe arquivar a tag, uma campanha ainda em preparação pede revisão do filtro. Uma campanha cuja lista já foi confirmada mantém os IDs e confere a elegibilidade de cada envio.

**Outro exemplo.** “Prazo” era texto com resposta “a combinar” e passou a data. A ficha antiga permanece na versão anterior até a atualização. Depois, a data começa vazia, a resposta antiga continua consultável e o relatório não soma texto e datas na mesma coluna.

## Exclusão e retorno por recurso

| Recurso | Comportamento observado | Decisão proposta e limite da restauração |
| --- | --- | --- |
| Contato | Marca contato e chats vinculados. A exclusão comum apaga negócios e respostas. A mesclagem tem regras próprias de transferência. | Excluir logicamente os dependentes da mesma operação, interromper agendamentos e retirar o contato dos envios futuros. Restaurar apenas os registros retirados por essa exclusão. Não desfazer uma mesclagem nem vincular automaticamente a uma conversa nova. |
| Negócio | A exclusão física remove inclusive notas, tags associadas e valores próprios. O contato permanece. Há evento de remoção. | Preservar dados e o último estado fora do quadro. Restaurar na origem e etapa válidas, com responsável ainda elegível. Se faltarem, pedir destino e deixar sem responsável. Restaurar um ganho não registra nova venda. |
| Chat | Sai da caixa, as mensagens ficam. Uma mensagem mais recente que o pedido pode manter o chat ativo mesmo com retorno de sucesso. A identidade excluída pode ter novas entradas descartadas. | Informar conflito se chegou mensagem concorrente. Preservar o histórico privado e a flag de atendimento. Cancelar pendências ainda não reservadas junto com a exclusão. Para envios em curso, informar o risco de entrega e conferir o recibo. Se já houver outro chat ativo da mesma identidade no dispositivo, restaurar o antigo somente como histórico. |
| Origem do pipeline | A exclusão física elimina etapas e negócios associados, com registro das remoções. O contato fica. | Suspender captação e impedir novas entradas. Exigir transferência, arquivamento ou desativação confirmada dos negócios ativos e das integrações dependentes antes da exclusão. Preservar etapas e negócios históricos. Restaurar com captação pausada. |
| Etapa | Base e Concluído são fixas. Os cartões de uma etapa retirada vão para Base e a etapa é apagada. | Exigir destino aberto na mesma origem, sugerindo Base. Impedir novas entradas durante a transferência. Só retirar a etapa após concluir a movimentação. Restaurar a etapa não move cartões de volta. |
| Grupo de origens | O padrão é protegido. Ao apagar outro grupo, as origens passam ao padrão. | Manter essa transferência com confirmação, preservar o grupo inativo e sua ordem anterior. Restaurá-lo vazio evita desfazer reorganizações posteriores. |
| Campanha de e-mail | Tem pausa e cancelamento. Cancelar marca destinatários em fila ou em envio como ignorados. Uma aceitação externa pode chegar depois. | Pausar conserva a possibilidade de retomar. Cancelar é terminal. Exigir cancelamento ou conclusão antes de excluir logicamente. Preservar métricas, lista confirmada, recibos e supressões. Reconciliar envios em curso. Restaurar só para consulta. Reenviar exige outra campanha. |
| Agente de IA | A exclusão desativa, marca a linha e limpa instruções. Descartar trabalhos, cancelar solicitações e liberar responsáveis são passos separados. | Interromper a execução de imediato. Garantir a liberação das conversas para a fila e dos negócios para reatribuição mesmo após falha. Preservar autoria. Recuperar somente como inativo, sem credenciais, instruções apagadas, concessões ou pendências antigas. |
| Membro humano | A participação na conta é distinta do agente de IA e da identidade da pessoa. | Aplicar a [continuidade aprovada](operating-policy.md). Remover só a participação afetada, pausar agendas pessoais e preservar integrações da conta ainda autorizadas. |
| Dispositivo | A remoção física pode levar chats e mensagens por cascata. | Separar desconectar, desabilitar o canal e retirar o dispositivo. Ao excluir, encerrar a sessão e revogar as credenciais. Preservar apenas o identificador necessário aos vínculos históricos pelo prazo aplicável. Restaurar o dispositivo desconectado. |

**Exemplo de recuperação.** Um contato tem dois negócios. Um já estava na lixeira quando o contato foi excluído. Recuperar o contato traz de volta apenas o segundo. Uma mensagem agendada para ontem continua cancelada. O sistema informa os itens que não puderam voltar e o motivo.

**Transição do legado.** Não oferecer restauração completa de dados já destruídos. Manter o tratamento anterior de identidades suprimidas até revisão explícita pela conta. Não importar retroativamente mensagens descartadas. Os novos comportamentos só entram após a migração e os testes de cada domínio.

## Ações em massa

Hoje o painel aceita até 5.000 IDs por seleção de contatos ou negócios, elimina duplicatas e recebe um protocolo HTTP 202. Há progresso persistido por item. O sistema pode contar como sucesso um negócio já na etapa ou no status pedido. Uma nova submissão comum pode criar outra operação.

**Contrato recomendado para painel, API e agentes**, respeitando os limites de cada entrada.

1. Na confirmação, fixar IDs únicos, versões relevantes, destino, autor e conta. Mostrar a quantidade real e distinguir página atual de todos os resultados autorizados. Mudanças posteriores no filtro não incluem pessoas novas.
2. Repetir a mesma solicitação devolve o mesmo protocolo. Reutilizar a chave com outro conteúdo dá conflito. “Recebido” significa que o pedido foi salvo. O resultado vem depois.
3. Antes de cada escrita, revalidar acesso, versão e dependências. Uma alteração que já produziu exatamente o resultado pedido conta como **sem mudança**, sem novo evento. Em conflito, preservar o estado mais recente. Sem acesso, recusar sem revelar a existência de dados de outra conta.
4. Gravar item, histórico e progresso juntos. Cancelar impede iniciar novos itens. Os confirmados permanecem. Separar alterados, sem mudança, conflitos, recusados, falhas definitivas, cancelados e pendentes. A soma precisa fechar com o total. Mostrar a próxima tentativa quando houver.
5. Permitir nova tentativa só dos itens elegíveis, vinculada à operação original. Oferecer relatório paginado protegido com motivo e ação corretiva. O resumo de falhas atual é uma amostra de até 100 entradas.

| Comando | Resultado esperado |
| --- | --- |
| Excluir contatos | Contar os negócios e chats afetados antes de confirmar. Tratar cada contato e seus dependentes como uma unidade. Se uma dependência impedir a exclusão, conservar todo aquele contato. |
| Excluir negócios | Aplicar a mesma proteção da exclusão individual. Conservar contato, outros negócios, chats e autoria. |
| Mover etapa | Validar origem e destino. Para entrar em Concluído, exigir ganhar ou perder. Hoje sair de Concluído reabre. No lote, exigir confirmação explícita dessa reabertura. Preservar a ordem relativa dos cartões movidos. |
| Mudar status | Ganho e perdido vão para Concluído. Validar o motivo de perda quando informado e guardar seu rótulo. Reabrir volta à etapa anterior ou Base se indisponível. Status igual preserva a data. Alterar só o motivo deve ser uma ação explícita e auditada. |

**Aceite com concorrência.** De 100 cartões, 90 mudam, 5 já estavam no destino, 3 foram alterados por outra pessoa e 2 falharam após esgotar tentativas. Exibir 90 alterados, 5 sem mudança, 3 conflitos e 2 falhas. Repetir o pedido original não cria 90 novas movimentações. Retomar as duas falhas não toca nos outros 98.

## O que aparece no histórico, no chat e nas integrações

| Fato | Histórico e auditoria | Chat privado | Integrações |
| --- | --- | --- | --- |
| Responsável ou setor do chat mudou | Quem alterou, de onde e para onde | Uma linha para a equipe autorizada | Somente assinatura e canal permitidos |
| Negócio mudou de origem, etapa ou status | Antes e depois, autor, negócio, horário e motivo aplicável | Identificar o negócio. Se fechar e mudar de etapa juntos, mostrar uma transição compreensível | Evento de domínio com ID estável. Em lote, manter o resumo contratado por destinatário |
| Aplicar ou retirar tag, vincular modelo, alterar resposta | Registrar mudança real e versão. Restringir valores sensíveis ao acesso específico | Sem mensagem automática | Somente tipos e campos contratados |
| Editar catálogo, executar lote, excluir ou restaurar | Auditoria da operação e fatos individuais quando o registro muda | Evitar avisos técnicos e alterações globais em cada conversa | Não simular novas mensagens ou repetir fatos históricos |
| Tentar entregar, falhar ou reenviar | Registro operacional ligado ao fato original | Nenhuma linha | Mesmo evento lógico em novo ciclo autorizado |

Uma linha privada jamais chega ao cliente, altera não lidos, muda a última mensagem comercial, altera a flag de atendimento ou dispara uma automação de mensagem recebida. Sem permissão de CRM, a pessoa não vê eventos de negócio no chat. O histórico preserva os nomes do momento quando disponíveis. Se o passado não tiver sido registrado, indicar que o valor é atual ou desconhecido.

**Ordem sugerida de aprovação.** Primeiro, atualizar a política de retenção e verificar a recuperação por entidade. Em seguida, validar permissões e conflitos de lote. Por fim, fechar a regra de troca de destinatário e avaliar os limites com os [ensaios de processamento](processamento-do-crm.md).
