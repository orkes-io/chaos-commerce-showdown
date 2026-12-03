---
description: Start every agent run (or the pilot) as a chaos_runs workflow
argument-hint: "[pilot]"
---
Start the runs. If the argument is `pilot`, run `make pilot` (10-minute cap). Otherwise confirm with the user that `prereg-v1` is tagged (`git tag -l prereg-v1`), then run `make run`.

For Amazon Ergo (Bedrock) sandboxes, first check that `make proxy` and `make bedrock-tunnels` are running on the user's machine and that the AWS CLI is logged in. The runs wait in `chaos_prepare` until each sandbox's tunnel answers. The machine must stay awake and online until the runs finish.

Report the workflow ID that comes back and how to watch it (`make status`, or `make tunnel` for the Conductor UI at http://localhost:8080).
