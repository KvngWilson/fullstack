# Local TLS and ACME state

TLS and ACME state is runtime material, not repository source. The Compose configuration accepts `TLS_ASSETS_DIR` and `ACME_STATE_DIR` (defaults retain existing local paths). Provision these directories outside the checkout in deployed environments and restrict filesystem access. Do not place real key material in an environment example or Git patch.

After C02, run `bash scripts/untrack-local-tls.sh --apply` from the repository and commit the staged removals separately. This deliberately leaves local files intact. Inspect staged **names** with `git diff --cached --name-status`, not the full deletion diff. Do not share the deletion diff. Rotate any exposed TLS/ACME keys; untracking is not history erasure. Coordinate history remediation, revocation/reissuance and access review with repository administrators. Do not restore exposed keys for rollback.

Before starting Compose, provision `db_ssl.pem` and `db_ssl-key.pem` in the selected TLS directory. PostgreSQL requires appropriate ownership and restrictive private-key mode (normally 0600 owned by the container's database user, or root-owned 0640 with the database group). Provision the mail certificate/key expected by `nginx/mail/dovecot.conf` and `nginx/mail/main.cf`, and ACME-issued gateway certificates at the configured paths. Verify host mounts and container UID/GID before starting services. For a fresh clone, missing assets are an intentional provisioning prerequisite, not a reason to disable TLS. The development-only server Compose stack can be used independently without these root-stack TLS mounts.

Production TLS, client trust, mail identities and key rotation must be verified in staging; the configuration changes do not issue or rotate certificates automatically.
