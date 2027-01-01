# Intelligent Capacity Management

Implemented in `src/lib/server/ops/capacity.ts` (`GET /api/v1/ops/capacity`).

## Historical Measurement Approach

Instead of arbitrary guesswork, `capacity.ts` persists real host and runtime measurements into `telebey_capacity_samples`:
- CPU load percentage (`os.loadavg()` normalized by CPU core count)
- Host RAM usage % & `telebey-core` resident memory (RSS MB)
- Persistent disk utilization % (`statfsSync`)
- Database file growth (`dbSizeBytes`, projected 7-day and 30-day footprint)
- HTTP request throughput, average latency, async queue depth, and telecom provider errors

## Scaling Thresholds & Recommendations

| Measured Trend | Automated Recommendation | Permission Level |
| --- | --- | --- |
| Disk ≥ 80% (or ≥ 90% urgent) | Verify off-host S3/R2 backup sync; expand persistent EBS volume | `LEVEL_3_HUMAN_APPROVAL` |
| Host RAM ≥ 85% or RSS ≥ 768 MB | Raise container memory limits; inspect heap & cache ceiling | `LEVEL_3_HUMAN_APPROVAL` |
| Sustained CPU ≥ 75% | Migrate primary DB to PostgreSQL 16 + PgBouncer and add stateless core replica | `LEVEL_3_HUMAN_APPROVAL` |
| Avg latency ≥ 300 ms | Enable shared Valkey/Redis cache for hot read routes | `LEVEL_2_CONTROLLED` / `LEVEL_3` |
