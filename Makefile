# Kacto — operações de infra de produção a partir da SUA máquina.
#
# Guia enxuto: DEPLOY.md · arquitetura + runbook: .claude/skills/devops/reference.md

# ── Alvos (infra/deploy.env) ───────────────────────────────────────────────────
# Os hosts vêm do MESMO arquivo que os comandos yarn leem: infra/deploy.env
# (gitignored — copie de infra/deploy.env.example). Precedência: `make VAR=…` >
# variável exportada no shell > infra/deploy.env. O repo não traz host real: um
# alvo que precisa de host falha na hora se ele não estiver definido.
DEPLOY_ENV  ?= infra/deploy.env
DEPLOY_VARS := API_URL WEB_URL SITE_URL APP_HOST DATA_HOST SSH_USER

# KEY=value do arquivo (última ocorrência), sem aspas nem comentário no fim. Só
# aceita [A-Za-z0-9._:/@-]: os valores entram em comandos de shell/ssh, então um
# valor com aspas, espaço, `;` ou `$` é descartado (o alvo falha como "não definido").
deploy_env_value = $(shell sed -n -e 's/^[[:space:]]*$(1)=//p' $(DEPLOY_ENV) | tail -n 1 | sed -e 's/[[:space:]]\#.*$$//' -e 's/^"\(.*\)"$$/\1/' | grep -E '^[A-Za-z0-9._:/@-]*$$')

ifneq ($(wildcard $(DEPLOY_ENV)),)
$(foreach v,$(DEPLOY_VARS),$(if $(filter environment% command%,$(origin $(v))),,$(eval $(v) := $(call deploy_env_value,$(v)))))
endif

APP_DIR   ?= /opt/kacto/app/infra/app
SSH_USER  := $(or $(strip $(SSH_USER)),root)
API_URL   := $(patsubst %/,%,$(strip $(API_URL)))
APP_HOST  := $(strip $(APP_HOST))
# O banco fica no mesmo servidor, a menos que DATA_HOST diga outro.
DATA_HOST := $(or $(strip $(DATA_HOST)),$(APP_HOST))
WEB_URL   := $(patsubst %/,%,$(strip $(WEB_URL)))
SITE_URL  := $(patsubst %/,%,$(strip $(SITE_URL)))

# Aborta o alvo (antes de qualquer ssh) quando uma variável obrigatória está vazia.
require = $(if $(strip $($(1))),,$(error $(1) não definido (ou inválido) — preencha $(DEPLOY_ENV) (modelo: infra/deploy.env.example) ou passe $(1)=…))
.DEFAULT_GOAL := help

# ── Redirecionamentos (memória muscular → comando guiado) ─────────────────────
# Sem `## ` de propósito: não aparecem no `make help`. Só apontam pro yarn certo.
.PHONY: deploy rollback build status version smoke
deploy rollback build:
	@echo "→ Use o comando guiado:  yarn $@   (o make $@ saiu — o fluxo agora é o yarn)"; exit 1
status version:
	@echo "→ Use:  yarn monitor-status   (substitui make status / make version)"; exit 1
smoke:
	@echo "→ O boot-smoke roda dentro do yarn make-tag."; exit 1

# ── Servidor do zero ──────────────────────────────────────────────────────────
# Copia só o infra/ COMMITADO (nunca um segredo local). O compose da API fica de
# fora: quem o envia é o `yarn deploy`, na versão que sobe.
.PHONY: host-setup
host-setup: ## Prepara o servidor (pode repetir): Docker, firewall, SSH, segredos, banco, Redis e Caddy.
	$(call require,APP_HOST)
	$(call require,API_URL)
	$(call require,WEB_URL)
	@[ -z "$$(git status --porcelain -- infra)" ] || { echo "❌ há mudanças em infra/ sem commit: elas não iriam para o servidor"; exit 1; }
	@git archive HEAD infra ':(exclude)infra/app/docker-compose.prod.yml' | ssh $(SSH_USER)@$(APP_HOST) 'mkdir -p /opt/kacto/app && tar -x -C /opt/kacto/app'
	@{ printf 'API_URL=%s\nWEB_URL=%s\nSITE_URL=%s\n' "$(API_URL)" "$(WEB_URL)" "$(SITE_URL)"; git show HEAD:infra/setup-host.sh; } | ssh $(SSH_USER)@$(APP_HOST) 'bash -s'

.PHONY: apply-env
apply-env: ## Mudou o .env.prod? Recria a API com a MESMA imagem (restart não relê o arquivo).
	$(call require,APP_HOST)
	ssh $(SSH_USER)@$(APP_HOST) 'set -e; cd $(APP_DIR); API_IMAGE=$$(docker inspect -f "{{.Config.Image}}" kacto-api); export API_IMAGE; echo "imagem no ar: $$API_IMAGE"; docker compose -f docker-compose.prod.yml up -d --no-deps --force-recreate --wait --wait-timeout 300 api; curl -fsS http://127.0.0.1:3333/api/health; echo'

# ── Status nos hosts (SSH — visão profunda; o `yarn monitor-status` é a visão rápida) ──
.PHONY: app-status
app-status: ## Status do servidor: containers + imagem/versão + gateway + disco.
	$(call require,APP_HOST)
	@{ printf 'API_URL=%s\n' "$(API_URL)"; cat infra/status-app.sh; } | ssh $(SSH_USER)@$(APP_HOST) 'bash -s'

