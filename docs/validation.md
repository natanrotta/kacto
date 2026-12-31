# Validação local, PR e retomada de release

Use o Node de `.nvmrc` e `yarn install --frozen-lockfile` na raiz. Para a regressão, use também Go, Docker local com Compose e Buildx, Chromium do Playwright e os pré-requisitos de [deploy](../DEPLOY.md). O repositório mantém a publicação na máquina do operador.

## Escolha do escopo

| Momento | Comando | O que verificar |
| --- | --- | --- |
| Planejar | `yarn validate:plan` | Base, arquivos, risco, motivo, consumidores, specs e jornadas. |
| Editar | `yarn validate:dev` | Tipos e lint dos workspaces afetados, specs relacionadas e integração quando aplicável. Para uma falha conhecida, comece pela própria spec. |
| Revisar | `yarn validate:plan` | Conferir os critérios de aceitação e os consumidores omitidos. Compartilhar o resultado da revisão do mesmo diff. Manter revisão independente de segurança, dados e migrations quando pertinente. |
| Fechar PR | `yarn validate:pr` | Atualiza a referência de develop, exige a base integrada, confere as specs obrigatórias e informa divergências de contratos. Executa o perfil escolhido abaixo. |
| Comparar a seleção | `yarn validate:pr --full` | Emite o plano e executa a regressão completa mesmo em alterações pequenas. Útil para auditar o seletor. |
| Antecipar | `yarn release:prepare` | Valida a candidata real de develop sobre main em worktree descartável. Nenhum push, tag ou deploy. |
| Ensaiar o HEAD local | `yarn release:check` | Valida integralmente com builds e boot em banco vazio. Não emite recibos de release. |
| Gerar e publicar | `yarn make-tag`, depois `yarn deploy` | A primeira ação pode criar a tag remota e a branch de release. A segunda altera produção. Siga [DEPLOY.md](../DEPLOY.md). |

O plano parte do ancestral comum com `origin/develop`, incluindo commits, índice, alterações locais, arquivos novos e os dois lados de renomes. Uma falha do Git interrompe o planejamento. Atualize a referência local antes de comparar. Recalcule após editar o diff.

- **Baixo** cobre apenas Markdown de documentação em caminhos previstos. O PR verifica o diff e os hooks.
- **Médio** exige módulos conhecidos. O grafo segue imports TypeScript, aliases e reexportações. O catálogo de operações liga handlers da API a clientes Web. O PR inclui jornadas por módulo, arquitetura Web e, quando há API, a integração e os contratos. Sem uma spec direta, a seleção cresce para o módulo ou workspace.
- **Alto** inclui autenticação, isolamento entre contas, permissões, webhooks, filas, conector, schema, pacotes compartilhados, infraestrutura, dependências, política de validação, remoções e escopo incerto. O PR executa a regressão completa com builds separados para Web e site. Na edição, investigue primeiro a causa mais provável.

O mapa em [impact.mjs](../scripts/lib/impact.mjs) é conservador e precisa de revisão ao criar módulos ou jornadas. Imports calculados, consumidores externos e efeitos de dados podem escapar à análise estática. Use `--full` diante de dúvidas. Por exemplo, `boardFilters.ts` alcança a página do pipeline. O índice também exporta uma consulta usada em webhooks. Alterar o índice inclui ambos os consumidores. Alterar apenas o filtro conserva a jornada do pipeline.

## Contratos de interface

O Styleguide lê exemplos com `import.meta.glob` e calcula o uso dos componentes em um módulo virtual. O grafo de imports estáticos não vê todas essas relações. Quando a seleção de testes é parcial e há uma alteração de código TSX em `apps/web/src`, o plano acrescenta as suítes do catálogo, da página do guia, dos tokens e das fronteiras entre módulos. Uma seleção vazia continua executando o workspace inteiro.

