using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Events;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>
/// Moves transfers through their state machine: monitoring, the business's own approval rule, execution in the
/// sub-ledger, payment-rail results and returns. Works on tracked entities inside the caller's unit of work and never
/// saves: the caller saves the transfer, its postings, holds, cases, audit entries and events together.
/// </summary>
public sealed class BankTransferEngine
{
    private readonly IApplicationDbContext _db;
    private readonly BankLedger _ledger;
    private readonly CmsAccessService _access;
    private readonly BankingOptions _options;
    private readonly IFxRateProvider _fx;
    private readonly IPaymentRailProvider _rail;

    public BankTransferEngine(IApplicationDbContext db, BankLedger ledger, CmsAccessService access, IOptions<BankingOptions> options,
        IFxRateProvider fx, IPaymentRailProvider rail)
    {
        _db = db;
        _ledger = ledger;
        _access = access;
        _options = options.Value;
        _fx = fx;
        _rail = rail;
    }

    // ---------------------------------------------------------------- State changes

    public void Move(BankTransfer transfer, string to, string? reason, string actorType)
    {
        if (!BankTransferStates.CanMove(transfer.Status, to))
            throw CmsException.Conflict("TRANSFER_STATE", $"A transfer can't go from {transfer.Status} to {to}.");
        var from = transfer.Status;
        transfer.Status = to;
        transfer.StatusReason = reason is null ? null : CmsText.Truncate(reason, 500);
        transfer.Version = Guid.NewGuid();
        if (to is BankTransferStates.Completed) transfer.CompletedAtUtc = DateTime.UtcNow;
        _db.BankTransferEvents.Add(new BankTransferEvent
        {
            TransferId = transfer.Id, FromStatus = from, ToStatus = to, Reason = transfer.StatusReason,
            ActorUserId = _access.Context.UserId, ActorType = actorType
        });
        PlatformEvents.Stage(_db, "banking.transfer.status_changed", 2, new
        {
            transferId = transfer.Id, reference = transfer.Reference, customerId = transfer.CustomerId, type = transfer.Type,
            fromStatus = from, toStatus = to, amountMinor = transfer.AmountMinor, currency = transfer.Currency
        }, _access.Context, correlationId: $"transfer:{transfer.Id}", idempotencyKey: $"transfer:{transfer.Id}:{to}");
    }

    /// <summary>
    /// Takes a transfer as far as it can go: monitoring (only once, when it is new), then the business's dual-approval
    /// rule, then execution. Stops at the first step that needs a person.
    /// </summary>
    public async Task AdvanceAsync(BankTransfer transfer, BankCustomer customer, string actorType, CancellationToken ct)
    {
        if (transfer.Status == BankTransferStates.Created)
        {
            var alerts = await MonitorAsync(transfer, customer, ct);
            if (alerts.Count > 0)
            {
                var c = OpenCase(customer.Id, BankCaseTypes.Monitoring, BankTransactionMonitor.HighestSeverity(alerts),
                    string.Join(" ", alerts.Select(a => a.Description)), new { rules = alerts }, transfer.Id);
                transfer.ComplianceCaseId = c.Id;
                Move(transfer, BankTransferStates.ComplianceReview, "Held for a compliance review.", actorType);
                Notify(customer.Id, null, "transfer.review", "Payment under review",
                    $"Payment {transfer.Reference} is being reviewed. The money stays reserved on your account.", $"/transfers/{transfer.Id}");
                return;
            }
        }
        if (transfer.Status is BankTransferStates.Created or BankTransferStates.ComplianceReview && NeedsSecondApproval(customer, transfer))
        {
            Move(transfer, BankTransferStates.PendingApproval, "Waiting for a second authorised user.", actorType);
            return;
        }
        await ExecuteAsync(transfer, customer, actorType, ct);
    }

    public bool NeedsSecondApproval(BankCustomer customer, BankTransfer transfer) =>
        customer.Type == BankCustomerTypes.Business && customer.DualApprovalThresholdMinor is { } threshold &&
        transfer.Type != BankTransferTypes.Fx && transfer.AmountMinor >= threshold && transfer.ApprovedByUserId is null;

