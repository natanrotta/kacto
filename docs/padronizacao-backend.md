# Padronização do backend do Pingo

Trabalho iniciado em `c15ef417` e integrado à base `develop` em `99434277`. A entrega é uma PR para `develop`. O checklist mantém a liberação em ambiente real separada da revisão do código. Esta lista acompanha entregas verificadas e pendências. As suítes locais usam PostgreSQL 15 com pgvector e Redis descartáveis. A restauração de produção foi ensaiada separadamente. As rodadas focadas se sobrepõem e seus totais não devem ser somados.

**Progresso por item** · 55 de 56 concluídos, ou 98,2% após arredondamento. Os itens têm pesos diferentes. O total não mede cobertura de rotas, esforço restante ou prontidão para produção. Para reproduzir a contagem, execute `grep -c '^- \[x\]' docs/padronizacao-backend.md` e `grep -c '^- \[ \]' docs/padronizacao-backend.md` na raiz.

## 0 · Segurança e isolamento

- [x] Restringir metadados HTTP e de aplicação, remover dados de requisição do Bugsnag e proteger Prisma, conector e e-mail de desenvolvimento. Testar marcadores sintéticos.
- [x] Retirar os hashes de autenticação do cache e revalidar sessão e token com estado atual, inclusive após falha de invalidação do Redis.
- [x] Validar o UUID de consulta da operação em massa. Primeira rodada com 204 testes em 29 arquivos.
- [x] Ler sessão, conta ativa e permissões em uma consulta. Restringir a relação completa de contas a perfil e identificação. Cobrir perda de vínculo e revogação.
- [x] Cobrir com 34 testes a conta da sessão, o cabeçalho de conta, as permissões por funcionalidade e papel e a leitura de campos relacionados.
- [x] Conferir o registro dos controles de conta ativa e limite de usuário em 238 operações do painel. Manter as 69 [exceções](../scripts/account-access.json) separadas por mecanismo de acesso, inclusive sessão, saúde, protocolo, convites e webhooks. Verificar a presença desses controles na pilha de rotas não demonstra a autorização de negócio.
- [x] Revalidar conta ativa e acesso a EMAIL_MARKETING na transação de admissão de cada destinatário. Testar a revogação entre dois destinatários já selecionados, mantendo o segundo na fila sem tentativa de envio.
- [x] Verificar a [matriz dos controles de rota](../scripts/dashboard-access.json) com `node scripts/operation-inventory.mjs --access-matrix`. A CI executa nove cenários em cada uma das 238 operações do painel (2.142 verificações). Os casos cobrem ausência de credencial, sessão antiga, acesso removido, troca de conta por cabeçalho, limite excedido, administrador, membro, ausência de funcionalidades e canais desligados. A gestão da equipe exige administrador também na rota. Entre as 69 exceções, 38 rejeitam a falta de credenciais e 31 ficam classificadas por protocolo ou finalidade. O ensaio usa o roteador Express e os controles de acesso com sessão simulada. Interrompe a chamada antes do controller. O isolamento dos dados de cada operação exige testes de repositório e de integração. As 31 exceções classificadas não passaram pelos nove cenários do painel.

## 1 · Contrato e referência

- [x] Registrar as regras em [padrões](../.claude/patterns/backend.md), atualizar a [política de operação](operating-policy.md) e trazer a visibilidade de dispositivos para a consulta.
- [x] Conferir [inventário](../scripts/operation-inventory.json) de 307 operações HTTP (305 dos módulos e duas de saúde), 124 ferramentas MCP e 7 prompts. Executar `node scripts/operation-inventory.mjs --check` na raiz. A CI recusa divergências e rotas duplicadas. Depois da revisão do contrato, atualizar com `--update`. Sem parâmetro, o script mostra as origens de rotas e os schemas identificados. Com `--mcp`, mostra as entradas de ferramentas e prompts.
- [x] Especificar em devices o contrato de atualização do perfil, a validação de replaceAvatar e a identificação de cada pedido manual. Usar o relógio da ação para decidir se uma foto enviada posteriormente tem prioridade. Tratar a revisão persistida como condição para gravar o resultado. O trabalho manual tem até três tentativas.
- [x] Gravar o pedido manual de atualização e o trabalho pg-boss na mesma transação PostgreSQL. Simular falha depois da inclusão na fila, verificar rollback das duas escritas e conferir que uma fila desligada preserva o pedido anterior.
O comando `node scripts/operation-inventory.mjs --contracts` reúne os pontos de entrada de todas as 307 operações HTTP. Há referências diretas a casos de uso em 280 e possíveis consumidores do painel em 214. O script lê os tipos declarados pelo cliente, localiza testes adjacentes, referências diretas a erros e chamadas relacionadas a efeitos. Para o MCP, lê os contratos de entrada e saída das 124 ferramentas e os sete prompts. A CI verifica os vínculos das rotas registradas, incluindo fábricas e laços, e os schemas das ferramentas de dispositivos e campos.

O relatório é estático. Um campo vazio significa que o script não identificou a informação. Chamadas indiretas, políticas condicionais, erros de domínio, uso real do cache e consumidores externos exigem verificação independente. Os tipos declarados pelo painel não demonstram quais campos ele exibe. O teste adjacente pode cobrir outras operações da classe.

- [x] Associar a cada operação as projeções e consumidores, política de acesso, erros, limites, métricas, efeitos, cache e testes.

