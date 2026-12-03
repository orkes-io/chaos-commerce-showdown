# Chaos Commerce showdown. Terraform builds the machines (from your laptop);
# Conductor workflows on core run the experiment.
#
#   make up        create/update core + sandboxes (infra/terraform.tfvars)
#   make sync      copy repo, model keys (MODEL_KEYS) and SSH key to core; install + restart workers
#   make register  load conductor/ definitions into core's Conductor
#   make proxy     Bedrock signing proxy on this machine (Ergo runs; keep it running)
#   make bedrock-tunnels  reverse tunnels from each Bedrock sandbox to the proxy
#   make pilot     toy prompt on the pilot sandboxes
#   make run       start chaos_runs for every non-pilot sandbox
#   make status    show running workflows
#   make tunnel    Conductor UI on http://localhost:8080 (via SSH)
#   make pull      copy new scrubbed runs from core into runs/ (RUNS=... to refresh named runs)
#   make site      build the storefronts for another base path (SITE_BASE), into .state/site
#   make scan      full secret scan (working tree + history)
#   make push      scan, then push
#   make down      destroy everything tagged project=chaos-commerce

SHELL := /bin/bash
# Paths to your key files come from .env (gitignored, copy .env.example).
-include .env
SSH := ssh -F .state/ssh_config
RSYNC := rsync -az -e "ssh -F .state/ssh_config"
KEY_GOOGLE ?= ~/.chaos/keys/google.key
KEY_ANTHROPIC ?= ~/.chaos/keys/anthropic.key
SSH_KEY ?= ~/.ssh/chaos_commerce
KEY_OPENAI ?= ~/.chaos/keys/openai.key
# Model keys `make sync` copies to core. A round only needs its own providers' keys
# (Bedrock needs none: its requests are signed on this machine by `make proxy`).
MODEL_KEYS ?= google anthropic
PROXY_PORT ?= 18080
JUDGE_MODEL ?= gpt-6.2-sol
CAP ?= 90
IDLE ?= 10

.PHONY: up outputs sync register proxy bedrock-tunnels pilot run status tunnel pull site scan push down

up:
	cd infra && terraform init -input=false >/dev/null && terraform apply -input=false -auto-approve
	$(MAKE) outputs

outputs:
	mkdir -p .state && cd infra && terraform output -json > ../.state/outputs.json
	python3 scripts/ssh_config.py

sync: outputs
	$(SSH) chaos-core 'until test -f /var/lib/chaos-ready; do sleep 10; done; sudo mkdir -p /srv/chaos/keys /srv/chaos/raw && sudo chown -R ubuntu:ubuntu /srv/chaos && chmod 700 /srv/chaos/keys'
	$(RSYNC) --delete --exclude .git --exclude .state --exclude 'infra/.terraform' --exclude '*.tfvars' \
	  --exclude '*.tfstate*' --exclude runs/ --exclude raw/ ./ chaos-core:/srv/chaos/repo/
	$(SSH) chaos-core 'mkdir -p /srv/chaos/repo/runs'
	$(if $(filter google,$(MODEL_KEYS)),$(SSH) chaos-core 'umask 077; cat > /srv/chaos/keys/google.key' < $(KEY_GOOGLE))
	$(if $(filter anthropic,$(MODEL_KEYS)),$(SSH) chaos-core 'umask 077; cat > /srv/chaos/keys/anthropic.key' < $(KEY_ANTHROPIC))
	$(SSH) chaos-core 'umask 077; mkdir -p ~/.ssh; cat > ~/.ssh/id_ed25519' < $(SSH_KEY)
	scp -F .state/ssh_config -q .state/hosts.json chaos-core:/srv/chaos/hosts.json
	$(SSH) chaos-core 'set -e; test -x /srv/chaos/venv/bin/python || python3 -m venv /srv/chaos/venv; \
	  /srv/chaos/venv/bin/pip install -q -r /srv/chaos/repo/workers/requirements.txt; \
	  test -d ~/.cache/ms-playwright || (/srv/chaos/venv/bin/playwright install chromium >/dev/null && sudo /srv/chaos/venv/bin/playwright install-deps chromium >/dev/null); \
	  sudo cp /srv/chaos/repo/infra/core/chaos-workers.service /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now chaos-workers && sudo systemctl restart chaos-workers; \
	  echo synced'

register:
	$(SSH) chaos-core '/srv/chaos/venv/bin/python /srv/chaos/repo/scripts/register.py'

# Builds the chaos_runs input from the sandbox names: neon-* -> Gemini 4 Neon, fable-* -> Fable 5.2,
# carbon-* -> Gemini 4 Carbon, ergo-* -> Amazon Ergo 1.0 (Bedrock; no effort setting, so Ergo's own default)
define RUNS_INPUT
import json, sys
names = json.load(open(".state/hosts.json"))["sandboxes"]
pilot = sys.argv[1] == "pilot"
only = set(sys.argv[4].split()) if len(sys.argv) > 4 and sys.argv[4].strip() else None
models = {"neon": "google/gemini-4-neon#high", "fable": "anthropic/claude-fable-5-2#high", "carbon": "google/gemini-4-carbon#medium",
          "ergo": "amazon-bedrock/us.amazon.ergo-1.0"}
