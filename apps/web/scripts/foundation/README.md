# Verificação da fundação Web

Execute os comandos a partir da raiz com as dependências do monorepo, Chromium do Playwright e Docker disponíveis. As verificações usam a aplicação do diretório atual. A matriz usa dados sintéticos e um stream local. A suíte E2E usa sua própria API. Não aponte os testes para o ambiente de produção.

```sh
export FOUNDATION_OUT="$PWD/roadmaps/fundacao-web/execucao"
export FOUNDATION_BASE="$PWD/roadmaps/fundacao-web/etapa-00"
node apps/web/scripts/foundation/inventory.mjs
yarn workspace @pingo/web architecture
bash apps/web/scripts/foundation/verify.sh unit
bash apps/web/scripts/foundation/integration.sh
bash apps/web/scripts/foundation/indexes.sh
node apps/web/scripts/foundation/contracts.mjs
bash apps/web/scripts/foundation/verify.sh volume
bash apps/web/scripts/foundation/verify.sh full
node apps/web/scripts/foundation/browser.mjs
for lang in en es; do
  VISUAL_LANG="$lang" VISUAL_ONLY=contacts,inbox,pipeline node apps/web/scripts/foundation/browser.mjs visual
done
node apps/web/scripts/foundation/report.mjs
node apps/web/scripts/foundation/compare.mjs
```

O inventário registra os arquivos de produção e relaciona dependências, componentes, contextos, hooks, rotas e utilitários. O catálogo e os testes ficam fora da contagem de produção. O teste de cobertura do catálogo é a verificação obrigatória das exportações. A indicação de divisão acima de 300 linhas pede revisão de coesão. Os caminhos públicos são `index.ts` e `routes.tsx`.

Execute uma suíte por vez. O comando `unit` inclui o build. Para executar só a matriz, gere `yarn build:web` na raiz antes de iniciar. Mantenha o mesmo diretório dist nas três rodadas. A versão incorpora o commit base e a data da compilação. Mudanças locais ainda sem commit não têm um identificador Git próprio.

A integração cria contêineres efêmeros e portas aleatórias. Os fluxos E2E precisam das portas locais 3001, 3334, 5433 e 6380 livres. A verificação inicial evita interromper outras pilhas. `volume` mede o acompanhamento de conversas, arraste de cards e agentes sob carga em modo de produção. `full` inclui os testes visuais na suíte completa. `e2e` roda primeiro os grupos de interface e fluxos críticos em separado. `bash apps/web/scripts/foundation/verify.sh review` repete o catálogo, as referências visuais, o aviso de informação, o arraste por toque e o quadro de 600 cards sem repetição automática. `retest` repete os cenários intermitentes.

Para diagnosticar um caso, use `REPEAT=1 node apps/web/scripts/foundation/browser.mjs contacts` em uma pasta de saída separada. Para recapturar só o catálogo, use `VISUAL_ONLY=styleguide node apps/web/scripts/foundation/browser.mjs visual`. A rodada padrão utiliza pt-BR e inclui o catálogo local. As duas rodadas de idioma complementam a matriz de 40 capturas com dados e árvores de acessibilidade do Chromium. Verifique foco, nome acessível, preferência de movimento, tema e largura nas capturas. Não substitua snapshots de referência sem avaliar as diferenças.

O relatório lê três amostras de cada caso e os logs de volume e agentes. O comparativo lê os limites da pasta de referência. Use pastas distintas e preserve as medições originais. Revise os picos de requisições, bytes, nós e atualizações da raiz. Compare tempos e heap em equipamento equivalente, sem outras suítes concorrentes. Os arquivos locais de execução podem conter dados de demonstração. Revise antes de compartilhar.
