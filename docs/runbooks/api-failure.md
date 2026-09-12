# Runbook: API Server Failure & Degradation

## 1. Symptoms & Alerts
- Alert: `High5xxErrorRate` (> 1% of total requests over 5 minutes)
- Alert: `P99LatencyBreach` (> 500ms over 3 minutes)
- Alert: `PodCrashLooping` or `ServiceUnavailable503`
- `/health/live` returning 500 or failing to respond

## 2. Immediate Triage & Diagnostics
1. **Check Live Health Probes**:
   ```bash
   curl -I https://api.w1.com/health/live
   curl -I https://api.w1.com/health/ready
   ```
2. **Inspect Container & Pod Status**:
   ```bash
   kubectl get pods -n production -l app=w1-api
   kubectl describe pod <failing-pod-name> -n production
   ```
3. **Query Structured Logs**:
   ```bash
   # Tail last 100 errors with correlation IDs
   kubectl logs -n production -l app=w1-api --tail=100 | grep -E '"Level":"(Error|Fatal)"'
   ```

## 3. Escalation & Mitigation Procedures
1. **Enable Maintenance Mode** (if system is throwing cascading errors or state is corrupting):
   - Update config: `MaintenanceModeOptions__Enabled=true`
   - Non-admin write operations will immediately return 503 while preserving read traffic.
2. **Horizontal Pod Autoscaling (HPA)**:
   ```bash
   # Manually scale out replicas during load spike
   kubectl scale deployment w1-api -n production --replicas=12
   ```
3. **Rolling Restart**:
   ```bash
   kubectl rollout restart deployment w1-api -n production
   kubectl rollout status deployment w1-api -n production
   ```
4. **Rollback Bad Release**:
   ```bash
   kubectl rollout undo deployment w1-api -n production
   ```

## 4. Post-Incident Review
- Verify Prometheus metrics: `http_requests_total`, `http_request_duration_seconds`.
- Check OpenTelemetry traces via `W1Metrics.ActivitySource` for slow database or external HTTP dependencies.
