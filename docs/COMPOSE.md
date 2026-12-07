# Compose topology

The root `docker-compose.yml` is the full application deployment (gateway, mail stack, monitoring, API and worker). The isolated `server/docker-compose.yml` is for backend development, including MailHog; `server/docker-compose.test.yml` provides separate test infrastructure and service names. Do not start these stacks simultaneously without checking port conflicts. Keep the distinct files for now: merging them into overrides without live Compose tests risks changing volume and network semantics.

For isolated backend development, from the root:

```bash
docker compose -f server/docker-compose.yml up -d postgres redis rabbitmq mailhog
docker compose -f server/docker-compose.yml run --rm api npm run migrate:initial
docker compose -f server/docker-compose.yml run --rm api npm run migrate
docker compose -f server/docker-compose.yml up -d api worker
```

Use `migrate:initial` only for a fresh database; review existing schema and migration history before upgrading. No obsolete schema or destructive seed SQL is mounted into PostgreSQL initialization. For test setup use the canonical `npm run test:db:prepare` with disposable database settings. Root TLS prerequisites are described in [TLS-STATE.md](TLS-STATE.md).
