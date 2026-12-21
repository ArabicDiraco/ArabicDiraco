using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>One movement of a transaction being built: positive adds to the account's balance, negative takes from it.</summary>
public sealed record BankPostingLine(BankAccount Account, long AmountMinor, string? Description = null);

public sealed record BankBalance(long LedgerMinor, long HeldMinor)
{
    public long AvailableMinor => LedgerMinor - HeldMinor;
}

/// <summary>
/// The banking sub-ledger: the only code that changes a balance. A balance is never stored or edited; it is the running
/// balance of the account's last posting, and a posting is only written as part of a transaction whose postings add up
/// to zero in every currency. Postings and transactions are immutable (the application refuses updates and deletes, and
/// on PostgreSQL triggers refuse them too, check the running balance and sequence, and check the zero sum at commit).
/// <para>
/// <see cref="Post"/> adds the transaction to the unit of work without saving, so the caller saves it together with the
/// transfer, holds, audit entries and events it belongs to: one database transaction, all or nothing. Each posting bumps
/// the account's sequence and concurrency token, so when two requests race for the same money one of them fails to save
/// and is retried from the start by <see cref="AtomicAsync{T}"/>.
/// </para>
/// </summary>
public sealed class BankLedger
{
    private const int Attempts = 6;
    private readonly IApplicationDbContext _db;

    public BankLedger(IApplicationDbContext db) => _db = db;

    /// <summary>
    /// Runs <paramref name="attempt"/> and saves. When the save fails because another request changed the same accounts
    /// (or took the same unique key), everything is discarded and the attempt runs again from a clean state, which also
    /// finds a transfer a concurrent retry already made. The attempt must load everything it needs itself.
    /// </summary>
    public async Task<T> AtomicAsync<T>(Func<Task<T>> attempt, CancellationToken ct)
    {
        for (var i = 1; ; i++)
        {
            try
            {
                return await _db.InTransactionAsync(async () =>
                {
                    var result = await attempt();
                    await _db.SaveChangesAsync(ct);
                    return result;
                }, ct);
            }
            catch (Exception e) when (i < Attempts && _db.IsWriteConflict(e))
            {
                _db.DiscardChanges();
                await Task.Delay(TimeSpan.FromMilliseconds(Random.Shared.Next(5, 25) * i), ct);
            }
            catch
            {
                _db.DiscardChanges();
                throw;
            }
        }
    }

    /// <summary>
    /// Locks the accounts money leaves from, until the unit of work commits, so concurrent payments from the same account
    /// queue instead of racing. Call it before loading the accounts. Without PostgreSQL the concurrency tokens still apply.
    /// </summary>
    public Task LockAsync(CancellationToken ct, params Guid?[] accountIds) =>
        _db.LockBankAccountsAsync(accountIds.Where(id => id is not null).Select(id => id!.Value).ToList(), ct);

    // ---------------------------------------------------------------- Balances

    public async Task<long> LedgerBalanceAsync(BankAccount account, CancellationToken ct)
    {
        if (account.Sequence == 0) return 0;
        // Postings already added in this unit of work come first.
        var local = _db.BankPostings.Local.Where(p => p.AccountId == account.Id).OrderByDescending(p => p.Sequence).FirstOrDefault();
        if (local is not null && local.Sequence == account.Sequence) return local.BalanceAfterMinor;
        return await _db.BankPostings.AsNoTracking().Where(p => p.AccountId == account.Id && p.Sequence == account.Sequence)
            .Select(p => (long?)p.BalanceAfterMinor).FirstOrDefaultAsync(ct)
            ?? throw new InvalidOperationException($"Account {account.Number} has no posting {account.Sequence}.");
    }

    public async Task<long> HeldAsync(Guid accountId, CancellationToken ct, Guid? exceptHoldId = null)
    {
        var saved = await _db.BankHolds.AsNoTracking()
            .Where(h => h.AccountId == accountId && h.Status == BankHoldStatuses.Active && h.Id != exceptHoldId)
            .Select(h => new { h.Id, h.AmountMinor }).ToListAsync(ct);
        var local = _db.BankHolds.Local.Where(h => h.AccountId == accountId && h.Id != exceptHoldId).ToList();
        var localIds = local.Select(h => h.Id).ToHashSet();
        return saved.Where(h => !localIds.Contains(h.Id)).Sum(h => h.AmountMinor) +
               local.Where(h => h.Status == BankHoldStatuses.Active).Sum(h => h.AmountMinor);
    }