    private async Task<List<BankMonitoringAlert>> MonitorAsync(BankTransfer transfer, BankCustomer customer, CancellationToken ct)
    {
        var rate = (await _fx.GetRateAsync(transfer.Currency, _options.ReportingCurrency, ct)).Rate;
        var amount = BankMoney.Convert(transfer.AmountMinor, transfer.Currency, rate, _options.ReportingCurrency);
        var reportingAmount = decimal.Parse(BankMoney.Format(amount, _options.ReportingCurrency), System.Globalization.CultureInfo.InvariantCulture);
        var since = DateTime.UtcNow.AddHours(-1);
        var recent = await _db.BankTransfers.AsNoTracking().CountAsync(t => t.CustomerId == customer.Id && t.Type != BankTransferTypes.Fx &&
            t.CreatedAtUtc >= since && t.Id != transfer.Id, ct);
        BankBeneficiary? beneficiary = transfer.BeneficiaryId is { } id ? await _db.BankBeneficiaries.AsNoTracking().FirstOrDefaultAsync(b => b.Id == id, ct) : null;
        var input = new BankMonitoringInput(transfer.Type, reportingAmount, transfer.Type == BankTransferTypes.Fx ? 0 : recent,
            customer.RiskRating, beneficiary?.ScreeningStatus, beneficiary?.CreatedAtUtc, beneficiary?.CountryCode, DateTime.UtcNow);
        return BankTransactionMonitor.Evaluate(input, _options).ToList();
    }

    /// <summary>Moves the money (internal, FX) or hands the payment to the rail (external).</summary>
    public async Task ExecuteAsync(BankTransfer transfer, BankCustomer customer, string actorType, CancellationToken ct)
    {
        var from = await AccountAsync(transfer.FromAccountId, ct);
        var hold = await HoldAsync(transfer, ct);
        switch (transfer.Type)
        {
            case BankTransferTypes.Internal:
            {
                var to = await AccountAsync(transfer.ToAccountId!.Value, ct);
                var tx = await _ledger.Post(BankTransactionKinds.Transfer, $"Transfer {transfer.Reference}", $"transfer:{transfer.Id}",
                    new[]
                    {
                        new BankPostingLine(from, -transfer.AmountMinor, transfer.Description ?? $"To {to.Number}"),
                        new BankPostingLine(to, transfer.AmountMinor, transfer.Description ?? $"From {from.Number}")
                    }, _access.Context.UserId, ct, transferId: transfer.Id, capture: hold is null ? null : new[] { hold });
                transfer.TransactionId = tx.Id;
                Move(transfer, BankTransferStates.Completed, null, actorType);
                StagePosted(tx);
                if (to.CustomerId is { } receiver && receiver != customer.Id)
                    Notify(receiver, null, "transfer.received", "Money received",
                        $"{BankMoney.Format(transfer.AmountMinor, transfer.Currency)} {transfer.Currency} arrived on {to.Number}.", "/activity");
                Notify(customer.Id, null, "transfer.completed", "Payment sent",
                    $"{BankMoney.Format(transfer.AmountMinor, transfer.Currency)} {transfer.Currency} sent ({transfer.Reference}).", $"/transfers/{transfer.Id}");
                break;
            }
            case BankTransferTypes.Fx:
            {
                var to = await AccountAsync(transfer.ToAccountId!.Value, ct);
                var sellPosition = await _ledger.SystemAccountAsync(BankSystemAccounts.FxPosition, from.Currency, ct);
                var buyPosition = await _ledger.SystemAccountAsync(BankSystemAccounts.FxPosition, to.Currency, ct);
                var tx = await _ledger.Post(BankTransactionKinds.Fx, $"Exchange {transfer.Reference}", $"transfer:{transfer.Id}",
                    new[]
                    {
                        new BankPostingLine(from, -transfer.AmountMinor, $"Exchange to {to.Currency}"),
                        new BankPostingLine(sellPosition, transfer.AmountMinor),
                        new BankPostingLine(buyPosition, -transfer.CreditAmountMinor),
                        new BankPostingLine(to, transfer.CreditAmountMinor, $"Exchange from {from.Currency}")
                    }, _access.Context.UserId, ct, transferId: transfer.Id, capture: hold is null ? null : new[] { hold });
                transfer.TransactionId = tx.Id;
                Move(transfer, BankTransferStates.Completed, null, actorType);
                StagePosted(tx);
                Notify(customer.Id, null, "transfer.completed", "Exchange completed",
                    $"{BankMoney.Format(transfer.AmountMinor, transfer.Currency)} {transfer.Currency} → {BankMoney.Format(transfer.CreditAmountMinor, transfer.CreditCurrency)} {transfer.CreditCurrency}.",
                    $"/transfers/{transfer.Id}");
                break;
            }
            case BankTransferTypes.External:
            {
                var beneficiary = await _db.BankBeneficiaries.AsNoTracking().FirstAsync(b => b.Id == transfer.BeneficiaryId, ct);
                var submission = await _rail.SubmitAsync(new RailPayment(transfer.Reference, beneficiary.Iban!, beneficiary.Bic,
                    beneficiary.Name, transfer.AmountMinor, transfer.Currency), ct);
                transfer.Rail = submission.Rail;
                transfer.ProviderReference = submission.ProviderReference;
                Move(transfer, BankTransferStates.Processing, $"Sent to {submission.Rail}.", actorType);
                break;
            }
            case BankTransferTypes.Crypto:
            {
                // Sandbox network: the send is broadcast and confirmed at once, with a made-up transaction hash.
                transfer.Rail = $"{transfer.CryptoNetwork}-sandbox";
                transfer.ProviderReference = BankCrypto.SandboxTxHash(transfer.CryptoNetwork!);
                Move(transfer, BankTransferStates.Processing, $"Broadcast on {transfer.CryptoNetwork} (sandbox).", actorType);
                await CompleteCryptoAsync(transfer, ct);
                break;
            }
            default:
                throw new InvalidOperationException($"Unknown transfer type {transfer.Type}.");
        }
    }