A opção `--contracts` agora inclui um índice de chamadas do compilador TypeScript. Para HTTP, começar em `entry`, seguir `graph[chave].calls` com um conjunto de visitados e consultar tipos de saída, erros, efeitos, cache, pontos de leitura e limites. As chaves de `metrics` ligam as operações aos agregados do relatório de custo. Ferramentas e prompts usam `entries`. Nomes construídos em tempo de execução têm testes de resolução. As métricas de MCP são agregadas por transporte. Referências de testes incluem a verificação geral de contratos e correspondências por símbolos. A existência de um vínculo não garante cobertura funcional. Implementações possíveis de interfaces não indicam qual implementação foi executada. Passaram os dois testes em `node --test scripts/operation-{contracts,cost}.test.mjs`.

## 2 · Módulos e responsabilidades

- [x] Organizar rotas em infrastructure/route. Separar operações de bulk, team, platform e auth. Proibir dependências invertidas, novas consultas raw inseguras e novas resoluções diretas na aplicação.
- [x] Usar o mesmo caso de uso de operações de IA no painel e no MCP. Preservar validação única do corpo, autorização transacional e versões. Separar a visibilidade de contatos e etiquetas, com seleção sem contagens para o editor restrito.
- [x] Extrair a política de equipe para o domínio e repetir a verificação sob bloqueio na alteração. Separar os três repositórios de maior porte por leitura, escrita, atribuição, relatórios e posição.
- [x] Injetar ferramentas, ações e leitores de contexto do MCP na composição. Eliminar as 165 resoluções diretas na aplicação de public-api e os 11 usos de Prisma.raw nos módulos. O teste de arquitetura recusa novas ocorrências.
- [x] Conferir os consumidores diretos em core/database. Mover a entrega de agentes para ai-actions e a abertura de conversas para messaging. Unificar as regras de identificação de grupos e pessoas no domínio de messaging.
- [x] Definir o dono das regras compartilhadas de atribuição, eventos e vínculos de contatos e revisar as fronteiras entre módulos. O [teste de arquitetura](../apps/api/src/test/architecture/module-boundaries.spec.ts) limita escritores transacionais e verifica dependências e ciclos estáticos.

| Responsabilidade | Dono da regra | Contrato para os adaptadores |
| --- | --- | --- |
| Atribuição | `activity/domain/value-object/assignment` define destino, cópia do ator e autoatribuição. A equipe controla a vigência do membro e `ai-actions` controla o agente. | `active-member` bloqueia a linha até o commit. `release-work` libera em lotes e grava o evento na mesma transação. |
| Eventos | `activity/domain/value-object/event-contract` valida o evento da conta. `events` possui o contrato do dispositivo. `conversations` controla os agendamentos. | `append-account-event`, `append-device-event` e `scheduled-message-events` compartilham a transação da escrita. O relay lê somente depois do commit. |
| Contatos e conversas | `contacts` mantém o vínculo e a fusão. `messaging/domain/value-object/chat-identity` seleciona o canal e o identificador dentro do dispositivo ou da conta oficial. | `chat-contact` chama as rotinas SQL compartilhadas com o conector. `chat-person` projeta o resultado e mantém dados de grupos separados dos dados de pessoas. |
| Decisões de IA | `ai-actions` controla validade, revisão e autorização. | Só os cinco adaptadores enumerados em `operationReaders` podem importar as verificações de operação da infraestrutura de IA. Os demais usam contratos de aplicação e domínio. |

A regra de capacidade de agentes pertence ao domínio de `ai-actions`. A criação na API, no MCP e no Marketplace bloqueia a conta antes da contagem e da inserção. Duas tentativas com 49 vagas ocupadas produziram uma criação e um conflito. A cota protege novas escritas. A listagem continua além da cota histórica por criação e ID. O teste em PostgreSQL cobre 51 registros com a mesma data e a exclusão da âncora. O Marketplace e OAuth recebem apenas as colunas de escolha. A distribuição percorre lotes e reúne os IDs antes de decidir o destino. A [verificação prévia](../scripts/backend-preflight.sql) mostra os totais de agentes, modelos ativos e negócios com excesso de etiquetas de uma conta. A validação com tabelas temporárias distinguiu 50 de 51 vínculos, descartou modelos arquivados ou excluídos e isolou os dados de outra conta.

## 3 · Paginação

- [x] Compartilhar `items` e `meta` com o painel por negociação de conteúdo. Adaptar etiquetas, motivos de perda, contatos, colunas do funil, caixa de entrada, conhecimento e destinatários de e-mail. Preservar contratos de clientes anteriores.
- [x] Validar tamanho, empates, remoção da âncora e escopo dos cursores. Tratar lotes ao vivo separadamente. Ajustar seleção de conversas no Sandbox e testar compatibilidade de ferramentas MCP.
- [x] Respeitar a direção e a ordem no histórico de mensagens, inclusive em torno da âncora. Manter o limite antigo no cliente anterior. Os 13 testes do repositório HTTP do painel passaram.
**Últimas migrações de listagens**

