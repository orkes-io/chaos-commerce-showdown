# Chaos Commerce showdown: Gemini 4 Neon vs Fable 5.2 vs Gemini 4 Carbon vs Amazon Ergo 1.0

Four models get the same four-sentence brief for a deliberately terrible online store, build it unattended in [OpenCode](https://opencode.ai) on a machine with Conductor OSS running, and get scored against a checklist written before the first run. Each model runs three times.

Everything needed to rebuild the experiment is in this repo:
- Terraform for the machines
- cloud-init for their setup
- the Conductor workflows and workers that run the experiment
- the scoring code
- Claude Code commands that drive it all

## Results at a glance
Medians over three runs per model. Every run, with ranges, is in [`report/tables.md`](report/tables.md) and [`report/data/runs.csv`](report/data/runs.csv).

| | Gemini 4 Neon | Gemini 4 Carbon | Fable 5.2 | Amazon Ergo 1.0 |
|---|---|---|---|---|
| Functional checklist (out of 12) | 10.5 | 10.5 | 11 | 10 |
| Judge: engineering / UX / creativity / Conductor | 4 / 4 / 5 / 4 | 4 / 4 / 5 / 4 | 4 / 4 / 5 / 4 | 4 / 4 / 5 / 4 |
| Human: UX / creativity | 3 / 3 | 2 / 1 | 2 / 3 | 2 / 2 |
| Active minutes | 16.6 | 38.4 | 37.2 | 9.7 |
| Cost per run (list prices) | $3.59 | $1.80 | $12.90 | $0.66 |

Amazon Ergo 1.0 was added in December 2026, after the first nine runs. Its requests went through Amazon Bedrock and its stores were rated separately, as Carbon's were.

![Cost and active minutes per run](report/charts/cost-and-time-per-run.png)

`python3 report/build.py` rebuilds the tables, and `python3 report/chart.py` (needs matplotlib) redraws the chart.

## The twelve stores

Each model built three of these from the same four-sentence brief. Gemini 4 Carbon (Stores G to I) was added after the first six were rated, and Amazon Ergo 1.0 (Stores J to L) after Carbon's. They were labeled A to F, in random order, for the blind human rating. The rating is done, so each label now shows which model built that store.

| | Storefront | A return reaching its decision |
|---|---|---|
| **Store A**<br>Fable 5.2 (`fable-r2b`) | ![Store A catalog](docs/gallery/store-a-catalog.jpg) | ![Store A return decision](docs/gallery/store-a-return.jpg) |
| **Store B**<br>Gemini 4 Neon (`neon-r2`) | ![Store B catalog](docs/gallery/store-b-catalog.jpg) | ![Store B return decision](docs/gallery/store-b-return.jpg) |
| **Store C**<br>Gemini 4 Neon (`neon-r3`) | ![Store C catalog](docs/gallery/store-c-catalog.jpg) | ![Store C return decision](docs/gallery/store-c-return.jpg) |
| **Store D**<br>Fable 5.2 (`fable-r3b`) | ![Store D catalog](docs/gallery/store-d-catalog.jpg) | ![Store D return decision](docs/gallery/store-d-return.jpg) |
| **Store E**<br>Fable 5.2 (`fable-r1b`) | ![Store E catalog](docs/gallery/store-e-catalog.jpg) | ![Store E return decision](docs/gallery/store-e-return.jpg) |
| **Store F**<br>Gemini 4 Neon (`neon-r1`) | ![Store F catalog](docs/gallery/store-f-catalog.jpg) | ![Store F return decision](docs/gallery/store-f-return.jpg) |
| **Store G**<br>Gemini 4 Carbon (`carbon-r3`) | ![Store G catalog](docs/gallery/store-g-catalog.jpg) | ![Store G return decision](docs/gallery/store-g-return.jpg) |
| **Store H**<br>Gemini 4 Carbon (`carbon-r2`) | ![Store H catalog](docs/gallery/store-h-catalog.jpg) | ![Store H return decision](docs/gallery/store-h-return.jpg) |
| **Store I**<br>Gemini 4 Carbon (`carbon-r1`) | ![Store I catalog](docs/gallery/store-i-catalog.jpg) | ![Store I return decision](docs/gallery/store-i-return.jpg) |
| **Store J**<br>Amazon Ergo 1.0 (`ergo-r2`) | ![Store J catalog](docs/gallery/store-j-catalog.jpg) | ![Store J return decision](docs/gallery/store-j-return.jpg) |
| **Store K**<br>Amazon Ergo 1.0 (`ergo-r1`) | ![Store K catalog](docs/gallery/store-k-catalog.jpg) | ![Store K return decision](docs/gallery/store-k-return.jpg) |
| **Store L**<br>Amazon Ergo 1.0 (`ergo-r3`) | ![Store L catalog](docs/gallery/store-l-catalog.jpg) | ![Store L never reached a return: its checkout, returns, cart and chat panels all open on load and block every click](docs/gallery/store-l-return.jpg) |

## How it fits together

| Piece | Where it runs | Built from |
|---|---|---|
| **core**: the pipeline's Conductor OSS, Python workers, Playwright | 1 EC2 instance | [`infra/main.tf`](infra/main.tf), [`infra/cloud-init/core.yaml`](infra/cloud-init/core.yaml) |
| **sandboxes**: OpenCode + a private Conductor OSS, one per run | 1 EC2 instance per run | [`infra/main.tf`](infra/main.tf), [`infra/cloud-init/sandbox.yaml`](infra/cloud-init/sandbox.yaml) |
| Hosted store backends (the median store per model) | AWS Lambda + function URLs, each with its own Conductor OSS on core behind an HTTPS proxy | [`infra/hosting.tf`](infra/hosting.tf), [`deploy/stores.json`](deploy/stores.json) |
| Hosted storefronts | GitHub Pages, with a copy at [orkes.io/demos/chaos-commerce](https://orkes.io/demos/chaos-commerce) | [`.github/workflows/pages.yml`](.github/workflows/pages.yml), [`scripts/build_site.py`](scripts/build_site.py) |

Terraform builds the machines from your laptop. Conductor workflows on core run the experiment and need no AWS credentials, so your laptop can sleep while runs are going. Amazon Ergo runs are the exception, because their Bedrock requests are signed on your laptop (see below).

```
chaos_runs      FORK every run at once
                └─ chaos_run: prepare sandbox → start OpenCode (90 min cap, watchdog) → wait → collect + scrub
chaos_score     FORK every run
                └─ chaos_score_one: reset sandbox → one-command start → Playwright checklist → blind judge
                → HUMAN blind_rating → report
```

| Folder | What it holds |
|---|---|
| `prereg/` | The brief, protocol, checklist, rubric and prices, frozen at tag `prereg-v1` before the first run |
| `infra/` | Terraform, cloud-init, and the scripts that run on each sandbox |
| `conductor/` | Workflow and task definitions |
| `workers/` | The Python workers (conductor-python) that run on core |
| `eval/` | The Playwright driver, per-run feature maps, the blind judge and the rating page |
| `runs/<model>-r<N>/` | Each store as the agent left it, plus its scrubbed session, metrics, Conductor state and screenshots |
| `report/` | Tables, charts and CSVs |
| `scripts/` | Secret scan, scrubber, registration, SSH config |
| `.claude/` | Claude Code commands (`/showdown-up`, `/showdown-run`, `/showdown-status`, `/showdown-down`) |

## Reproduce it

You need an AWS account (the default VPC is enough), Terraform, Python 3, and API keys for Google Gemini, Anthropic and OpenAI (judge). At list prices the twelve reported runs cost $55.89 in model API spend, from $0.63 to $13.76 per run (see `report/tables.md`). The three voided Fable runs cost another $20.53 before they stopped, and the judge and EC2 add a few dollars.

```bash
cp infra/terraform.tfvars.example infra/terraform.tfvars   # your IP, profile, sandbox list
cp .env.example .env                                       # paths to your key files (default ~/.chaos/keys/*.key)
ssh-keygen -t ed25519 -f ~/.ssh/chaos_commerce -N ""
git config core.hooksPath .githooks                        # secret scan on every commit
make up sync register       # machines, workers, workflow definitions
make pilot                  # optional: toy prompt on pilot sandboxes
make run                    # all runs at once (chaos_runs)
make status                 # or: make tunnel → http://localhost:8080
make score                  # checklist + judge, then the blind rating (make rate)
make score SCORE_MODELS=carbon SCORE_LABELS=GHI BLIND_MAP=/srv/chaos/blind_map_carbon.json   # the separate Carbon round
make score SCORE_MODELS=ergo SCORE_LABELS=JKL BLIND_MAP=/srv/chaos/blind_map_ergo.json       # the separate Ergo round
make pull                   # copy scrubbed results into runs/
make down                   # destroy everything tagged project=chaos-commerce
```

With Claude Code, the same steps are `/showdown-up`, `/showdown-run`, `/showdown-status`, `/showdown-score` and `/showdown-down`.

### Amazon Ergo runs (Bedrock)
Ergo needs no key file. The sandboxes have no AWS credentials, so their Bedrock requests travel through an SSH tunnel to a small proxy on your machine, which signs them with your AWS CLI login and forwards only Ergo's calls.

```bash
aws login                         # an account with Bedrock access to us.amazon.ergo-1.0
make proxy                        # terminal 1: signing proxy on 127.0.0.1:18080
make bedrock-tunnels              # terminal 2: one reverse tunnel per ergo sandbox
make sync register MODEL_KEYS=    # copy only the SSH key to core
make run                          # runs wait until their tunnel answers
```

Keep the machine awake and online until the runs finish.

## Secrets
- Keys, Terraform state, `.env`, tfvars and SSH keys never enter the repo; they're gitignored.
- Anything copied off a sandbox is scrubbed (`scripts/scrub.py`) before it reaches `runs/`.
- `scripts/secret_scan.py` checks exact key values, key formats, account IDs, ARNs, IP addresses, EC2 hostnames, emails and home paths. It runs as a pre-commit hook and over the full history before every push (`make push`). Extra local key files to check can be listed outside the repo in `~/.config/chaos-commerce/secret-files.txt`.
- Model keys reach a sandbox as a 0600 file that is read into the OpenCode process environment and deleted before the agent starts. Every artifact is scrubbed for the exact key value, because an agent could still read its own environment.
- Bedrock credentials never leave your machine. `scripts/bedrock_proxy.py` listens on 127.0.0.1 only, signs requests with your AWS CLI login, forwards only the allowed model's Converse calls, and logs no headers or bodies. `make pull` checks the results for your live AWS session keys and account ID as exact values.

## Notes from building it
- OpenCode 2.4.1's npm package needs its postinstall run explicitly when installed by cloud-init, and its key login needs an interactive terminal, so keys go in through the environment.
- `--format json` emits a step only when it finishes, so long model calls are silent. The watchdog therefore stops a run only after the agent has ended its turn and stayed idle.
- The conductor-python 2.0 SDK reads worker type hints at runtime. Don't use `from __future__ import annotations` in worker modules, and use `TaskInProgress(callback_after_seconds=...)` for long-running tasks.

## License
Copyright 2026 Orkes, Inc. Licensed under the [Apache License 2.0](LICENSE).
