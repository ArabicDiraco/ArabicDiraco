using System.Numerics;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>
/// The self-hosted Formance Ledger (v2, MIT) as a mirror of DIRACO's own ledger. DIRACO's ledger stays the book of record:
/// it checks balances, holds and limits when money moves. Every transaction it posts is copied to Formance afterwards, with
/// the same reference, so finance and audit can query a second, independent double-entry ledger, and the two are compared.
/// Off unless <c>Banking:Formance:Enabled</c> is true.
/// </summary>
public sealed class FormanceOptions
{
    public const string SectionName = "Banking:Formance";
    public bool Enabled { get; set; }
    /// <summary>Where the Formance ledger service listens, for example <c>http://formance:3068</c>. Self-hosted only.</summary>
    public string BaseUrl { get; set; } = "http://127.0.0.1:3068";
    /// <summary>The Formance ledger name DIRACO writes to.</summary>
    public string Ledger { get; set; } = "diraco";
    /// <summary>Optional bearer token, when the ledger runs behind an auth proxy. From the environment, never committed.</summary>
    public string? Token { get; set; }
    public int BatchSize { get; set; } = 100;
    public int IntervalSeconds { get; set; } = 10;
}

/// <summary>One movement in Formance terms: amount (positive, in minor units) from source to destination.</summary>
public sealed record FormancePosting(string Source, string Destination, long Amount, string Asset);

public sealed record FormanceTransaction(string Reference, DateTime Timestamp, IReadOnlyList<FormancePosting> Postings,
    IReadOnlyDictionary<string, string> Metadata);

public sealed record FormancePostResult(bool Ok, bool Duplicate, string? RemoteId, string? Error);

/// <summary>A Formance account's balance in one asset.</summary>
public sealed record FormanceBalance(string Address, string Asset, BigInteger Balance);

public interface IFormanceLedgerClient
{
    Task EnsureLedgerAsync(CancellationToken ct);
    Task<FormancePostResult> PostAsync(FormanceTransaction transaction, CancellationToken ct);
    /// <summary>The balances of every account whose address starts with <paramref name="prefix"/>.</summary>
    Task<IReadOnlyList<FormanceBalance>> BalancesAsync(string prefix, CancellationToken ct);
}

/// <summary>Turns DIRACO ledger lines into Formance postings. Pure, so it is tested without a ledger.</summary>
public static partial class FormanceMapping
{
    public const string Root = "diraco";

    [GeneratedRegex("[^A-Za-z0-9_]")]
    private static partial Regex Unsafe();

    /// <summary>The Formance address of a DIRACO account: customer accounts by number, system accounts by key and currency.</summary>
    public static string Address(BankAccount a) => a.Kind == BankAccountKinds.System
        ? $"{Root}:system:{Segment(a.SystemKey ?? a.Number)}:{Segment(a.Currency)}"
        : $"{Root}:accounts:{Segment(a.Number)}";

    private static string Segment(string s) => Unsafe().Replace(s, "_").ToLowerInvariant();

    /// <summary>Formance asset notation: currency and its minor units, <c>AED/2</c>, <c>BTC/8</c>.</summary>
    public static string Asset(string currency) => $"{currency.ToUpperInvariant()}/{BankMoney.MinorUnits(currency)}";

    /// <summary>
    /// DIRACO lines are signed amounts per account (minus = money leaves the account) that net to zero per currency.
    /// Formance wants source → destination pairs. Per currency the debits are matched to the credits in order; the result
    /// moves exactly the same amounts. Unbalanced lines are refused.
    /// </summary>
    public static IReadOnlyList<FormancePosting> Postings(IEnumerable<(string Address, long Amount, string Currency)> lines)
    {
        var result = new List<FormancePosting>();
        foreach (var cur in lines.Where(l => l.Amount != 0).GroupBy(l => l.Currency))
        {
            if (cur.Sum(l => l.Amount) != 0) throw new InvalidOperationException($"Lines in {cur.Key} don't net to zero.");
            var asset = Asset(cur.Key);
            var sources = cur.Where(l => l.Amount < 0).Select(l => (l.Address, Left: -l.Amount)).ToList();
            var targets = cur.Where(l => l.Amount > 0).Select(l => (l.Address, Left: l.Amount)).ToList();
            int s = 0, t = 0;
            while (s < sources.Count && t < targets.Count)
            {
                var amount = Math.Min(sources[s].Left, targets[t].Left);
                result.Add(new FormancePosting(sources[s].Address, targets[t].Address, amount, asset));
                sources[s] = (sources[s].Address, sources[s].Left - amount);
                targets[t] = (targets[t].Address, targets[t].Left - amount);
                if (sources[s].Left == 0) s++;
                if (targets[t].Left == 0) t++;
            }
        }
        return result;
    }
}