    /// <summary>The rail settled an external payment: the money and fee leave the customer's account.</summary>
    public async Task CompleteExternalAsync(BankTransfer transfer, CancellationToken ct)
    {
        var from = await AccountAsync(transfer.FromAccountId, ct);
        var hold = await HoldAsync(transfer, ct);
        var settlement = await _ledger.SystemAccountAsync(BankSystemAccounts.Settlement, transfer.Currency, ct);
        var lines = new List<BankPostingLine>
        {
            new(from, -transfer.AmountMinor, $"Payment {transfer.Reference}"),
            new(settlement, transfer.AmountMinor)
        };
        if (transfer.FeeMinor > 0)
        {
            lines.Add(new BankPostingLine(from, -transfer.FeeMinor, $"Fee for {transfer.Reference}"));
            lines.Add(new BankPostingLine(await _ledger.SystemAccountAsync(BankSystemAccounts.Fees, transfer.Currency, ct), transfer.FeeMinor));
        }
        var tx = await _ledger.Post(BankTransactionKinds.ExternalOut, $"External payment {transfer.Reference}", $"transfer:{transfer.Id}",
            lines, _access.Context.UserId, ct, transferId: transfer.Id, capture: hold is null ? null : new[] { hold });
        transfer.TransactionId = tx.Id;
        Move(transfer, BankTransferStates.Completed, "Settled by the payment rail.", "provider");
        StagePosted(tx);
        Notify(transfer.CustomerId, null, "transfer.completed", "Payment sent",
            $"{BankMoney.Format(transfer.AmountMinor, transfer.Currency)} {transfer.Currency} left your account ({transfer.Reference}).", $"/transfers/{transfer.Id}");
    }

    /// <summary>The network confirmed a crypto send: the amount and network fee leave the customer's account.</summary>
    public async Task CompleteCryptoAsync(BankTransfer transfer, CancellationToken ct)
    {
        var from = await AccountAsync(transfer.FromAccountId, ct);
        var hold = await HoldAsync(transfer, ct);
        var settlement = await _ledger.SystemAccountAsync(BankSystemAccounts.Settlement, transfer.Currency, ct);
        var lines = new List<BankPostingLine>
        {
            new(from, -transfer.AmountMinor, $"Sent to {Short(transfer.CryptoAddress)}"),
            new(settlement, transfer.AmountMinor)
        };
        if (transfer.FeeMinor > 0)
        {
            lines.Add(new BankPostingLine(from, -transfer.FeeMinor, $"Network fee for {transfer.Reference}"));
            lines.Add(new BankPostingLine(await _ledger.SystemAccountAsync(BankSystemAccounts.Fees, transfer.Currency, ct), transfer.FeeMinor));
        }
        var tx = await _ledger.Post(BankTransactionKinds.CryptoOut, $"Crypto send {transfer.Reference}", $"transfer:{transfer.Id}",
            lines, _access.Context.UserId, ct, transferId: transfer.Id, capture: hold is null ? null : new[] { hold });
        transfer.TransactionId = tx.Id;
        Move(transfer, BankTransferStates.Completed, "Confirmed on the network (sandbox).", "provider");
        StagePosted(tx);
        Notify(transfer.CustomerId, null, "transfer.completed", "Crypto sent",
            $"{BankMoney.Format(transfer.AmountMinor, transfer.Currency)} {transfer.Currency} sent to {Short(transfer.CryptoAddress)} ({transfer.Reference}).", $"/transfers/{transfer.Id}");
    }

    private static string Short(string? address) =>
        address is null ? "" : address.Length <= 14 ? address : $"{address[..8]}…{address[^6..]}";

