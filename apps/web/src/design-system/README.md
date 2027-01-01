# Componentes globais

Os tokens, receitas, tipografia e movimento vêm de `@kacto/theme`. O tema web agrega adaptações do Chakra. Importe o controle da categoria ou do arquivo específico. Para emoji, editores e GSAP use a entrada assíncrona do fluxo que os utiliza. Primitivos Chakra têm importação direta e ficam sob os controles públicos.

| Necessidade | Contrato |
| --- | --- |
| Campo simples, filtro, busca | Valor controlado, rótulo acessível, erro ligado ao campo e callback tipado. O controlador decide quando aplicar o valor. |
| Conjunto de filtros | Abra `FilterModal` a partir da barra de ferramentas. Limpar edita o rascunho, Aplicar filtros confirma o conjunto e Cancelar ou Escape preserva os filtros ativos. |
| Formulário com esquema | Use React Hook Form com `zodResolver` no hook, valores iniciais explícitos, validação antes da mutação, erro do servidor por campo e foco no primeiro erro. |
| Detalhe editável ou rascunho em abas | Mantenha o estado por registro no controlador. Use `useUnsavedChangesGuard` e confirmação de descarte. Preserve o rascunho no erro e durante a saída, reinicie ao trocar o registro. |
| Dados de entidade | Receba dados e callbacks. Deixe permissões, consultas, formatação de domínio e efeitos que gravam no módulo. |

Antes de alterar uma tela ou controle, siga o [padrão de interface](../../../../AGENTS.md#interface-do-painel) e consulte o Styleguide em `/dev/styleguide`. Registre a exportação na categoria e em uma única entrada de `modules/development/catalog`. Demonstre interação por teclado, estados, texto longo e temas. Escreva os testes ao lado do controle. A verificação `yarn test useCatalog` cobre também o índice de uso.