public sealed record BankLedgerMirrorMismatch(string Address, string Asset, string Diraco, string Formance);

public sealed record BankLedgerMirrorStatusDto(bool Enabled, string Target, int Sent, int Failed, int Waiting, string? LastError,
    DateTime? LastSentAtUtc, bool? Matches, int AccountsCompared, IReadOnlyList<BankLedgerMirrorMismatch> Mismatches, string? CompareError);

/// <summary>Copies posted transactions to Formance and compares the two ledgers.</summary>
public sealed class BankLedgerMirror
{
    public const string Target = "formance";
    private static int _ledgerReady;
    private readonly IApplicationDbContext _db;
    private readonly IFormanceLedgerClient _client;
    private readonly FormanceOptions _options;
    private readonly CmsAccessService? _access;

    public BankLedgerMirror(IApplicationDbContext db, IFormanceLedgerClient client, IOptions<FormanceOptions> options, CmsAccessService? access = null)
    {
        _db = db;
        _client = client;
        _options = options.Value;
        _access = access;
    }

    public bool Enabled => _options.Enabled;

    /// <summary>Copies the next batch of transactions not yet in Formance (and failed ones whose retry time came). Returns how many were sent.</summary>
    public async Task<int> RunOnceAsync(CancellationToken ct)
    {
        if (!_options.Enabled) return 0;
        if (Volatile.Read(ref _ledgerReady) == 0)
        {
            await _client.EnsureLedgerAsync(ct);
            Volatile.Write(ref _ledgerReady, 1);
        }
        var now = DateTime.UtcNow;
        var batch = Math.Clamp(_options.BatchSize, 1, 500);
        var pending = await (from t in _db.BankTransactions.AsNoTracking()
                             join e in _db.BankLedgerExports.AsNoTracking() on t.Id equals e.TransactionId into ex
                             from e in ex.DefaultIfEmpty()
                             where e == null || (e.Status == "failed" && e.NextAttemptAtUtc <= now)
                             orderby t.PostedAtUtc, t.Id
                             select t.Id).Take(batch).ToListAsync(ct);
        var sent = 0;
        foreach (var id in pending)
        {
            ct.ThrowIfCancellationRequested();
            if (await SendAsync(id, ct)) sent++;
        }
        return sent;
    }

    private async Task<bool> SendAsync(Guid transactionId, CancellationToken ct)
    {
        var tx = await _db.BankTransactions.AsNoTracking().FirstAsync(t => t.Id == transactionId, ct);
        var lines = await (from p in _db.BankPostings.AsNoTracking()
                           join a in _db.BankAccounts.AsNoTracking() on p.AccountId equals a.Id
                           where p.TransactionId == transactionId
                           orderby p.Sequence
                           select new { p.AmountMinor, p.Currency, Account = a }).ToListAsync(ct);
        FormancePostResult result;
        try
        {
            var postings = FormanceMapping.Postings(lines.Select(l => (FormanceMapping.Address(l.Account), l.AmountMinor, l.Currency)));
            var metadata = new Dictionary<string, string>
            {
                // Ids and kind only: descriptions can hold names, and personal data stays in DIRACO's database.
                ["diraco_id"] = tx.Id.ToString(), ["kind"] = tx.Kind
            };
            if (tx.ReversalOfId is { } r) metadata["reversal_of"] = r.ToString();
            result = await _client.PostAsync(new FormanceTransaction(tx.Reference, DateTime.SpecifyKind(tx.PostedAtUtc, DateTimeKind.Utc), postings, metadata), ct);
        }
        catch (Exception e) when (e is not OperationCanceledException || !ct.IsCancellationRequested)
        {
            result = new FormancePostResult(false, false, null, e.Message);
        }

        var row = await _db.BankLedgerExports.FirstOrDefaultAsync(e => e.TransactionId == transactionId, ct);
        if (row is null)
        {
            row = new BankLedgerExport { TransactionId = transactionId };
            _db.BankLedgerExports.Add(row);
        }
        row.Attempts++;
        row.UpdatedAtUtc = DateTime.UtcNow;
        if (result.Ok || result.Duplicate)
        {
            row.Status = "sent";
            row.RemoteId = result.RemoteId ?? row.RemoteId;
            row.SentAtUtc = DateTime.UtcNow;
            row.LastError = null;
            row.NextAttemptAtUtc = null;
        }
        else
        {
            row.Status = "failed";
            row.LastError = (result.Error ?? "Unknown error").Length > 500 ? result.Error![..500] : result.Error ?? "Unknown error";
            // Back off: 30 s, 1 min, 2 min, ... up to an hour.
            row.NextAttemptAtUtc = DateTime.UtcNow.AddSeconds(Math.Min(3600, 30 * Math.Pow(2, Math.Min(row.Attempts - 1, 7))));
        }
        await _db.SaveChangesAsync(ct);
        return row.Status == "sent";
    }