    /// <summary>The transfer ends without moving money: the reserved amount is released.</summary>
    public async Task EndWithoutMoneyAsync(BankTransfer transfer, string status, string reason, string actorType, CancellationToken ct)
    {
        var hold = await HoldAsync(transfer, ct);
        if (hold is not null) BankLedger.Release(hold, await AccountAsync(hold.AccountId, ct));
        Move(transfer, status, reason, actorType);
        Notify(transfer.CustomerId, null, $"transfer.{status}", status switch
        {
            BankTransferStates.Rejected => "Payment declined",
            BankTransferStates.Cancelled => "Payment cancelled",
            _ => "Payment failed"
        }, $"Payment {transfer.Reference}: {reason} The reserved money is available again.", $"/transfers/{transfer.Id}");
    }

    /// <summary>The receiving bank sent a completed external payment back: a compensating transaction returns the amount.</summary>
    public async Task ReturnExternalAsync(BankTransfer transfer, string reason, CancellationToken ct)
    {
        var from = await AccountAsync(transfer.FromAccountId, ct);
        var settlement = await _ledger.SystemAccountAsync(BankSystemAccounts.Settlement, transfer.Currency, ct);
        var tx = await _ledger.Post(BankTransactionKinds.ExternalReturn, $"Return of {transfer.Reference}", $"transfer:{transfer.Id}:return",
            new[]
            {
                new BankPostingLine(settlement, -transfer.AmountMinor),
                new BankPostingLine(from, transfer.AmountMinor, $"Returned: {transfer.Reference}")
            }, _access.Context.UserId, ct, transferId: transfer.Id, reversalOfId: transfer.TransactionId);
        Move(transfer, BankTransferStates.Returned, reason, "provider");
        StagePosted(tx);
        Notify(transfer.CustomerId, null, "transfer.returned", "Payment returned",
            $"Payment {transfer.Reference} came back: {reason} The amount is on your account again; the fee isn't refunded.", $"/transfers/{transfer.Id}");
    }

    // ---------------------------------------------------------------- Helpers shared with the services

    public BankComplianceCase OpenCase(Guid customerId, string type, string severity, string reason, object? evidence, Guid? transferId = null,
        string? provider = null, string? providerReference = null)
    {
        var c = new BankComplianceCase
        {
            Reference = BankIdentifiers.Reference("CASE", 8), CustomerId = customerId, TransferId = transferId, Type = type, Severity = severity,
            Reason = CmsText.Truncate(reason, 1000), EvidenceJson = evidence is null ? null : JsonSerializer.Serialize(evidence, CmsJson.Options),
            Provider = provider, ProviderReference = providerReference, Status = BankCaseStatuses.Open
        };
        _db.BankComplianceCases.Add(c);
        PlatformEvents.Stage(_db, "banking.compliance.case_opened", 1, new
        {
            caseId = c.Id, reference = c.Reference, customerId, type, severity, transferId
        }, _access.Context, correlationId: transferId is null ? $"customer:{customerId}" : $"transfer:{transferId}", idempotencyKey: $"case:{c.Id}");
        return c;
    }

    public void Notify(Guid customerId, Guid? userId, string type, string title, string body, string? link)
    {
        _db.BankNotifications.Add(new BankNotification
        {
            CustomerId = customerId, UserId = userId, Type = type, Title = CmsText.Truncate(title, 120), Body = CmsText.Truncate(body, 500), Link = link
        });
    }

    public void StagePosted(BankTransaction tx)
    {
        PlatformEvents.Stage(_db, "banking.transaction.posted", 2, new
        {
            transactionId = tx.Id, reference = tx.Reference, kind = tx.Kind, transferId = tx.TransferId, cardId = tx.CardId,
            reversalOfId = tx.ReversalOfId, postingCount = tx.Postings.Count,
            currencies = tx.Postings.Select(p => p.Currency).Distinct().OrderBy(c => c).ToArray()
        }, _access.Context, correlationId: tx.TransferId is { } t ? $"transfer:{t}" : null, idempotencyKey: $"bank-tx:{tx.Id}");
    }

    private async Task<BankAccount> AccountAsync(Guid id, CancellationToken ct) =>
        _db.BankAccounts.Local.FirstOrDefault(a => a.Id == id) ?? await _db.BankAccounts.FirstAsync(a => a.Id == id, ct);

    private async Task<BankHold?> HoldAsync(BankTransfer transfer, CancellationToken ct) =>
        _db.BankHolds.Local.FirstOrDefault(h => h.TransferId == transfer.Id && h.Status == BankHoldStatuses.Active)
        ?? await _db.BankHolds.FirstOrDefaultAsync(h => h.TransferId == transfer.Id && h.Status == BankHoldStatuses.Active, ct);
}
