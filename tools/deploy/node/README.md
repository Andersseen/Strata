# Persistent Node deployment templates

Templates for running a Strata application on Nitro `node-server` as a long-lived service. The guide that
explains them is [Deploying on Node](../../../docs/DEPLOYMENT-NODE.md).

| File                  | Purpose                                                                              |
| --------------------- | ------------------------------------------------------------------------------------ |
| `release.ts`          | install an immutable release, activate it, roll back, verify, show status            |
| `strata-node.service` | systemd unit: runs `current/server/index.mjs`, restarts on failure, stops on SIGTERM |
| `Caddyfile`           | TLS, retained `/assets/*`, everything else to the application                        |
| `nginx.conf`          | the same routing for nginx                                                           |
| `app.env.example`     | the operator-owned environment file (`PORT`, public origin, application secrets)     |

`pnpm test:persistent-node` rehearses this layout against the frozen published release candidate.