    /// <summary>
    /// How far the copy is, and whether Formance holds the same balances as DIRACO for everything already copied.
    /// For operations staff with read access to the ledger.
    /// </summary>
    public async Task<BankLedgerMirrorStatusDto> StatusAsync(CancellationToken ct)
    {
        if (_access is not null) await _access.RequireAsync(BankingResources.Ledger, CmsActions.Read, ct);
        var sent = await _db.BankLedgerExports.CountAsync(e => e.Status == "sent", ct);
        var failed = await _db.BankLedgerExports.CountAsync(e => e.Status == "failed", ct);
        var total = await _db.BankTransactions.CountAsync(ct);
        var lastError = await _db.BankLedgerExports.Where(e => e.Status == "failed").OrderByDescending(e => e.UpdatedAtUtc).Select(e => e.LastError).FirstOrDefaultAsync(ct);
        var lastSent = await _db.BankLedgerExports.Where(e => e.Status == "sent").MaxAsync(e => (DateTime?)e.SentAtUtc, ct);
        if (!_options.Enabled)
            return new BankLedgerMirrorStatusDto(false, Target, sent, failed, total - sent - failed, lastError, lastSent, null, 0, Array.Empty<BankLedgerMirrorMismatch>(), null);

        // DIRACO's balances over the transactions already copied, by Formance address and asset.
        var copied = await (from p in _db.BankPostings.AsNoTracking()
                            join e in _db.BankLedgerExports.AsNoTracking() on p.TransactionId equals e.TransactionId
                            join a in _db.BankAccounts.AsNoTracking() on p.AccountId equals a.Id
                            where e.Status == "sent"
                            group p by new { a.Id } into g
                            select new { g.Key.Id, Sum = g.Sum(x => x.AmountMinor) }).ToListAsync(ct);
        var accounts = await _db.BankAccounts.AsNoTracking().ToDictionaryAsync(a => a.Id, ct);
        var ours = copied.Select(c => (Address: FormanceMapping.Address(accounts[c.Id]), Asset: FormanceMapping.Asset(accounts[c.Id].Currency), c.Sum))
            .GroupBy(x => (x.Address, x.Asset)).ToDictionary(g => g.Key, g => new BigInteger(g.Sum(x => x.Sum)));
        IReadOnlyList<FormanceBalance> theirs;
        try { theirs = await _client.BalancesAsync(FormanceMapping.Root + ":", ct); }
        catch (Exception e) when (e is not OperationCanceledException || !ct.IsCancellationRequested)
        {
            return new BankLedgerMirrorStatusDto(true, Target, sent, failed, total - sent - failed, lastError, lastSent, null, 0, Array.Empty<BankLedgerMirrorMismatch>(),
                $"Couldn't read Formance: {e.Message}");
        }
        var remote = theirs.GroupBy(b => (b.Address, b.Asset)).ToDictionary(g => g.Key, g => g.Aggregate(BigInteger.Zero, (s, b) => s + b.Balance));
        var mismatches = new List<BankLedgerMirrorMismatch>();
        foreach (var key in ours.Keys.Union(remote.Keys))
        {
            var a = ours.GetValueOrDefault(key);
            var b = remote.GetValueOrDefault(key);
            if (a != b) mismatches.Add(new BankLedgerMirrorMismatch(key.Address, key.Asset, a.ToString(), b.ToString()));
        }
        return new BankLedgerMirrorStatusDto(true, Target, sent, failed, total - sent - failed, lastError, lastSent, mismatches.Count == 0,
            ours.Keys.Union(remote.Keys).Count(), mismatches, null);
    }
}