    public async Task<BankBalance> BalanceAsync(BankAccount account, CancellationToken ct) =>
        new(await LedgerBalanceAsync(account, ct), await HeldAsync(account.Id, ct));

    /// <summary>Balances of many accounts: one lookup per account by its last sequence, and one query for the holds.</summary>
    public async Task<Dictionary<Guid, BankBalance>> BalancesAsync(IReadOnlyCollection<BankAccount> accounts, CancellationToken ct)
    {
        var ids = accounts.Select(a => a.Id).ToList();
        var held = await _db.BankHolds.AsNoTracking().Where(h => ids.Contains(h.AccountId) && h.Status == BankHoldStatuses.Active)
            .GroupBy(h => h.AccountId).Select(g => new { g.Key, Sum = g.Sum(h => h.AmountMinor) }).ToDictionaryAsync(g => g.Key, g => g.Sum, ct);
        var result = new Dictionary<Guid, BankBalance>();
        foreach (var account in accounts)
            result[account.Id] = new BankBalance(await LedgerBalanceAsync(account, ct), held.GetValueOrDefault(account.Id));
        return result;
    }

    // ---------------------------------------------------------------- Holds

    /// <summary>Sets money aside for a pending payment, if the available balance covers it.</summary>
    public async Task<BankHold> PlaceHoldAsync(BankAccount account, long amountMinor, string reason, Guid? transferId, Guid? cardId, CancellationToken ct)
    {
        if (amountMinor <= 0) throw new InvalidOperationException("A hold needs a positive amount.");
        RequireCanSend(account);
        var balance = await BalanceAsync(account, ct);
        if (!account.AllowNegative && balance.AvailableMinor < amountMinor)
            throw CmsException.Conflict("INSUFFICIENT_FUNDS", "The available balance doesn't cover this payment.",
                new { available = BankMoney.Format(balance.AvailableMinor, account.Currency), currency = account.Currency });
        var hold = new BankHold
        {
            AccountId = account.Id, AmountMinor = amountMinor, Currency = account.Currency, Reason = reason,
            TransferId = transferId, CardId = cardId, Status = BankHoldStatuses.Active,
            ExpiresAtUtc = reason.StartsWith("card", StringComparison.Ordinal) ? DateTime.UtcNow.AddDays(7) : null
        };
        _db.BankHolds.Add(hold);
        account.Version = Guid.NewGuid();
        return hold;
    }

    public static void Release(BankHold hold, BankAccount account)
    {
        if (hold.Status != BankHoldStatuses.Active) return;
        hold.Status = BankHoldStatuses.Released;
        hold.ClosedAtUtc = DateTime.UtcNow;
        account.Version = Guid.NewGuid();
    }

    // ---------------------------------------------------------------- Posting