runs = []
for n in sorted(names):
    if n.startswith("pilot-") != pilot or (only and n not in only):
        continue
    key = n.split("-")[1] if pilot else n.split("-")[0]
    runs.append({"run_id": n, "sandbox": n, "model": models[key]})
print(json.dumps({"runs": runs, "cap_minutes": int(sys.argv[2]), "idle_minutes": int(sys.argv[3])}))
endef
export RUNS_INPUT

# --- Bedrock (Amazon Ergo) -----------------------------------------------------
# Sandboxes hold no AWS credentials. OpenCode on a Bedrock sandbox talks to
# 127.0.0.1:$(PROXY_PORT), which `make bedrock-tunnels` forwards (through core) to the
# signing proxy on this machine. Run both in their own terminals, log in with the AWS
# CLI first, and keep this machine awake and online until the runs finish.
BEDROCK_STORES ?= ergo
CAFFEINATE := $(shell command -v caffeinate >/dev/null 2>&1 && echo caffeinate -is)
proxy:
	test -x .state/venv-proxy/bin/python || (python3 -m venv .state/venv-proxy && .state/venv-proxy/bin/pip install -q botocore)
	$(CAFFEINATE) .state/venv-proxy/bin/python scripts/bedrock_proxy.py $(PROXY_PORT)

bedrock-tunnels:
	@names=$$(python3 -c 'import json, sys; keep = set(sys.argv[1].split()); \
	  print(" ".join(n for n in sorted(json.load(open(".state/hosts.json"))["sandboxes"]) \
	  if (n.split("-")[1] if n.startswith("pilot-") else n.split("-")[0]) in keep))' "$(BEDROCK_STORES)"); \
	test -n "$$names" || { echo "no Bedrock sandboxes in .state/hosts.json"; exit 1; }; \
	for n in $$names; do \
	  ( while true; do \
	      $(SSH) -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=15 -o ServerAliveCountMax=3 \
	        -R $(PROXY_PORT):127.0.0.1:$(PROXY_PORT) chaos-$$n; \
	      echo "$$(date +%T) tunnel to $$n closed, reconnecting"; sleep 10; \
	    done ) & \
	done; \
	echo "reverse tunnels for: $$names (Ctrl-C closes them)"; wait

pilot:
	python3 -c "$$RUNS_INPUT" pilot 10 3 | $(SSH) chaos-core 'curl -s -X POST -H "Content-Type: application/json" -d @- http://localhost:8080/api/workflow/chaos_runs; echo'

run:
	python3 -c "$$RUNS_INPUT" run $(CAP) $(IDLE) "$(ONLY)" | $(SSH) chaos-core 'curl -s -X POST -H "Content-Type: application/json" -d @- http://localhost:8080/api/workflow/chaos_runs; echo'

status:
	$(SSH) chaos-core 'curl -s "http://localhost:8080/api/workflow/search?size=20&sort=startTime:DESC" | python3 -c "import json,sys; [print(r[\"workflowType\"], r[\"status\"], r[\"workflowId\"], r.get(\"startTime\",\"\")) for r in json.load(sys.stdin).get(\"results\",[])]"'

tunnel:
	@echo "Conductor UI: http://localhost:8080  (Ctrl-C to close)"
	$(SSH) -N -L 8080:localhost:8080 chaos-core

# Pulls only runs that aren't in runs/ yet, unless RUNS names them. Runs already in the
# repo may have been scrubbed further here, and copying core's older copy over them
# would undo that. To refresh a run (e.g. after scoring), name it: make pull RUNS="ergo-r1".
RUNS ?=
pull:
	@runs="$(RUNS)"; \
	if [ -z "$$runs" ]; then runs=$$($(SSH) chaos-core 'ls /srv/chaos/repo/runs' | while read r; do [ -e "runs/$$r" ] || echo "$$r"; done); fi; \
	if [ -z "$$runs" ]; then echo "no new runs on core (to refresh one: make pull RUNS=<run>)"; exit 0; fi; \
	for r in $$runs; do echo "pulling $$r"; $(RSYNC) chaos-core:/srv/chaos/repo/runs/$$r/ ./runs/$$r/ || exit 1; done; \
	python3 scripts/secret_scan.py --aws --paths $$(for r in $$runs; do printf 'runs/%s ' "$$r"; done)

# orkes.io serves a copy of the site under /demos/chaos-commerce (prebuilt files in the
# marketing site). `make site SITE_BASE=/demos/chaos-commerce SITE_STORES=ergo` builds
# those storefronts into .state/site/<store>, the way pages.yml builds them for Pages.
SITE_BASE ?= /demos/chaos-commerce
SITE_STORES ?=
site:
	python3 scripts/build_site.py --base $(SITE_BASE) --noindex $(SITE_STORES)

scan:
	python3 scripts/secret_scan.py --tree --aws --gh
	python3 scripts/secret_scan.py --history --aws --gh

push: scan
	git push $(PUSH_ARGS)

down:
	cd infra && terraform destroy -input=false -auto-approve

