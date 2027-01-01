# Padrões do repositório Kacto

Estas instruções valem para o repositório inteiro, inclusive correções pequenas, revisões e tarefas retomadas. Aplique as regras das áreas afetadas, inclusive quando a tarefa chegar sem mencionar o Styleguide. Preserve o pedido do usuário e mudanças locais de outras pessoas.

## Em toda tarefa

1. Identifique o módulo responsável, os consumidores, as permissões e os contratos afetados. Leia o código, os testes próximos, `.claude/patterns/BASELINE.md` e o padrão da área. Consulte `CLAUDE.md` para o fluxo de trabalho do projeto. Continue na worktree da tarefa quando ela já existir.
2. Procure uma implementação equivalente e os recursos que ela usa. Reutilize contratos, componentes, hooks, regras de domínio e infraestrutura existentes. Se faltar uma variação, estenda o ponto comum compatível. Crie uma abstração quando houver uma responsabilidade nova e bem definida.
3. Preserve limites entre módulos, isolamento por conta, acessibilidade, desempenho e comportamento dos demais consumidores. Cubra a alteração com testes de comportamento, incluindo erros e casos de borda relevantes. Evite mudanças paralelas sem relação com o pedido.
4. Revise o diff completo com `node scripts/validate.mjs files` e `yarn validate:plan`. Siga `docs/validation.md` para `yarn validate:dev` e `yarn validate:pr`. Informe o que foi verificado, riscos e verificações pendentes. Nunca desative testes ou aceite resultados visuais automaticamente para passar na validação.

## Interface do painel

Antes de propor, implementar ou revisar qualquer alteração em `apps/web` ou no tema, inclusive ajustes de texto, ícone ou espaçamento:

- Consulte o Styleguide em `/dev/styleguide` no app local ou, sem servidor, pesquise os descritores em `apps/web/src/modules/development/catalog/*.catalog.tsx` e `apps/web/src/modules/development/components/styleguide/*.catalog.tsx`. Busque pelo uso e pelo nome. Leia `rule`, `avoid`, exemplos, estados, variantes, a implementação e um consumidor real. Verifique o efeito em quem já usa a peça.
- Siga `apps/web/src/design-system/README.md`, `apps/web/src/modules/README.md` e `.claude/patterns/frontend-modules.md`. Controles genéricos ficam em `design-system`, visões de domínio compartilhadas em `entities`, composições locais em `modules/<módulo>/components`. As telas usam o código de produção. O catálogo importa os controles e fica restrito ao desenvolvimento.
- Use a seção **Reuse-First Catalog** de `.claude/patterns/frontend.md` para escolher componentes. Use os tokens e receitas de `@kacto/theme`, ícones de `@/design-system/foundations/icons` e traduções em pt-BR, en e es. Preserve nomes acessíveis, foco e teclado. Mantenha o menu de três pontos sempre visível nas listas, tabelas e cartões. Prefira verbos curtos para ações e mantenha o contexto no título, na confirmação e no nome acessível.
- Para um novo controle compartilhado, registre a exportação na categoria e uma única entrada canônica no catálogo. Para uma variante ou mudança de contrato, atualize a entrada e os testes existentes. Confira os estados aplicáveis, inclusive carregamento, lista vazia, busca sem resultados, erro, dados longos, desabilitado e envio pendente.
- Valide no navegador em tela estreita e larga, nos temas claro e escuro, com teclado e movimento reduzido quando aplicável. Confira abertura, âncora, fechamento e retorno do foco dos overlays. Execute os testes da funcionalidade e as verificações abaixo a partir da raiz. Para uma alteração visual compartilhada, revise os cenários relevantes de `apps/web/e2e/tests/design-system` e inspecione as diferenças antes de mudar snapshots.
- Na revisão, indique a peça e o exemplo reutilizados. Se for preciso criar uma nova peça ou usar uma primitiva diretamente, explique a limitação concreta e a cobertura. Trate duplicação, tokens avulsos e ausência de exemplo para um controle compartilhado como achados de revisão.

```sh
yarn workspace @kacto/web architecture
yarn workspace @kacto/web test useCatalog.spec StyleguidePage.spec tokenContract.spec module-boundaries.spec
```

## Limites do projeto

- **Web** — siga página → controlador em `hooks` → `application/queries` ou `application/mutations` → repositório → cliente HTTP. Reutilize chaves, escopo da sessão, sinal de cancelamento e paginação. Carregue recursos opcionais sob demanda. Importe outro módulo pela API pública ou por `routes`.
- **API e contratos** — consulte `.claude/patterns/backend-modules.md`, `backend.md` e `security.md` na mesma pasta. Mantenha DTOs compartilhados em `packages/shared-types`. Verifique compatibilidade, autorização, isolamento e migrações nos consumidores afetados, incluindo integrações e tarefas em segundo plano.
- **Conector** — siga `.claude/patterns/connector.md` para sessões, concorrência e contratos Go. Valide os fluxos afetados.
- **Admin** — `apps/admin` é o painel interno (`adm.kacto.digital`), só para usuários com `is_support`. Ele fala apenas com `/api/admin/*`, sem login de desenvolvimento. `src/design-system` é uma cópia dos arquivos do painel nos mesmos caminhos: ao mudar um componente compartilhado em `apps/web`, repita a mudança na cópia. Toda rota nova entra atrás de `supportAuthMiddleware()` e em `scripts/account-access.json`. Leia `.claude/patterns/security.md` § 2.
- **Site** — respeite os componentes, tema, conteúdo e movimento próprios de `apps/site/src`. Não importe módulos ou o catálogo de desenvolvimento do painel. Confira os dois aplicativos quando alterar recursos compartilhados.
- **Testes de navegador** — consulte `.claude/patterns/e2e.md`. Prefira papel e nome acessível, aguarde estados observáveis e preserve a cobertura de regressão.
