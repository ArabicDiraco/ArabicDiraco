using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using W1.Application.Interfaces;
using W1.Domain.Entities;
using W1.Domain.Enums;

namespace W1.Infrastructure.Services;

public class MediaProcessingJobService : IMediaProcessingJobService
{
    private readonly IApplicationDbContext _db;
    private readonly ILogger<MediaProcessingJobService> _logger;

    public MediaProcessingJobService(
        IApplicationDbContext db,
        ILogger<MediaProcessingJobService> logger)
    {
        _db = db;
        _logger = logger;
    }

    public async Task<MediaProcessingJob> CreateJobAsync(Guid mediaId, JobType jobType, CancellationToken ct = default)
    {
        var job = new MediaProcessingJob
        {
            MediaId = mediaId,
            JobType = jobType,
            Status = JobStatus.QUEUED,
            Attempts = 0,
            MaxAttempts = 3,
            Progress = 0,
            CreatedAtUtc = DateTime.UtcNow
        };

        _db.MediaProcessingJobs.Add(job);
        await _db.SaveChangesAsync(ct);

        _logger.LogInformation("Created media processing job {JobId} for media {MediaId} (Type={JobType})",
            job.Id, mediaId, jobType);

        return job;
    }

    public async Task<MediaProcessingJob?> ClaimNextJobAsync(string workerId, CancellationToken ct = default)
    {
        var lockTimeoutUtc = DateTime.UtcNow.AddMinutes(-15);

        // Find candidate job: queued or expired processing lock
        var candidate = await _db.MediaProcessingJobs
            .Where(j => j.Status == JobStatus.QUEUED ||
                       (j.Status == JobStatus.PROCESSING && j.LockedAtUtc < lockTimeoutUtc))
            .OrderBy(j => j.CreatedAtUtc)
            .FirstOrDefaultAsync(ct);

        if (candidate == null)
            return null;

        // Atomic lock transition
        candidate.Status = JobStatus.PROCESSING;
        candidate.LockedBy = workerId;
        candidate.LockedAtUtc = DateTime.UtcNow;
        candidate.StartedAtUtc ??= DateTime.UtcNow;
        candidate.UpdatedAtUtc = DateTime.UtcNow;

        try
        {
            await _db.SaveChangesAsync(ct);
            _logger.LogInformation("Worker {WorkerId} claimed job {JobId} for media {MediaId}",
                workerId, candidate.Id, candidate.MediaId);
            return candidate;
        }
        catch (DbUpdateConcurrencyException)
        {
            // Another worker claimed this job simultaneously
            _logger.LogWarning("Concurrency conflict while claiming job {JobId}; worker {WorkerId} yielded.",
                candidate.Id, workerId);
            return null;
        }
    }

    public async Task UpdateProgressAsync(Guid jobId, int progress, CancellationToken ct = default)
    {
        var job = await _db.MediaProcessingJobs.FirstOrDefaultAsync(j => j.Id == jobId, ct);
        if (job != null)
        {
            job.Progress = Math.Clamp(progress, 0, 100);
            job.UpdatedAtUtc = DateTime.UtcNow;

            var media = await _db.Media.FirstOrDefaultAsync(m => m.Id == job.MediaId, ct);
            if (media != null)
            {
                media.ProcessingProgress = job.Progress;
                media.UpdatedAtUtc = DateTime.UtcNow;
            }

            await _db.SaveChangesAsync(ct);
        }
    }

    public async Task CompleteJobAsync(Guid jobId, CancellationToken ct = default)
    {
        var job = await _db.MediaProcessingJobs.FirstOrDefaultAsync(j => j.Id == jobId, ct);
        if (job != null)
        {
            job.Status = JobStatus.COMPLETED;
            job.Progress = 100;
            job.CompletedAtUtc = DateTime.UtcNow;
            job.UpdatedAtUtc = DateTime.UtcNow;
            job.LockedBy = null;
            job.LockedAtUtc = null;

            var media = await _db.Media.FirstOrDefaultAsync(m => m.Id == job.MediaId, ct);
            if (media != null)
            {
                media.Status = MediaStatus.Ready;
                media.ProcessingProgress = 100;
                media.ProcessingError = null;
                media.UpdatedAtUtc = DateTime.UtcNow;
            }

            await _db.SaveChangesAsync(ct);
            _logger.LogInformation("Job {JobId} marked COMPLETED for media {MediaId}", jobId, job.MediaId);
        }
    }

    public async Task FailJobAsync(Guid jobId, Exception ex, bool isPermanent, CancellationToken ct = default)
    {
        var job = await _db.MediaProcessingJobs.FirstOrDefaultAsync(j => j.Id == jobId, ct);
        if (job == null) return;

        job.Attempts++;
        job.UpdatedAtUtc = DateTime.UtcNow;

        if (isPermanent || job.Attempts >= job.MaxAttempts)
        {
            job.Status = JobStatus.FAILED;
            job.ErrorCode = isPermanent ? "PERMANENT_VALIDATION_ERROR" : "MAX_ATTEMPTS_EXCEEDED";
            job.ErrorMessage = ex.Message;
            job.LockedBy = null;
            job.LockedAtUtc = null;

            var media = await _db.Media.FirstOrDefaultAsync(m => m.Id == job.MediaId, ct);
            if (media != null)
            {
                media.Status = MediaStatus.Failed;
                media.ProcessingError = ex.Message;
                media.UpdatedAtUtc = DateTime.UtcNow;
            }

            _logger.LogError(ex, "Job {JobId} permanently FAILED after {Attempts}/{MaxAttempts} attempts: {Message}",
                jobId, job.Attempts, job.MaxAttempts, ex.Message);
        }
        else
        {
            // Transient error: release lock and requeue with backoff
            job.Status = JobStatus.QUEUED;
            job.LockedBy = null;
            job.LockedAtUtc = null;
            job.ErrorMessage = $"Transient failure (Attempt {job.Attempts}/{job.MaxAttempts}): {ex.Message}";

            _logger.LogWarning(ex, "Job {JobId} transient failure on attempt {Attempts}. Requeued for retry.",
                jobId, job.Attempts);
        }

        await _db.SaveChangesAsync(ct);
    }

    public async Task CancelJobAsync(Guid jobId, CancellationToken ct = default)
    {
        var job = await _db.MediaProcessingJobs.FirstOrDefaultAsync(j => j.Id == jobId, ct);
        if (job != null)
        {
            job.Status = JobStatus.CANCELLED;
            job.ErrorMessage = "Cancelled by administrator.";
            job.LockedBy = null;
            job.LockedAtUtc = null;
            job.UpdatedAtUtc = DateTime.UtcNow;

            await _db.SaveChangesAsync(ct);
            _logger.LogInformation("Job {JobId} marked CANCELLED", jobId);
        }
    }
}
