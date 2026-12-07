# Telemetry and monitoring

Prometheus, Grafana and Redis Exporter are configured in the root [Compose stack](../docker-compose.yml), not a separate monitoring Compose file. Start the root stack after [TLS provisioning](../docs/TLS-STATE.md) and application setup. Local endpoints (verify actual port mappings): Prometheus 19091, Grafana 3300, Redis Exporter 19121. Keep these endpoints private and replace development credentials before deployment.

- [Prometheus configuration](monitoring/prometheus.yml)
- [Alert rules](monitoring/rules.yml)
- [Grafana provisioning](monitoring/grafana/)
- [Runtime instrumentation](../server/infrastructure/observability/)

The retired `deploy-monitoring.sh` referenced Kubernetes monitoring manifests absent from this archive. Kubernetes monitoring needs a separate validated implementation; recover historical commands from Git if needed.

Use the configured Prometheus targets and rules to investigate errors and latency; use Grafana for visualization and application logs/request correlation for tracing. Do not expose monitoring ports publicly. Previous detailed examples and historical notes are available in Git history.