Siga [o padrão de interface](../AGENTS.md#interface-do-painel) para conferir a tela afetada. A análise de arquitetura detecta diretórios antigos, importações diretas de bibliotecas de ícones nas telas e tipos literais de data e hora em inputs. A escolha da variante e a equivalência entre componentes de nomes diferentes ainda exigem revisão do exemplo e dos consumidores.

## Regressão antecipada

Com uma conta local confiável e um checkout de `develop` limpo e sincronizado, rode `yarn release:watch` em um terminal dedicado. O processo verifica as referências a cada 20 segundos. Aguarda 60 segundos de estabilidade, executa a preparação uma vez e cancela trabalho obsoleto. Não atualiza seu checkout nem executa uma revisão que só existe no remoto. Sincronize a branch pelo fluxo habitual. Use Ctrl+C para encerrar. Após falha, investigue e execute `yarn release:prepare`. A preparação e a geração usam o lock de release do repositório.

O merge temporário fixa a data pelos pais. Alterações de usuário Git, assinatura, pais, árvore ou versão podem produzir outra candidata. O fluxo automático confere migrations antes da instalação e recusa SQL que precisa de revisão. A preparação pode informar essa restrição e continuar os testes. Ela não libera a promoção.

### O que pode ser reaproveitado

Há cinco blocos independentes. Cada um deve terminar por inteiro.

1. Vitest da API. As specs que dependem dos serviços descartáveis são conferidas no quarto bloco.
2. Vitest Web.
3. Vitest do site e da lista de espera.
4. Migrations em Postgres, specs de banco, Redis e Go com detector de corridas. A ordem protege os dados compartilhados.
5. Chromium integral com inventário por arquivo, incluindo setup. Sem comparações visuais da plataforma, não há recibo desse bloco.

Os recibos locais em `~/.kacto/validation-v1` têm autenticação HMAC, escrita atômica e prazo de **12 horas desde a conclusão original**. Reutilizar não renova o prazo. O executor confere SHA, árvore, origem, base, fonte, versão, lockfiles, schema, ambiente permitido, sistema, ferramentas, binário Chromium e IDs das imagens de teste. O Git cobre os scripts, migrations, fixtures e baselines versionados. A geração confere novamente a identidade e os recibos usados antes de publicar. O manifesto protege o relatório junto dos artefatos.

O armazenamento pertence à conta local. Outro processo com acesso à mesma conta pode ler a chave. Mantenha o checkout e a conta do operador separados de código de terceiros. Nunca compartilhe a chave com jobs de PR nem publique os logs privados. PR, testes focados, modo keep, hotfix e ensaio local não emitem esses recibos. Falta de ferramenta ou de identidade verificável exige corrigir o ambiente.

- **Retomar** com `yarn make-tag --resume` refaz a seleção e a conferência das referências. O comportamento normal também usa recibos válidos. Uma nova tentativa de bloco descarta a aprovação anterior antes de começar. Falha, interrupção, alteração do conteúdo, prazo vencido, relógio futuro, inventário incompleto ou retry impedem reuso. Uma release já publicada segue a reconciliação existente.
- **Forçar** com `yarn make-tag --force-full` ignora os recibos para uma nova geração e força o Turbo. Para testar sem publicar, use `yarn release:prepare --force-full`. Não recrie uma tag existente.
- **Sempre atuais** ficam tipos, lint, arquitetura, Go vet e módulos, CLI, inventários, contratos, preview, autenticação e tokens na geração normal, builds, Wrangler em modo simulado, drift e smoke. Na promoção continuam obrigatórias as verificações operacionais de backup, restauração, saúde, versões, artefatos e referências aplicáveis ao fluxo.

## Isolamento e falhas

O E2E cria um projeto Compose aleatório por execução com portas dinâmicas de loopback, credencial descartável, diretório privado e cache Vite próprio. Antes de migrar, semear e iniciar a API, confere o container, porta, projeto e credencial. Duas sondagens consecutivas malsucedidas a cada dois segundos encerram os grupos da rodada e preservam o primeiro erro. O supervisor monitora Postgres e Redis, depois API e Web quando prontos. No perfil CI o Playwright tem limite global de 30 minutos.

Para iteração, em `apps/web` use `yarn test:e2e:keep pipeline/volume.spec.ts` e depois `yarn test:e2e:down`. O modo keep é exclusivo por worktree. `yarn test:e2e:report` abre o último relatório disponível. Se o Docker estiver indisponível na limpeza, confirme o ID do projeto e os rótulos antes de remover apenas os recursos dessa rodada.

A pilha persistente de desenvolvimento mantém suas portas e volumes. Use o diretório que iniciou os serviços para administrá-los. `yarn drop:all` é um alias local de desligamento e preserva os volumes. `yarn docker:reset` continua destrutivo para os volumes locais do projeto escolhido. Uma porta ocupada exige verificar o proprietário. Os processos iniciados com `backend:up-d` e `connector:up-d` guardam identidade e logs em `~/.kacto/dev` por worktree.

## Medição

O terminal informa progresso e duração. Sem TTY há atualização a cada 15 segundos. Cada log privado em `$TMPDIR/kacto-release` tem um arquivo irmão `.log.jsonl`. Use `yarn validate:stats primeiro.log segundo.log` para comparar duração das etapas, volume e contagens dos blocos instrumentados. Resultados parciais ficam identificados. Os casos Go incluem subtestes e os totais de Chromium incluem setup. O volume dos logs ajuda a avaliar ruído e não mede tokens faturados.

Compare a mesma revisão, perfil, máquina e imagens, separando caches frios e aquecidos. Meça custo total da preparação, espera até a tag e espera até a saúde de produção separadamente. A referência local v1.13 levou 15min31s até a publicação da tag e teve retry no Chromium. Um ensaio desta mudança mediu 5min14s para build Web, Wrangler, drift, imagens e boot sobre o schema de main. As janelas têm escopos diferentes. A meta de 5–10 minutos até a tag depende de uma candidata estável previamente validada e precisa ser medida em releases autorizadas.
