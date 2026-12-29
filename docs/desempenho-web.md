# Estado e desempenho do atendimento e do pipeline

## Onde alterar

- **Dados da API** ficam no TanStack Query. As chaves incluem os filtros. Em cada módulo, `application/queries` e `application/mutations` fazem leituras e gravações. `application/cache` e `application/realtime` concentram reconciliação e eventos. As funções puras de cache podem ser testadas sem montar a página.
- **Navegação** fica no React Router. Pesquisa em edição, rascunho e seleção ficam perto de quem os usa. A seleção do quadro pertence à combinação de filtros e ordenação.
- **Context** compartilha a assinatura de eventos na aplicação, os envios pendentes no atendimento e o arraste no quadro. Mantenha esses escopos separados. Um teste com React Profiler verifica se a lista lateral continua sem renderizar a cada tecla no compositor.
- **Memoização** vale nas linhas, nos cards e nas propriedades que atravessam esses limites. Antes de ampliar o uso de `memo` ou `useCallback`, confira as renderizações com o Profiler. Os tempos globais do Query Client permanecem em 60 segundos de frescor e 15 minutos de retenção após o último observador sair.

## Invariantes

No atendimento, a confirmação de leitura preserva o último chat da página na aba geral. A atualização da aba de não lidas remove a conversa lida. Uma nova mensagem volta a contar. Ao sair, a lista guarda até 50 conversas e o chat guarda a página mais recente. Se o corte invalidar o cursor, a lista deve reler a primeira página. Enquanto o operador lê o histórico, preserve a posição e os cursores do servidor.

No pipeline, uma movimentação local atualiza o quadro imediatamente. As leituras seguintes conciliam origem e destino, incluindo ordenações e filtros em cache. A leitura dos totais e dos detalhes é independente das listas. O navegador agrupa eventos em janelas de 300 ms e guarda atualizações que chegam durante uma gravação ou leitura. Erros, reconexão e eventos da origem aberta sem etapas identificadas acionam uma atualização ampla.

A migração `20270215000009_deal_live_stages` informa as etapas antes e depois de um UPDATE. A API e a web aceitam eventos antigos. Enquanto a migração ou a API nova estiver pendente, um evento sem etapas ainda pode provocar a leitura de todas as colunas ativas.

## Como reproduzir

Na raiz do repositório, com as dependências, Docker e Chromium do Playwright disponíveis, execute um comando por vez. O ambiente de testes usa serviços locais isolados.

```sh
yarn workspace @pingo/web test inboxCache messageCache useInbox usePipelineLive InboxPage
E2E_RETRIES=0 yarn workspace @pingo/web test:e2e --reporter=list pipeline conversations
E2E_PRODUCTION=1 E2E_RETRIES=0 yarn workspace @pingo/web test:e2e --reporter=list pipeline conversations -g 'moving one of|keeps the DOM bounded' --repeat-each=3
```

O último comando gera uma build de produção e imprime amostras JSON com os prefixos `pipeline-volume` e `inbox-volume`. Compare no mesmo dispositivo e tamanho de janela. O teste com dois operadores usa sessões independentes e eventos reais da API local. Os ensaios de volume usam respostas sintéticas para isolar o navegador.

## Medições da migração por módulo

O [roteiro de verificação](../apps/web/scripts/foundation/README.md) mede três rodadas por cenário com massa fixa. As leituras na abertura caíram de 13 para 9 em Contatos, de 14 para 10 no Atendimento e de 19 para 16 no Pipeline com 20 etapas. Abrir pela primeira vez um filtro remoto, uma ficha ou uma conversa passa a ter o custo da consulta adiada. Avalie também o percurso completo.

Os lotes infinitos têm 20 itens. A retenção de até 50 conversas para reconciliação, a consulta pontual de um registro e a busca por IDs têm outra finalidade. O quadro usa uma janela horizontal com margem, âncora de rolagem e preservação do foco, origem e destino de arraste. A coluna distante pode desmontar. O retorno monta novamente as linhas com dados em cache e exige renderizações. Em 1.280 px, o ensaio com 20 etapas terminou com 30 cards montados após ida e volta, ante 120 na referência. Em Atendimento a massa de volume manteve 17 conversas e 32 mensagens no DOM.

## Medições históricas anteriores à janela horizontal

Três execuções em Chromium com janela de 1.280 px de largura e 30 cards por etapa. As contagens anteriores vêm de uma execução por tamanho no Vite de desenvolvimento, no commit `64853e68`. Os tempos da tabela são da nova build de produção. Cada lista tinha uma página. A tabela exclui a gravação, os totais e os detalhes.

| Etapas | Cards montados na abertura, antes → depois | Listas na abertura, antes → depois | Listas após mover entre etapas, antes → depois | Intervalo entre quadros durante o arraste, mediana / p95 |
| --- | --- | --- | --- | --- |
| 3 | 90 → 18 | 3 → 3 | 3 → 2 | 8,3 / 9,3 ms |
| 10 | 300 → 30 | 10 → 5 | 10 → 2 | 8,4 / 25,1 ms |
| 20 | 600 → 30 | 20 → 5 | 20 → 2 | 8,5 / 24,5 ms |

Colunas já visitadas permanecem ativas para preservar rolagem e foco. As contagens iniciais podem crescer ao percorrer o quadro. O maior intervalo observado em 20 etapas foi de 50,9 ms. Os percentis usam as amostras agrupadas das três execuções.

- Com 1.000 conversas e 1.000 mensagens em duas respostas grandes, ficaram montadas 17 conversas e 31 a 32 mensagens. O teste levou de 131 a 194 ms para abrir o chat e confirmar o foco, com mediana de 186 ms.
- Entre o evento de digitação e o segundo `requestAnimationFrame`, a mediana foi de 12,7 ms e o p95 de 16,5 ms em 60 amostras. Essa é uma aproximação do tempo até a pintura.
- Após seis trocas de chat e seis de filtro, a memória JavaScript após coleta de lixo aumentou entre 2,3 e 5,9 MiB. A medição inclui caches ainda válidos. Para avaliar retenção, repita após o prazo de coleta das consultas inativas.
- Nos testes de cache, 1.000 atualizações individuais resultaram em 51 blocos para 1.020 mensagens. Antes eram 1.001 blocos. Ao sair da lista, ficaram 50 das 1.050 conversas.

Os testes verificam integridade, quantidade de leituras e elementos montados. Os tempos são diagnósticos locais. Para estimar capacidade em produção, ainda é necessário reproduzir concorrência, latência e tráfego de eventos representativos.