    /// <summary>
    /// Validates and adds a balanced transaction. <paramref name="capture"/> are holds this transaction settles: they stop
    /// counting against the available balance as the money leaves. Throws when the transaction is unbalanced, touches an
    /// account that can't take it, or would take a customer account below zero.
    /// </summary>
    public async Task<BankTransaction> Post(string kind, string description, string idempotencyKey, IReadOnlyList<BankPostingLine> lines,
        Guid? actorUserId, CancellationToken ct, Guid? transferId = null, Guid? cardId = null, Guid? reversalOfId = null,
        IReadOnlyCollection<BankHold>? capture = null)
    {
        if (string.IsNullOrWhiteSpace(idempotencyKey)) throw new InvalidOperationException("A banking transaction needs an idempotency key.");
        if (lines.Count < 2) throw new InvalidOperationException("A banking transaction needs at least two postings.");
        foreach (var line in lines)
        {
            if (line.AmountMinor == 0) throw new InvalidOperationException("A posting can't be zero.");
            if (line.Account.Status == BankAccountStatuses.Closed) throw CmsException.Conflict("ACCOUNT_CLOSED", $"Account {line.Account.Number} is closed.");
            if (line.AmountMinor < 0) RequireCanSend(line.Account);
        }
        foreach (var currency in lines.GroupBy(l => l.Account.Currency))
            if (currency.Sum(l => l.AmountMinor) != 0)
                throw new InvalidOperationException($"The postings in {currency.Key} don't add up to zero.");

        var captureIds = capture?.Select(h => h.Id).ToHashSet() ?? new HashSet<Guid>();
        var transaction = new BankTransaction
        {
            Reference = BankIdentifiers.Reference("TX", 10), Kind = kind, Description = CmsText.Truncate(description, 300),
            TransferId = transferId, CardId = cardId, ReversalOfId = reversalOfId, PostedById = actorUserId,
            PostedAtUtc = DateTime.UtcNow, IdempotencyKey = idempotencyKey
        };
        foreach (var group in lines.GroupBy(l => l.Account.Id))
        {
            var account = group.First().Account;
            var balance = await LedgerBalanceAsync(account, ct);
            foreach (var line in group)
            {
                balance = checked(balance + line.AmountMinor);
                account.Sequence++;
                transaction.Postings.Add(new BankPosting
                {
                    AccountId = account.Id, Sequence = account.Sequence, AmountMinor = line.AmountMinor, Currency = account.Currency,
                    BalanceAfterMinor = balance, Description = line.Description is null ? null : CmsText.Truncate(line.Description, 300)
                });
            }
            if (!account.AllowNegative)
            {
                var held = await HeldExceptAsync(account.Id, captureIds, ct);
                if (balance < 0 || (group.Sum(l => l.AmountMinor) < 0 && balance - held < 0))
                    throw CmsException.Conflict("INSUFFICIENT_FUNDS", $"Account {account.Number} doesn't have enough available money.");
            }
            account.Version = Guid.NewGuid();
        }
        foreach (var hold in capture ?? Array.Empty<BankHold>())
        {
            hold.Status = BankHoldStatuses.Captured;
            hold.ClosedAtUtc = DateTime.UtcNow;
        }
        _db.BankTransactions.Add(transaction);
        return transaction;
    }

    private async Task<long> HeldExceptAsync(Guid accountId, HashSet<Guid> except, CancellationToken ct)
    {
        // Holds this transaction captures no longer count: their money is the money leaving.
        var total = 0L;
        var saved = await _db.BankHolds.AsNoTracking()
            .Where(h => h.AccountId == accountId && h.Status == BankHoldStatuses.Active && !except.Contains(h.Id))
            .Select(h => new { h.Id, h.AmountMinor }).ToListAsync(ct);
        var local = _db.BankHolds.Local.Where(h => h.AccountId == accountId).ToDictionary(h => h.Id);
        total += saved.Where(h => !local.ContainsKey(h.Id)).Sum(h => h.AmountMinor);
        total += local.Values.Where(h => h.Status == BankHoldStatuses.Active && !except.Contains(h.Id)).Sum(h => h.AmountMinor);
        return total;
    }

    private static void RequireCanSend(BankAccount account)
    {
        if (account.Status == BankAccountStatuses.Frozen)
            throw CmsException.Conflict("ACCOUNT_FROZEN", $"Account {account.Number} is frozen: it can receive money but not send it.");
        if (account.Status == BankAccountStatuses.Closed)
            throw CmsException.Conflict("ACCOUNT_CLOSED", $"Account {account.Number} is closed.");
    }

    // ---------------------------------------------------------------- System accounts

    /// <summary>The system account of a kind and currency, created on first use.</summary>
    public async Task<BankAccount> SystemAccountAsync(string key, string currency, CancellationToken ct)
    {
        var number = $"SYS-{key.ToUpperInvariant()}-{currency}";
        var account = _db.BankAccounts.Local.FirstOrDefault(a => a.Number == number)
            ?? await _db.BankAccounts.FirstOrDefaultAsync(a => a.Number == number, ct);
        if (account is not null) return account;
        account = new BankAccount
        {
            Kind = BankAccountKinds.System, SystemKey = key, Number = number, Currency = currency,
            Name = $"{key} {currency}", AllowNegative = true, Status = BankAccountStatuses.Active
        };
        _db.BankAccounts.Add(account);
        return account;
    }
}