- Administração usa cursor por criação e ID para tokens e autorizações OAuth. A revogação da âncora preserva a continuação. Clientes que pedem `Accept: application/vnd.pingo.page+json` recebem `items` e `meta`. A resposta HTTP anterior de tokens, autorizações, etiquetas e agendamentos é transmitida em lotes com controle de fluxo. Em caso de falha após o início do envio, o cliente precisa repetir a leitura.
- O Instagram carrega até 20 respostas por interação. Para obter todas, os clientes do painel e da API pública seguem `repliesNextCursor` pela rota de respostas. No MCP, passar esse cursor para `instagram_replies` e continuar por `meta.nextCursor`. O painel revalida as páginas abertas ao gravar ou receber uma resposta. A existência de uma resposta privada fora da página continua bloqueando outra resposta privada. A migração `20270215000026_instagram_reply_page` foi aplicada no PostgreSQL descartável.
- O MCP mantém o array em `tags_list` e informa `meta.nextCursor`. O resumo limita as etiquetas exibidas e calcula o total separadamente quando há outra página. A confirmação de exclusão lê somente a etiqueta escolhida. A audiência consulta os nomes dos IDs selecionados.
- Agendamentos incluem falhas antigas, mesmo depois das 20 primeiras. Quando a lista continua, a primeira página inclui totais por estado e o primeiro horário de envio. `scheduled_messages_list` aceita cursor por conversa. A linha do tempo das ações usa `eventsNextCursor` no painel e em `actions_get`. A rota de continuação lê apenas os eventos e os autores da página.

- Os seletores do editor de operações consultam um tipo por vez, em páginas de 20. A leitura da configuração hidrata os IDs usados nas regras. O MCP `operation_get` recebe `choices` com o tipo e o cursor da opção. A simulação considera os agentes das regras e os destinatários anteriores. O editor novo negocia a projeção pelo cabeçalho Accept. Implantar a API primeiro. Durante a transição, a API devolve aos editores anteriores o catálogo em fluxo, com lotes de 100 por campo.
- Os filtros do atendimento conservam o responsável selecionado por ID e restringem a página aos dispositivos visíveis. A escolha de responsável do webhook do funil parte dos agentes e continua pelos membros. Empates usam ID. O ensaio PostgreSQL remove a âncora entre dois membros de mesmo nome.
- Os modelos de WhatsApp de um dispositivo aceitam cursor, busca por nome, cabeçalho ou corpo e leitura por ID. A API pública oferece a resposta paginada pelo mesmo cabeçalho de negociação. As contas oficiais são lidas em lotes de 100 e a contagem de envios usa os IDs dos modelos exibidos. O painel agregado usa páginas de 20 e busca no servidor antes do limite. As contagens de categoria e opções de idioma abrangem o conjunto e a URL do gerenciador considera todas as contas oficiais visíveis. Na negociação anterior permanece o limite de 2.000 com indicação de truncamento. A descrição de uma mensagem resolve só o ID do modelo da conta oficial. O MCP usa `whatsappTemplates.nextCursor` do resumo em `templates_list`.
- Modelos de e-mail usam data de edição e ID em ordem decrescente. O painel busca por nome e assunto em páginas de 20 e lê o conteúdo por ID no editor e na campanha. O filtro usa os modelos das campanhas já carregadas. O MCP `email_templates_list` devolve o resumo e `meta.nextCursor`. Alterações invalidam a lista e as consultas por modelo.
- A configuração de campos personalizados busca ativos e arquivados em páginas independentes. A busca inclui nome, descrição e rótulos dos campos ativos. Os seletores recebem o catálogo ativo limitado pela cota da conta. A edição de um webhook também mantém os IDs arquivados já mapeados. O MCP `custom_field_templates_list` pagina apenas os ativos.
- A listagem HTTP de agentes aceita páginas de 20 no painel e na API pública. No MCP, continuar em `agents_list` com `meta.nextCursor` ou o `agentsNextCursor` do resumo. A rodada de agentes, OAuth, Marketplace e arquitetura passou em 502 testes.
- A listagem HTTP de dispositivos do painel e da API pública aceita o contrato paginado. O cliente anterior recebe a resposta por fluxo. Conta, IDs permitidos e canais são aplicados antes do corte, em ordem de criação e ID. Uma mudança de visibilidade invalida o cursor. O MCP aceita cursor em `devices_list` e `devices_capabilities`. O campo `devicesNextCursor` do resumo permite continuar em `devices_list`. Os relatórios `reports_response_time` e `devices_stats` aceitam `cursor` e retornam `nextCursor` quando há mais dispositivos. O total do período inclui toda a conta autorizada. As interações do Instagram são filtradas no banco. Na repetição passaram 1.000 testes em 96 arquivos, após adaptar duas simulações antigas.

- [x] Migrar as listagens do painel, isolar os consumidores de catálogos que ainda percorrem páginas sucessivas e definir o reinício na reordenação concorrente. Conservar os formatos antigos até validar a migração dos clientes externos.

Na navegação por funis, a revisão vincula o cursor à ordenação. Se a revisão mudar entre páginas, a API responde com 409 e o painel reinicia a consulta. A equipe compartilha o limite de 20 entre membros e convites quando o painel informa o limite. Se os membros ocupam toda a página, a próxima começa no primeiro convite ainda não exibido. A retenção de 50 conversas na reconciliação local independe da página de 20 solicitada ao servidor.

O quadro e a gestão de dispositivos solicitam a próxima página sob demanda. O quadro preserva a seleção com consulta por ID. O seletor de funis busca por grupo ou nome no banco. A leitura de uma coluna é revalidada a partir do início ao receber movimentos. Os consumidores que precisam conciliar o conjunto de opções continuam usando páginas sucessivas, incluindo os editores e a lista de agentes limitada a 50 por conta. O catálogo legado é necessário enquanto existirem consumidores do formato anterior.

## 4 · Consultas e índices

