using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

public sealed partial class BankingService
{
    /// <summary>
    /// Crypto never leaves through a plain transfer: it goes out only as an approved withdrawal (whitelisted address
    /// after its waiting time, questionnaire, security code and risk check; see <see cref="BankSecurityService"/>).
    /// </summary>
    private static void RefuseDirectCrypto(BankTransferInput input)
    {
        if (string.Equals(input.Type?.Trim(), BankTransferTypes.Crypto, StringComparison.OrdinalIgnoreCase))
            throw CmsException.Conflict("WITHDRAWAL_REQUIRED",
                "Crypto is sent as a withdrawal: add the address to your whitelist, wait until it is active, then send from Withdrawals.");
    }

    /// <summary>
    /// Books an approved crypto withdrawal as a crypto transfer (hold, monitoring, network). Runs inside the caller's
    /// <see cref="BankLedger.AtomicAsync{T}"/>; only <see cref="BankSecurityService"/> calls it, after every check passed.
    /// </summary>
    internal async Task<BankTransfer> PostApprovedWithdrawalAsync(BankCryptoWithdrawal w, BankCustomer customer, string actorType, CancellationToken ct)
    {
        if (w.Status != BankWithdrawalStates.Approved) throw new InvalidOperationException("Only an approved withdrawal is booked.");
        await _ledger.LockAsync(ct, w.AccountId);
        var from = await _db.BankAccounts.FirstOrDefaultAsync(a => a.Id == w.AccountId && a.CustomerId == customer.Id, ct)
            ?? throw CmsException.NotFound("The account");
        if (from.Status != BankAccountStatuses.Active) throw CmsException.Conflict("ACCOUNT_NOT_ACTIVE", "This account can't send right now.");
        var key = $"withdrawal:{w.Id:N}";
        var existing = await _db.BankTransfers.FirstOrDefaultAsync(t => t.CustomerId == customer.Id && t.IdempotencyKey == key, ct);
        if (existing is not null) return existing;
        var transfer = new BankTransfer
        {
            Reference = BankIdentifiers.Reference("TR", 10), CustomerId = customer.Id, Type = BankTransferTypes.Crypto,
            Description = $"Withdrawal {w.Reference}", IdempotencyKey = key, RequestHash = BankIdentifiers.RequestHash(w.Id),
            InitiatedByUserId = w.CreatedByUserId, Status = BankTransferStates.Created, FromAccountId = from.Id,
            Currency = from.Currency, CreditCurrency = from.Currency, AmountMinor = w.AmountMinor, CreditAmountMinor = w.AmountMinor,
            CryptoNetwork = w.Network, CryptoAddress = w.Address,
            FeeMinor = BankMoney.ToMinor(_options.CryptoNetworkFees.GetValueOrDefault(from.Currency), from.Currency)
        };
        _db.BankTransfers.Add(transfer);
        await _ledger.PlaceHoldAsync(from, transfer.AmountMinor + transfer.FeeMinor, "transfer", transfer.Id, null, ct);
        _db.BankTransferEvents.Add(new BankTransferEvent
        {
            TransferId = transfer.Id, FromStatus = string.Empty, ToStatus = BankTransferStates.Created, ActorUserId = w.CreatedByUserId, ActorType = actorType
        });
        CmsAudit.Add(_db, _access.Context, "banking.transfer.create", "bank-transfer", transfer.Id.ToString(), new
        {
            customer.Reference, transfer = transfer.Reference, transfer.Type, withdrawal = w.Reference,
            amount = BankMoney.Format(transfer.AmountMinor, transfer.Currency), transfer.Currency
        });
        await _engine.AdvanceAsync(transfer, customer, actorType, ct);
        return transfer;
    }
}