.PHONY: db-status
db-status: ## Status do servidor do banco: Postgres + Redis + disco + backup.
	$(call require,DATA_HOST)
	@ssh $(SSH_USER)@$(DATA_HOST) 'bash -s' < infra/status.sh

# ── Logs (Ctrl-C p/ sair) ──────────────────────────────────────────────────────
.PHONY: logs
logs: ## Tail dos logs da API (servidor).
	$(call require,APP_HOST)
	ssh -t $(SSH_USER)@$(APP_HOST) 'cd $(APP_DIR) && docker compose -f docker-compose.prod.yml logs -f --tail=100 api'

# `docker logs`, e não o compose, que exigiria o API_IMAGE.
.PHONY: logs-connector
logs-connector: ## Tail dos logs do conector do WhatsApp (servidor).
	$(call require,APP_HOST)
	ssh -t $(SSH_USER)@$(APP_HOST) 'docker logs -f --tail=100 kacto-connector'

.PHONY: logs-caddy
logs-caddy: ## Tail dos logs do Caddy (servidor).
	$(call require,APP_HOST)
	ssh -t $(SSH_USER)@$(APP_HOST) 'cd $(APP_DIR) && docker compose -f docker-compose.caddy.yml logs -f --tail=100 caddy'

# ── Shells ─────────────────────────────────────────────────────────────────────
.PHONY: ssh-app
ssh-app: ## Abre SSH no servidor.
	$(call require,APP_HOST)
	ssh $(SSH_USER)@$(APP_HOST)

.PHONY: ssh-data
ssh-data: ## Abre SSH no servidor do banco.
	$(call require,DATA_HOST)
	ssh $(SSH_USER)@$(DATA_HOST)

# ── Backup (servidor do banco) ──────────────────────────────────────────────────────
# Setup de segredos (chave age, rclone R2, healthchecks.io) é manual — ver
# infra/backup/README.md. Estes alvos ligam/operam a automação depois disso.
.PHONY: backup-setup
backup-setup: ## Ativa o backup Nível 1 no servidor do banco (scripts + systemd timers). Pré: /etc/kacto/backup.env preenchido.
	$(call require,DATA_HOST)
	ssh $(SSH_USER)@$(DATA_HOST) 'mkdir -p /opt/kacto/backup-src'
	scp infra/backup/*.sh $(SSH_USER)@$(DATA_HOST):/opt/kacto/backup-src/
	ssh $(SSH_USER)@$(DATA_HOST) 'bash /opt/kacto/backup-src/install-backup.sh'

.PHONY: backup-now
backup-now: ## Roda um backup AGORA no servidor do banco (o agendado é 2x/dia) e mostra o log.
	$(call require,DATA_HOST)
	ssh $(SSH_USER)@$(DATA_HOST) 'systemctl start kacto-backup.service && sleep 2 && journalctl -u kacto-backup.service -n 25 --no-pager'

.PHONY: backup-status
backup-status: ## Timers (2x/dia + GFS) + contagem/últimos dumps no R2 (servidor do banco).
	$(call require,DATA_HOST)
	ssh $(SSH_USER)@$(DATA_HOST) 'systemctl list-timers "kacto-backup*" --no-pager; echo; . /etc/kacto/backup.env 2>/dev/null && { echo "dumps em daily/: $$(rclone lsf "$${RCLONE_REMOTE:-r2}:$${RCLONE_BUCKET:-kacto-backups}/daily/" --files-only 2>/dev/null | grep -c .) (teto $${DAILY_RETENTION_COUNT:-5})"; rclone lsl "$${RCLONE_REMOTE:-r2}:$${RCLONE_BUCKET:-kacto-backups}/daily/" 2>/dev/null | tail -5; } || echo "(rclone/remote indisponível)"'

.PHONY: backup-check
backup-check: ## Confere a invariante de retenção no R2 (0<count<=N). Sai != 0 em erro.
	$(call require,DATA_HOST)
	ssh $(SSH_USER)@$(DATA_HOST) '. /etc/kacto/backup.env 2>/dev/null; /opt/kacto/backup-check.sh'

.PHONY: restore-drill
restore-drill: ## Ensaio de restauração LOCAL (não toca prod). Uso: make restore-drill AGE_KEY=/caminho/backup-age.key
	@[ -n "$(AGE_KEY)" ] || { echo "Informe a chave PRIVADA age: make restore-drill AGE_KEY=/caminho/backup-age.key"; exit 1; }
	AGE_KEY_FILE="$(AGE_KEY)" bash infra/backup/restore-drill.sh

# ── Help ───────────────────────────────────────────────────────────────────────
.PHONY: help
help: ## Lista os alvos disponíveis.
	@echo "Kacto — infra de produção (camada avançada). O fluxo normal é o yarn:"; \
	 echo "  yarn release:check · yarn hotfix · yarn make-tag · yarn deploy · yarn rollback · yarn monitor-status"; echo
	@echo "Alvos deste Makefile (SSH/backup) — hosts em $(DEPLOY_ENV):"
	@grep -hE '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
	  | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'