- [x] Usar índice por conta, rótulo e ID na leitura por tupla. Mover os funis de um grupo removido por ordem em uma única atualização SQL. Verificar etapas do funil sem carregar todo o quadro, agrupar resumos e validar dispositivos em lote.
- [x] Buscar correspondências de e-mail e telefone uma vez por lote na importação, preservando prioridade e verificação concorrente. Rodada de 64 testes.
- [x] Reproduzir o [ensaio SQL](../scripts/benchmark-backend.sql) em banco descartável migrado. Com 40 mil etiquetas, página profunda de 21 linhas, aquecimento e mediana de cinco execuções, a consulta anterior levou 10,675 ms e acessou 494 blocos. Com a tupla e o índice levou 0,034 ms e acessou 4 blocos. O índice ocupou 3.032 kB. A medição exclui rede e contagem. Nos 80 mil negócios o índice experimental elevou blocos de 13 para 22 e não foi adotado.
- [x] Classificar as leituras Prisma de infraestrutura dos módulos sem limite ou seleção direta de IDs. A CI executa `node scripts/read-inventory.mjs --check` e exige que o [registro de leituras](../scripts/read-inventory.json) acompanhe o código. Cada item identifica arquivo, função e modelo. O teste não cobre SQL manual, relações aninhadas nem o tamanho do conjunto passado pelo chamador.
- [x] Verificar os oito limites por conjunto. Cinco consultas de rótulos e uma de tentativas usam até 100 trabalhos. O Instagram recebe até 100 IDs por dispositivo. A supressão de e-mails consulta até 1.000 endereços únicos por lote. A seleção inicial da campanha pode ler até 10.001 contatos para validar o teto de 10 mil.
- [x] Reduzir o inventário de 49 para 12 leituras. As campanhas passam a buscar as cópias do lote. Status do WhatsApp e trabalhos ocupados deixam de usar consultas sem limite. O teste do agente verifica 101 assuntos ocupados e o próximo disponível.
A comparação adicional do custo de escrita alternou a ordem de dois lotes idênticos de 200 etiquetas, após aquecimento. Em 40 medições por configuração, a mediana foi 1,741 ms sem o índice e 2,107 ms com o índice. Os respectivos p95 foram 2,007 ms e 2,400 ms. Na mesma execução, a página profunda passou de 5,686 ms e 494 blocos para 0,016 ms e 4 blocos. As tabelas temporárias excluem WAL, rede e tempo de confirmação. As medidas não representam o custo em produção.

O relatório de funis lê nome e ID dos 30 exibidos e o total do conjunto. O SQL agrega funis omitidos e limita os motivos de perda aos 20 mais frequentes por funil. O excedente entra nos totais, separado das perdas sem motivo. A validação de webhooks conta apenas os IDs novos na conta.

- [x] Migrar agentes, dispositivos, grupos e resumos de funis com seus consumidores. Das 12 leituras classificadas, oito têm limites definidos pelo conjunto de entrada e quatro pertencem ao catálogo finito de funcionalidades.
O relatório `node scripts/operation-cost.mjs` agrega p95, consultas Prisma e bytes declarados por operação. A cobertura dos dois últimos é explícita. Os 33 testes de PostgreSQL e log passaram após excluir comandos de controle de transação. O teste com requisições concorrentes confirmou contagens independentes. O teste de agregação em `node --test scripts/operation-cost.test.mjs` também passou.

- [x] Medir custo de escrita, pool, bytes, SQL por tela e p95 com carga local de alto volume.

`EVENTS_PG_MAJOR=15 bash scripts/test-event-load.sh --catalog` cria PostgreSQL e Redis descartáveis, 20 mil contatos, negócios e conversas e 101 funis. O cliente autenticado aquece cada rota e faz dez rajadas de quatro chamadas. A segunda execução mediu os valores abaixo.

| Operação | p95 em ms | SQL máximo | Bytes máximos |
| --- | ---: | ---: | ---: |
| Coluna do funil | 20 | 13 | 9.503 |
| Atendimento | 40 | 10 | 9.813 |
| Navegação | 13 | 4 | 3.524 |
| Atualização de perfil | 5 | 3 | 1.125 |

Um lote de mil contatos, conversas e negócios teve p95 de 79 ms em 20 inserções. O PostgreSQL chegou a oito sessões para oito conexões configuradas, com uma ativa nas amostras, incluindo a sonda. O teste não mede tempo em fila do pool. RSS observado de 455 a 464 MiB inclui cliente e servidor. Os limites de regressão locais são 15, 12, 6 e 5 chamadas SQL respectivamente e menos de 16 KiB por resposta nesta massa. Os resultados representam primeiras páginas com registros sintéticos e sem anexos.

### Validação das leituras

O [inventário de leituras](../scripts/read-inventory.json) só admite agora limites por entrada ou domínio. O teste estático cobre chamadas Prisma diretas. SQL, relações e chamadas em laço exigem revisão complementar.

A navegação lê até 20 funis ou grupos vazios por página. O SQL calcula contagens somente para os funis da janela. O painel reúne partes do mesmo grupo por ID. O cursor vincula a conta e a ordem dos grupos e funis. Mudança na ordem resulta em HTTP 409. O painel descarta o resultado parcial e recomeça uma vez. No MCP, usar `pipelinesNextCursor` de `account_overview` em `pipelines_list`, depois `meta.nextCursor`. A transmissão antiga mantém o grupo inteiro na resposta sem acumulá-lo no servidor. Os testes cobrem âncora vazia, mudança de conta, reordenação e clientes anteriores. Passaram 1.404 testes da API, 14 do fluxo HTTP e arquitetura e 607 do painel em execuções dirigidas.

## 5 · Efeitos e cache