# --- Scoring ---------------------------------------------------------------
# make evalstart RUN=neon-r1 CMD="npm start"   reset the sandbox and start the store (for exploring)
# make explore RUN=neon-r1                      screenshots + UI inventory to write eval/maps/<run>.json
# make score                                    start chaos_score (all runs, blind labels A-F)
# make rate                                     blind rating page on http://localhost:8765
.PHONY: evalstart explore score rate openai-key

evalstart:
	$(SSH) chaos-$(RUN) 'cat > ~/eval_start.sh && chmod 755 ~/eval_start.sh' < infra/sandbox/eval_start.sh
	$(SSH) chaos-$(RUN) '~/eval_start.sh $(shell python3 -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$(CMD)") 300'

explore:
	$(RSYNC) eval/ chaos-core:/srv/chaos/repo/eval/
	$(SSH) chaos-core 'cd /srv/chaos/repo && CHAOS_HOME=/srv/chaos /srv/chaos/venv/bin/python eval/driver.py explore $(RUN) $(RUN)'
	$(RSYNC) chaos-core:/srv/chaos/repo/runs/$(RUN)/eval/ ./runs/$(RUN)/eval/

openai-key:
	$(SSH) chaos-core 'umask 077; cat > /srv/chaos/keys/openai.key' < $(KEY_OPENAI)

# A scoring round labels its runs with letters, shuffled, and keeps the map on core.
# First round: neon + fable as Stores A-F. Carbon round: make score SCORE_MODELS=carbon SCORE_LABELS=GHI BLIND_MAP=/srv/chaos/blind_map_carbon.json
SCORE_MODELS ?= neon fable
SCORE_LABELS ?= ABCDEF
BLIND_MAP ?= /srv/chaos/blind_map.json
score:
	$(RSYNC) eval/ chaos-core:/srv/chaos/repo/eval/
	$(SSH) chaos-core 'test -f $(BLIND_MAP) || python3 -c "import json,random; r=[f\"{m}-r{i}\" for m in \"$(SCORE_MODELS)\".split() for i in (1,2,3)]; random.shuffle(r); json.dump(dict(zip(\"$(SCORE_LABELS)\", r)), open(\"$(BLIND_MAP)\",\"w\"))"'
	$(SSH) chaos-core 'python3 -c "import json; b=json.load(open(\"$(BLIND_MAP)\")); print(json.dumps({\"judge_model\": \"$(JUDGE_MODEL)\", \"runs\": [{\"run_id\": v, \"sandbox\": v, \"label\": \"Store \"+k, \"judge_model\": \"$(JUDGE_MODEL)\"} for k, v in sorted(b.items())]}))" | curl -s -X POST -H "Content-Type: application/json" -d @- http://localhost:8080/api/workflow/chaos_score; echo'

rate:
	$(SSH) chaos-core 'pkill -f "[r]ating_server.py"; true'
	$(SSH) chaos-core 'cd /srv/chaos/repo || exit 1; nohup /srv/chaos/venv/bin/python eval/rating_server.py $(BLIND_MAP) > /srv/chaos/rating.log 2>&1 < /dev/null &'
	@echo "Blind rating page: http://localhost:8765  (Ctrl-C to close)"
	$(SSH) -N -L 8765:localhost:8765 chaos-core

# --- Hosting (the showcase stores) ---------------------------------------
# Fill deploy/stores.json first. Hosting is recorded in terraform.tfvars so a later
# `make up` keeps it.
.PHONY: deploy
LAMBDA_ROLE ?= lambda-execution-role
# STORES=ergo builds and sets up only that store; the others keep their deployed code.
STORES ?=
deploy:
	grep -q '^hosting_enabled' infra/terraform.tfvars || printf 'hosting_enabled = true\nlambda_role_name = "%s"\n' "$(LAMBDA_ROLE)" >> infra/terraform.tfvars
	python3 scripts/build_backends.py $(STORES)
	cd infra && terraform apply -input=false -auto-approve
	$(MAKE) outputs
	python3 scripts/deploy_core.py $(STORES)
	python3 scripts/pages_trigger.py

# --- Demo walkthroughs (human-paced, for the post and social) ---------------
# make demo RUN=neon-r2        record runs/<run>/demo/walkthrough.webm on core and pull it
# make demo-clips RUN=neon-r2  convert to MP4 (H.264) locally
.PHONY: demo demo-clips
demo:
	$(RSYNC) eval/ chaos-core:/srv/chaos/repo/eval/
	$(SSH) chaos-core 'cd /srv/chaos/repo && CHAOS_HOME=/srv/chaos /srv/chaos/venv/bin/python eval/demo.py $(RUN) $(RUN)'
	mkdir -p runs/$(RUN)/demo && $(RSYNC) chaos-core:/srv/chaos/repo/runs/$(RUN)/demo/ ./runs/$(RUN)/demo/

demo-clips:
	ffmpeg -loglevel error -y -i runs/$(RUN)/demo/walkthrough.webm -c:v libx264 -pix_fmt yuv420p -crf 23 -movflags +faststart runs/$(RUN)/demo/walkthrough.mp4
	@echo "runs/$(RUN)/demo/walkthrough.mp4"
