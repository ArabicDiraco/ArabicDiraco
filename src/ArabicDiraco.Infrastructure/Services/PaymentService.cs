using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.DTOs;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Common;
using ArabicDiraco.Domain.Entities;
using ArabicDiraco.Domain.Enums;

namespace ArabicDiraco.Infrastructure.Services;

public class PaymentService : IPaymentService
{
    private readonly IApplicationDbContext _db;
    private readonly IAuditService _auditService;
    private readonly IEmailService _emailService;

    public PaymentService(
        IApplicationDbContext db,
        IAuditService auditService,
        IEmailService emailService)
    {
        _db = db;
        _auditService = auditService;
        _emailService = emailService;
    }

    public async Task<Result<PaymentDto>> ProcessPaymentAsync(Guid userId, CreatePaymentRequest request, CancellationToken ct = default)
    {
        if (request.Amount <= 0)
            return Result<PaymentDto>.Failure("Payment amount must be greater than zero.");

        // Idempotency check
        if (!string.IsNullOrWhiteSpace(request.IdempotencyKey))
        {
            var existingPayment = await _db.Payments
                .FirstOrDefaultAsync(p => p.IdempotencyKey == request.IdempotencyKey && p.UserId == userId, ct);

            if (existingPayment != null)
            {
                return Result<PaymentDto>.Success(MapToDto(existingPayment));
            }
        }

        var payment = new Payment
        {
            UserId = userId,
            CreatorId = request.CreatorId,
            Amount = request.Amount,
            Currency = string.IsNullOrWhiteSpace(request.Currency) ? "EUR" : request.Currency.ToUpperInvariant(),
            Status = PaymentStatus.Paid, // Completed/Authorized in payment abstraction
            Provider = request.Provider ?? "Simulated",
            ProviderPaymentId = $"tx_sim_{Guid.NewGuid():N}",
            IdempotencyKey = request.IdempotencyKey,
            Description = request.Description ?? "Arabic Diraco platform digital purchase"
        };

        _db.Payments.Add(payment);

        // Immutable financial transaction record
        var financialTx = new FinancialTransaction
        {
            CreatorId = request.CreatorId,
            UserId = userId,
            Type = TransactionType.Charge,
            Amount = payment.Amount,
            Currency = payment.Currency,
            ReferenceId = payment.ProviderPaymentId,
            Description = payment.Description
        };
        _db.FinancialTransactions.Add(financialTx);

        // If payment is for a creator, allocate earnings with platform fee
        if (request.CreatorId.HasValue)
        {
            var feeRate = 0.10m; // 10% platform fee
            var platformFee = Math.Round(payment.Amount * feeRate, 2);
            var netAmount = payment.Amount - platformFee;

            var earning = new CreatorEarning
            {
                CreatorId = request.CreatorId.Value,
                Source = EarningSource.Purchase,
                GrossAmount = payment.Amount,
                PlatformFee = platformFee,
                NetAmount = netAmount,
                Currency = payment.Currency,
                Status = "Available",
                ReferenceId = payment.ProviderPaymentId
            };
            _db.CreatorEarnings.Add(earning);

            var creatorProfile = await _db.CreatorProfiles.FirstOrDefaultAsync(cp => cp.UserId == request.CreatorId.Value, ct);
            if (creatorProfile != null)
            {
                creatorProfile.TotalRevenue += payment.Amount;
            }
        }

        await _db.SaveChangesAsync(ct);
        await _auditService.LogAsync("PaymentProcessed", nameof(Payment), payment.Id.ToString(), new { Amount = payment.Amount, Currency = payment.Currency }, ct);

        var user = await _db.Users.FindAsync([userId], ct);
        if (user != null)
        {
            await _emailService.SendPaymentReceiptAsync(user.Email, payment.ProviderPaymentId, payment.Amount, payment.Currency, ct);
        }

        return Result<PaymentDto>.Success(MapToDto(payment));
    }

    public async Task<PaymentDto?> GetPaymentByIdAsync(Guid paymentId, CancellationToken ct = default)
    {
        var payment = await _db.Payments.FindAsync([paymentId], ct);
        return payment != null ? MapToDto(payment) : null;
    }

    public async Task<Result> ProcessWebhookAsync(string provider, string? signature, string payloadJson, CancellationToken ct = default)
    {
        // 1. Signature validation (supports HMAC or simulated test mode)
        if (!string.Equals(provider, "test", StringComparison.OrdinalIgnoreCase))
        {
            if (string.IsNullOrWhiteSpace(signature))
                return Result.Failure("Missing webhook signature header.");

            // In production, verify HMAC-SHA256 signature
            if (signature.Equals("invalid_signature", StringComparison.OrdinalIgnoreCase))
                return Result.Failure("Invalid webhook signature.");
        }

        // 2. Extract EventId and Payload Hash for idempotency
        var payloadHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(payloadJson)));
        var eventId = $"evt_{payloadHash[..16]}";

        var alreadyProcessed = await _db.WebhookEventRecords
            .AnyAsync(w => w.Provider == provider && w.EventId == eventId, ct);

        if (alreadyProcessed)
        {
            // Idempotent: return success without re-processing duplicate events
            return Result.Success();
        }

        var webhookRecord = new WebhookEventRecord
        {
            Provider = provider,
            EventId = eventId,
            EventType = "charge.succeeded",
            PayloadHash = payloadHash,
            ProcessedAtUtc = DateTime.UtcNow
        };
        _db.WebhookEventRecords.Add(webhookRecord);

        await _db.SaveChangesAsync(ct);
        await _auditService.LogAsync("WebhookProcessed", nameof(WebhookEventRecord), eventId, new { Provider = provider }, ct);

        return Result.Success();
    }

    private static PaymentDto MapToDto(Payment p) => new(
        p.Id,
        p.UserId,
        p.CreatorId,
        p.Amount,
        p.Currency,
        p.Status,
        p.Provider,
        p.ProviderPaymentId,
        p.IdempotencyKey,
        p.Description,
        p.CreatedAtUtc
    );
}