- [x] Manter pg-boss por meio de IJobQueue. Gravar a intenção de e-mail criptografada na mesma transação de convite, login, verificação ou recuperação. Enfileirar só o identificador, com chave idempotente, reserva temporária e recuperação periódica.
- [x] Separar falha definitiva de entrega incerta, preservar a incerteza após perda da reserva e invalidar o recurso na transação de falha definitiva. Testar reenvio concorrente, expiração, perda de confirmação e repetição de trabalho. Mover a importação de modelos para fila.
- [x] Descrever escopo e invalidação dos caches de módulo abaixo. Revalidar a autorização antes de usar dados armazenados.
- [x] Atualizar o status dos números do WhatsApp oficial em páginas de 100. Fixar o ID da conta oficial para todas as páginas, emitir um evento por mudança efetiva e manter a sequência por dispositivo na mesma transação. Testar concorrência, 102 números após exclusão da origem e contas distintas.
- A sincronização manual de modelos oficiais e o webhook usam a fila `meta-template-import` por conta oficial. O POST retorna 202. `templates_sync` confirma a aceitação e `templates_list` informa o estado. O painel consulta a cada três segundos enquanto o estado for PENDING. Cada tentativa revalida os módulos da conta antes de abrir o token. Os erros técnicos registram FAILED antes da nova tentativa. Se a escrita da própria falha também falhar, conferir o job e o registro anterior antes de reprocessar.
- [x] Completar o [inventário de filas](../scripts/job-inventory.json), validar a conciliação local e o reprocessamento auditado de webhooks. Executar `node scripts/job-inventory.mjs --check`. A CI compara 33 filas com seus produtores, consumidores, concorrência e dez agendas. O teste estrutural detecta origem ausente, consumidor ausente ou duplicado e mudança dos registros estáticos. A execução do processo em cada ambiente ainda depende dos papéis implantados.
- O reenvio manual de webhook de conta ou dispositivo usa o usuário da sessão. A transição de DEAD para PENDING e o registro do ciclo formam uma única instrução PostgreSQL. A chave da entrega e do ciclo impede dois registros. A retenção acompanha a entrega, inclusive quando ela é excluída. A [consulta de conciliação](../scripts/reconcile-webhook.sql) não lê a carga útil. Na simulação com tabelas temporárias, a conta proprietária recuperou uma reserva incerta e uma conta diferente recebeu zero linhas. Dois reenvios simultâneos da mesma entrega geraram uma única transição. Ver [procedimento de reenvio](../infra/RUNBOOK.md#manual-webhook-reconciliation).

| Efeito | Onde a decisão é persistida | Como verificar e recuperar |
| --- | --- | --- |
| E-mail transacional | Intenção cifrada na transação original com identidade do recurso | Verificar recibo e estado da intenção. O worker recupera pendentes e trata reservas vencidas. Não repetir um resultado incerto automaticamente. |
| Campanha, envio agendado e reação | Cópia da campanha, registro do destinatário, agendamento ou chave de envio | Revalidar conta e permissão no envio. Conferir o recibo antes de repetir a mesma ação. |
| Evento, auditoria e notificação | Evento de conta ou dispositivo confirmado com a alteração. A tentativa carrega o ciclo de entrega. | Conferir sequência, reserva e recibo. A varredura recupera eventos elegíveis. Eventos inválidos ficam em quarentena. |
| Webhook | Entrega por destino e evento. Reenvio de trabalho de agente registra usuário e trabalho no log. | Conciliar com o receptor antes de solicitar reenvio. Manter a identidade do evento. Os fluxos de conta e dispositivo registram o usuário em banco desde a migração 27. |
| Perfil, mídia, conhecimento e modelos | Revisão do perfil, chave de arquivo ou conta oficial | Conferir a revisão antes de publicar o resultado. O worker reavalia as credenciais da importação. |
| Lote, importação e mudanças de campos | Operação, posição, itens processados e revisão | Reiniciar pelo ponto confirmado e conferir os totais antes de concluir. |
| Cache | Identificador da conta, recurso ou revisão conforme o quadro de cache | Revalidar permissão. Invalidar nas escritas descritas abaixo e respeitar a expiração. |


## 6 · Volume e integrações

- [x] Indexar CSV por intervalos de 100 registros, preservar multilinha e codificação, limitar a 200 colunas e retomar o lote pelo mapa. Upload limitado a 5 MiB e 10 mil registros. Arquivos antigos mantêm o leitor compatível até a conclusão.
- [x] Paginar varredura de contas e descarte de trabalhos. Extrair clientes de Google, Meta, MillionSend, conector e entrega HTTP. Unificar inOrderOf e bounded.
- [x] Dividir a retomada de importações, exclusões e atualizações de campos, notificadores e campanhas em páginas de 100 por identificador. Agrupar contas com envios ativos no PostgreSQL e limitar a quatro enfileiramentos simultâneos por varredura.
- [x] Transferir os negócios de etapas removidas em lotes de 500. Verificar 502 transferências e o mesmo lote de auditoria no PostgreSQL.
- [x] Reordenar uma coluna do funil em lotes de 500 sob transação. Exercitar 503 itens e a sequência de 400 movimentos.
- [x] Conferir as variáveis de campanhas em lotes de 250, sem carregar toda a audiência. Acompanhar conversas em espera em lotes de 100 dispositivos e buscar agentes uma vez por lote.
- [x] Carregar conteúdo apenas para as campanhas presentes no lote de até 50 destinatários, uma vez por campanha. Não buscar corpos de mensagem quando o lote está vazio.
- [x] Filtrar os assuntos ocupados antes de limitar os trabalhos disponíveis e contar as vagas ocupadas sem listar todos os trabalhos. Aplicar adiamentos numa única atualização por página, respeitando mudanças concorrentes e conta.
**Outras rotinas já verificadas**

- O encerramento da conta trata vínculos em grupos de 100 e libera negócios, conversas e agendamentos em lotes de 500. Os testes incluem 101 vínculos, verificação de propriedade e preservação de outras contas. Os avisos de espera leem 100 agentes por página e evitam avisos repetidos.
- A substituição de etiquetas de um negócio verifica até 51 vínculos sob bloqueio. Se já houver mais de 50, recusa a substituição com HTTP 409 e preserva todos os vínculos. Antes da liberação, identificar os registros antigos nessa condição e definir com o responsável quais vínculos manter.
- Uma transferência aberta é buscada pelo agente e pelo alvo. O encerramento trata 100 IDs por lote e registra a transição e a auditoria na mesma transação. Os testes cobrem 101 transferências e duas tentativas concorrentes de encerrar a mesma transferência.

- A instalação de modelos lê páginas internas de 100 nomes para funis, campos e e-mails. Mantém os IDs de instalações anteriores e uma correspondência por nome normalizado. Acumula as vagas de campos ativos sem reter os arquivados. O teste encontra uma instalação renomeada na terceira página de 201 registros.
- [x] Conferir limites das leituras externas e das filas e medir a memória dos processos locais. O inventário não identificou uma exportação geral em CSV.

O leitor compartilhado interrompe a resposta ao ultrapassar o limite de bytes descomprimidos, inclusive sem tamanho declarado. O limite padrão para JSON é 4 MiB. No conector, mídia e avatar usam 64 MiB e 5 MiB. A CI confere um trabalho por lote e concorrência configurada entre 1 e 32 nas 33 filas. Os registros dos trabalhos incluem a memória residente do processo no início e no fim. Na amostra local com `--logHeapUsage`, passaram 435 testes em 49 arquivos. O maior heap registrado após um arquivo foi 123 MB. Essa medição não identifica o pico durante cada tarefa nem o custo isolado de um trabalho concorrente.

## 7 · Testes, carga e liberação

- [x] Verificar tipos e executar os 2.415 testes do painel em 283 arquivos, com avisos de CSS do jsdom. Executar nove pacotes Go com detecção de corridas.
- [x] Compilar API e painel depois da revisão de sessão e histórico.
- [x] Executar a suíte da API em cinco partes sequenciais após o processo único atingir o limite de memória. Os 816 arquivos foram executados uma vez cada. Nessa rodada, 7.817 testes passaram e 32 falharam em sete arquivos. Repetições por arquivo e testes adicionados depois da divisão são relatados separadamente.
- [x] Repetir todos os sete arquivos com falha. Após as correções e a inclusão de novos testes, a consolidação por arquivo dessa rodada chegou a 7.878 testes aprovados em 816 arquivos.
- [x] Reexecutar os 816 arquivos em cinco partes, sem editar as fontes durante a execução. Passaram 7.833 de 7.878 testes. Ocorreram 42 estouros de tempo, um impasse no banco, uma transação expirada e uma indisponibilidade de banco. A repetição dos 13 arquivos afetados passou nos 208 testes em 51,6 s com os mesmos limites.
- [x] Validar o lote seguinte com 203 testes de módulos e arquitetura e 101 de campanhas e canais após revisão. Nos agentes, ajustar a preparação do teste de escrita concorrente para conferir também a exclusão do assunto ocupado da leitura. Passaram os 42 testes da repetição desse grupo. Na regressão seguinte, a API passou nos **7.885 testes dos 816 arquivos**, sem falha, repetição ou teste ignorado. As cinco partes sequenciais usaram os mesmos limites de tempo e a mesma versão das fontes. O build e a verificação de tipos da API passaram novamente.
- [x] Conferir tipos e build da API após as mudanças de perfil e funil. Rodadas focadas de 268 testes de acesso e regressão, 106 de repositórios e catálogo, 193 de perfis e grupos e 46 de etapas e negócios. Lint dos arquivos alterados e verificação de espaços passaram. O ESLint alerta sobre o formato antigo de configuração.
- [x] Verificar a sequência de 400 movimentações em 18,1 s no ambiente local e manter o teto de seis consultas com uma ou 20 origens. Ao remover grupos, validar ordenação estável de 501 funis e recusa de grupo de destino externo à conta.
- [x] Exercitar filtros, atualização de duas colunas e sincronização de dois operadores em Chromium. No atendimento, abrir o fim de um histórico com mil mensagens e paginar 20 por vez. A primeira execução falhou ao posicionar a última linha. A repetição passou com medição real da linha pelo virtualizador.
- [x] Validar localmente leitura e escrita HTTP durante o processamento de 2.400 eventos com erro transitório e contagem dos efeitos. Ver resultados abaixo.
- [ ] Comparar metas em ambiente representativo, liberar gradualmente e verificar a reversão. A implantação está fora do escopo desta PR para `develop`.

### Atualização desde v1.12

A atualização requer a extensão `vector`. No ensaio isolado, os 63 scripts adicionais foram aplicados a uma cópia restaurada com PostgreSQL 15 e pgvector. As contagens das seis tabelas conferidas foram preservadas e a validação encontrou zero índices inválidos. Antes de qualquer implantação, conferir e preservar os dados da coluna `deal.description`, removida no salto e necessária para a versão anterior. A ordem de troca e os limites da reversão estão no [runbook](../infra/RUNBOOK.md).

### Ensaio local de reversão

`EVENTS_PG_MAJOR=15 bash scripts/test-event-load.sh --rollout` monta o HTTP de `c15ef417` com seu próprio Prisma e a versão de trabalho no mesmo banco descartável migrado. Distribuição de leituras do atendimento e do quadro em 0%, 10%, 50%, 100% e volta a 0% na versão nova. Em duas execuções houve 200 leituras por rodada, com mesmos IDs e ordem. Na segunda, p95 em ms de 32, 34, 28, 25 e 28. Cada fase troca uma escrita de perfil entre versões. O catálogo de 101 funis foi igual nas duas APIs e nas seis páginas negociadas. O limite local de regressão usa o maior entre 100 ms e o dobro do primeiro p95. O ensaio cobre troca do processo HTTP mantendo as migrações. Filas em produção, clientes externos e restauração de dados ficam fora do ensaio.

### Integração com develop

A primeira revisão da PR passou nas verificações de tipos, arquitetura e lint. A CI executou 6.957 testes da API sem serviços, 1.004 com PostgreSQL e três de carga com Redis, além de 2.460 do painel. O teste de contadores entre réplicas exigia Redis e ficava fora dessa rodada. Agora a CI o inclui com os outros três. Os quatro passaram juntos em uma instância local isolada.

A revisão seguinte alinhou a busca de opções ao limite compartilhado de 200 caracteres e preservou os filtros após falha. A lista paginada oculta exclusões em andamento, remove somente as confirmadas e reflete alterações de perfil. Os testes cobrem duas exclusões simultâneas com uma falha. As rodadas locais focadas tiveram 102 aprovações no painel e 136 na API.

No Chromium passaram 27 de 28 cenários locais de atendimento, dispositivos e modelos antes do ajuste de rolagem. A altura do separador de data afetava a posição ao inserir mensagens anteriores. Após a correção, três repetições seguidas preservaram a mensagem visível nas transições de 20 em 20, sem tentativas automáticas. O cenário com mil conversas e mensagens também passou nas duas execuções dedicadas.

### Regressão da API antes da integração com develop

| Parte na ordem de execução | Arquivos | Testes aprovados | Falhas |
| --- | ---: | ---: | ---: |
| 1/5 | 164 | 1.567 | 0 |
| 2/5 | 164 | 1.837 | 0 |
| 3/5 | 164 | 1.571 | 0 |
| 4/5 | 164 | 1.231 | 0 |
| 5/5 | 163 | 1.712 | 0 |
| **Total de arquivos distintos** | **819** | **7.918** | **0** |

As cinco partes da última regressão passaram na primeira tentativa, com todos os arquivos de teste da API. A conferência dos relatórios por caminho não encontrou repetição ou ausência. A rodada anterior tinha 7.908 testes em 818 arquivos. Naquela rodada foi preciso ajustar o teste do Marketplace para conferir 171 modelos em várias páginas.

Na última execução completa do painel passaram **2.423 testes nos 284 arquivos**, sem falhas. Nas rodadas anteriores, a abertura do modelo por link repetia a primeira consulta, dois testes de configurações ainda simulavam a consulta antiga e o teste de horário identificava o campo e a lista aberta pelo mesmo rótulo. O seletor aguarda a resolução do ID, os testes de configurações usam a resposta paginada e o teste do horário identifica o campo por função acessível. O Chromium passou em 26 cenários com repetição desativada, incluindo a preparação de sessão, dispositivos, Instagram, integrações e operações de IA.

Passaram os tipos e a compilação de API e painel. O ESLint passou nos 560 arquivos alterados em `apps/api/src`, nos dois arquivos de carga em `apps/api/e2e` e nos 86 arquivos alterados em `apps/web/src`. A CI executa os controles de inventário de rotas, leituras e filas, a matriz de acesso e os testes dos scripts de custo e contratos.

Entre as rodadas focadas, passaram 306 testes de conta e OAuth, 1.182 de contatos e API pública, 127 de agendamento e 25 da interface, 63 de IA, 97 de acesso e seletores, 90 da interface e 78 de responsáveis em PostgreSQL. Na rodada anterior da API, passaram 135 do Marketplace e catálogos, 848 de WhatsApp e API pública, 18 de leitura dos modelos e 40 do painel de modelos.

Na revisão seguinte, passaram 931 testes da fila, WhatsApp e MCP, 41 do painel de modelos, 19 do Instagram e chaves, 39 de e-mail e consultas associadas, 32 de cota e importação, 36 de credenciais e permissões, 31 de compatibilidade e 66 de arquitetura e identidade. Seis testes do painel de e-mail atingiram o tempo máximo. Os 15 testes dos dois arquivos passaram na repetição isolada, sem modificar o tempo máximo.

A rodada específica da migração 27 passou em 329 testes de webhooks. Após a alteração da seleção automática de dispositivos passaram 139 testes focados em oito arquivos, incluindo um caso adicional. As rodadas focadas se sobrepõem à regressão. A seleção do MCP filtra canais e IDs antes do limite de dois. Relatórios de um dispositivo passam o ID na leitura.

Para reproduzir com os serviços locais de teste configurados, use `API_TEST_DATABASE_URL` para apontar para um banco descartável migrado com pgvector. Em `apps/api`, execute `yarn vitest run --maxWorkers=1 --minWorkers=1 --shard=1/5`, repetindo com 2/5, 3/5, 4/5 e 5/5. Execute uma parte de cada vez. Sem o banco de teste, a suíte ignora cenários de integração.

### Ensaios de eventos

O cenário HTTP local usa provedor simulado, 60 s de controle e 120 s com 20 eventos por segundo. O limite para escoar a fila é 120 s. As latências são p95 em milissegundos para a consulta de operações e a edição do perfil.

| Rodada | Leitura sem carga | Escrita sem carga | Leitura com carga | Escrita com carga | Entregas aceitas | Pendentes ao corte |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 284 | 115 | 324 | 184 | 2.400 | 0 |
| 2 | 275 | 198 | 594 | 386 | 1.951 | 448 |
| 3 | 138 | 95 | 153 | 67 | 2.400 | 0 |

Na primeira rodada houve uma repetição após um 429 simulado, sem duplicação, e a fila escoou em 27,6 s. A segunda excedeu o tempo de escoamento durante alta concorrência no computador. Entregas e pendências são lidas em momentos diferentes. Ambas ultrapassaram a meta de leitura abaixo de 300 ms. A alteração de consulta de sessão é posterior às duas medições.

A terceira rodada usou um banco novo e a consulta atual de sessão. Sob carga, HTTP p95 ficou em 153 ms para leitura e 67 ms para escrita, dentro das metas de 300 e 500 ms. O p99 foi de 178 e 115 ms. A publicação de eventos registrou 4.587 ms no p95. Entre a disponibilidade para envio e a primeira tentativa, o p95 foi de 69 ms. Foram 2.401 pedidos ao provedor simulado, uma repetição de um 429 e 2.400 efeitos confirmados, sem falha persistente, divergência ou duplicação. A fila escoou em 2,052 s. A carga do computador variou entre as rodadas. Os resultados descrevem esse cenário local e não permitem atribuir toda a diferença à consulta.


A rodada com os novos contadores usou `EVENTS_PG_MAJOR=15 bash scripts/test-event-load.sh --http`, Redis 7 e uma amostra por segundo. Foram 60 amostras de controle e 120 durante a publicação. Outros testes de interface rodavam no computador.

| Medição p95 | Controle | 20 eventos/s |
| --- | ---: | ---: |
| Leitura da fila por HTTP | 18 ms | 19 ms |
| Atualização do perfil por HTTP | 6 ms | 9 ms |
| Chamadas Prisma na leitura e na escrita | 3 e 3 | 3 e 3 |
| Bytes de resposta na leitura | 414 | 14.660 |
| Bytes de resposta na escrita | 1.132 | 1.132 |
| Memória residente da API e workers no mesmo processo | 472 MiB | 348 MiB |
| Sessões abertas no banco do ensaio | 8 | 13 |

Houve 2.400 efeitos em 2.401 tentativas, uma repetição por 429, zero divergências e zero pendências. O escoamento após o último segundo durou 22 ms. A publicação teve p95 de 4.073 ms e p99 de 4.133 ms. A espera até a primeira tentativa após a disponibilização teve p95 de 9 ms e p99 de 2.891 ms. O número de sessões inclui as ociosas. Essas amostras não medem espera pelo pool nem demonstram redução de memória com carga.

Na validação de distribuição ampliada, `EVENTS_PG_MAJOR=15 bash scripts/test-event-load.sh --fanout` passou nos 25 testes. Duas varreduras recuperaram 10.001 filas em 5,863 s. A publicação de 3.400 eventos para três destinos levou 1,952 s, a leitura de 10.200 entregas levou 24 ms e o escoamento levou 17,398 s.

A revisão dos fluxos de histórico apontou uma divergência na negociação de paginação do painel. O cliente passou a enviar o mesmo cabeçalho na leitura em torno da âncora e no histórico. A revisão de acompanhamento não apontou outra divergência nesse fluxo.

### Regras de cache verificadas

| Recurso | Escopo e dado armazenado | Renovação e limpeza |
| --- | --- | --- |
| Sessão do painel | O banco valida sessão, usuário e vínculo atual. | A próxima leitura considera a revogação, sem depender de Redis. |
| Token da API | O cache marca a atualização de último uso. A autorização consulta o banco. | Revogação tenta excluir o marcador. Validade padrão de 60 s, máximo de 300 s. |
| Dispositivo | Apenas a referência por ID. Um acerto exige a mesma conta. O estado de conexão vem do banco. | Exclusão invalida a referência, inclusive em canais oficiais e Instagram. Validade padrão de 60 s. |
| Entrada de webhook do funil | Configuração por identificador público. | Alteração, mudança de funil, pausa, responsável e exclusão invalidam a entrada. Nova exclusão cobre preenchimento concorrente. Expira em 300 s se a limpeza falhar. |
| Contexto MCP | Escopo com revisão das dependências. A autorização é revalidada. | Uma revisão nova muda a chave. Transcrições expiram em 15 min sem uso ou em 1 h de vida. Campos expiram em 30 min ou em 2 h. A renovação depende da mesma versão. |
| Idioma da conta | Preferência em memória usada pela API pública. | Expiração em cinco minutos. |
| URL temporária de mídia ou avatar | Assinatura do objeto, após a autorização. | Expira 60 s antes do link. Links com validade de até 60 s são assinados a cada pedido. |
| Cadastro de canais | Credencial criptografada por conta, provedor e sessão de cadastro. | Remoção ao concluir a conexão e expiração em 15 min. |
| Cota de arquivo | Contador da conta no cache. | Janela diária. A expiração do contador é independente da expiração da URL. |

A revisão cobre os adaptadores de cache usados pelos módulos. Contadores HTTP e reservas de trabalho têm regras próprias. Uma nova entrada precisa de responsável, chave, isolamento de conta, prazo de validade e comportamento quando o cache falhar.
