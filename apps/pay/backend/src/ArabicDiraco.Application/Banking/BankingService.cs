using System.Globalization;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Events;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>
/// Customer banking: registration, profiles, accounts, balances, activity and statements, beneficiaries, exchange,
/// transfers with the business's own approvals, cards and notifications. Access comes from membership: a signed-in user
/// sees only the customers they are a member of, with what their member role allows. Every change is audited.
/// </summary>
public sealed partial class BankingService
{
    private const int MaxAccountsPerCustomer = 12;
    private const int StatementLimit = 1000;

    private readonly IApplicationDbContext _db;
    private readonly CmsAccessService _access;
    private readonly BankLedger _ledger;
    private readonly BankTransferEngine _engine;
    private readonly BankingOptions _options;
    private readonly IKycProvider _kyc;
    private readonly IScreeningProvider _screening;
    private readonly IFxRateProvider _fx;
    private readonly ICardIssuingProvider _cards;
    private readonly IHyperswitchClient? _hyperswitch;
    private readonly HyperswitchOptions _hyperswitchOptions;
    private readonly IReadOnlyList<IHostedCheckoutClient> _checkouts;
    private readonly HostedCheckoutOptions _checkoutOptions;

    public BankingService(IApplicationDbContext db, CmsAccessService access, BankLedger ledger, BankTransferEngine engine,
        IOptions<BankingOptions> options, IKycProvider kyc, IScreeningProvider screening, IFxRateProvider fx, ICardIssuingProvider cards,
        IHyperswitchClient? hyperswitch = null, IOptions<HyperswitchOptions>? hyperswitchOptions = null,
        IEnumerable<IHostedCheckoutClient>? checkouts = null, IOptions<HostedCheckoutOptions>? checkoutOptions = null)
    {
        _checkouts = checkouts?.ToList() ?? new List<IHostedCheckoutClient>();
        _checkoutOptions = checkoutOptions?.Value ?? new HostedCheckoutOptions();
        _hyperswitch = hyperswitch;
        _hyperswitchOptions = hyperswitchOptions?.Value ?? new HyperswitchOptions();
        _db = db;
        _access = access;
        _ledger = ledger;
        _engine = engine;
        _options = options.Value;
        _kyc = kyc;
        _screening = screening;
        _fx = fx;
        _cards = cards;
    }

    public BankSandboxNoticeDto Sandbox() => new(_options.Mode, true,
        "Sandbox: Arabic Diraco is not a licensed bank. Customers, balances, cards and payments here are simulated; no real money moves.");

    // ---------------------------------------------------------------- Membership

    private sealed record Membership(BankCustomer Customer, BankCustomerMember Member);

    private async Task<Membership> MemberAsync(string reference, CancellationToken ct, bool track = false)
    {
        var userId = _access.RequireUserId();
        var customers = track ? _db.BankCustomers : _db.BankCustomers.AsNoTracking();
        var customer = await customers.FirstOrDefaultAsync(c => c.Reference == reference, ct) ?? throw CmsException.NotFound("The customer");
        var member = await _db.BankCustomerMembers.AsNoTracking()
            .FirstOrDefaultAsync(m => m.CustomerId == customer.Id && m.UserId == userId && m.Status == "active", ct)
            ?? throw CmsException.NotFound("The customer");
        return new Membership(customer, member);
    }

    private static void RequireRole(Membership m, Func<string, bool> allowed, string what)
    {
        if (!allowed(m.Member.Role)) throw CmsException.Forbidden($"Your role ({m.Member.Role}) can't {what}.");
    }

    private static void RequireActive(BankCustomer customer)
    {
        if (customer.Status != BankCustomerStatuses.Active)
            throw CmsException.Conflict("CUSTOMER_NOT_ACTIVE", customer.VerificationStatus == BankVerificationStatuses.Approved
                ? "This customer can't move money right now. Contact support."
                : "Money can move once the verification is complete.");
    }

    public async Task<List<BankMembershipDto>> MembershipsAsync(CancellationToken ct)
    {
        var userId = _access.RequireUserId();
        return await (from m in _db.BankCustomerMembers.AsNoTracking()
                      join c in _db.BankCustomers.AsNoTracking() on m.CustomerId equals c.Id
                      where m.UserId == userId && m.Status == "active"
                      orderby c.Type, c.DisplayName
                      select new BankMembershipDto(c.Id, c.Reference, c.Type, c.DisplayName, c.Status, c.VerificationStatus, m.Role)).ToListAsync(ct);
    }

    // ---------------------------------------------------------------- Registration and profile

    public async Task<BankCustomerDto> RegisterAsync(BankRegisterInput input, CancellationToken ct)
    {
        var userId = _access.RequireUserId();
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, ct) ?? throw CmsException.Unauthenticated();
        var errors = new CmsValidationErrors();
        var type = (input.Type ?? BankCustomerTypes.Personal).Trim().ToLowerInvariant();
        if (!BankCustomerTypes.All.Contains(type)) errors.AddOnce("type", "Choose personal or business.");
        var legalName = Text(input.LegalName, 2, 200, errors, "legalName", true);
        var displayName = Text(input.DisplayName, 2, 120, errors, "displayName", false) ?? legalName;
        var country = (input.CountryCode ?? "AE").Trim().ToUpperInvariant();
        if (!System.Text.RegularExpressions.Regex.IsMatch(country, "^[A-Z]{2}$")) errors.AddOnce("countryCode", "Use the two-letter country code, such as AE.");
        var phone = Text(input.Phone, 0, 32, errors, "phone", false);
        if (phone is not null && !System.Text.RegularExpressions.Regex.IsMatch(phone, "^\\+?[0-9 ]{6,20}$")) errors.AddOnce("phone", "Use digits, optionally starting with +.");
        DateOnly? birth = null;
        string? registration = null;
        if (type == BankCustomerTypes.Personal)
        {
            if (!DateOnly.TryParseExact(input.DateOfBirth ?? string.Empty, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d))
                errors.AddOnce("dateOfBirth", "Enter the date of birth as YYYY-MM-DD.");
            else if (d > DateOnly.FromDateTime(DateTime.UtcNow).AddYears(-18)) errors.AddOnce("dateOfBirth", "Account holders must be 18 or older.");
            else if (d < new DateOnly(1900, 1, 1)) errors.AddOnce("dateOfBirth", "Check the date of birth.");
            else birth = d;
            if (await _db.BankCustomerMembers.AnyAsync(m => m.UserId == userId && m.Status == "active" &&
                    _db.BankCustomers.Any(c => c.Id == m.CustomerId && c.Type == BankCustomerTypes.Personal && c.Status != BankCustomerStatuses.Closed), ct))
                errors.AddOnce("type", "You already have personal banking.");
        }
        else
        {
            registration = Text(input.RegistrationNumber, 2, 64, errors, "registrationNumber", true);
        }
        var currency = Currency(input.Currency ?? "AED", errors, "currency");
        if (errors.Count > 0) throw CmsException.Invalid("Check the registration.", errors);

        var customer = new BankCustomer
        {
            Reference = BankIdentifiers.Reference("C", 8), Type = type, DisplayName = displayName!, LegalName = legalName!,
            Email = user.Email, Phone = phone, CountryCode = country, DateOfBirth = birth, RegistrationNumber = registration,
            Status = BankCustomerStatuses.Pending, VerificationStatus = BankVerificationStatuses.Pending, IsSynthetic = true,
            CreatedById = userId, LegalEntityId = await _db.LegalEntities.AsNoTracking().Where(e => e.Status == "active")
                .OrderBy(e => e.CreatedAtUtc).Select(e => (Guid?)e.Id).FirstOrDefaultAsync(ct)
        };
        // The provider's findings are evidence; a compliance officer makes the decision in the case.
        var kyc = await _kyc.VerifyAsync(new KycSubject(customer.Id, type, customer.LegalName, country, birth, registration), ct);
        var screening = await _screening.ScreenAsync(new ScreeningSubject(customer.LegalName, country, type), ct);

        _db.BankCustomers.Add(customer);
        _db.BankCustomerMembers.Add(new BankCustomerMember { CustomerId = customer.Id, UserId = userId, Role = BankMemberRoles.Owner, AddedById = userId });
        _db.BankAccounts.Add(NewAccount(customer, currency!, null));
        _engine.OpenCase(customer.Id, type == BankCustomerTypes.Business ? BankCaseTypes.Kyb : BankCaseTypes.Kyc, "medium",
            $"New {type} customer: verification to decide. Provider recommends: {kyc.Recommendation}.",
            new { kyc.Recommendation, kyc.Checks, kyc.Note }, provider: kyc.Provider, providerReference: kyc.Reference);
        if (screening.PotentialMatch)
            _engine.OpenCase(customer.Id, BankCaseTypes.Screening, "high", "Potential sanctions screening match at registration.",
                new { screening.Matches }, provider: screening.Provider, providerReference: screening.Reference);
        var risk = BankRiskScorer.Score(new BankRiskFactors(type, country, customer.VerificationStatus, screening.PotentialMatch ? 1 : 0, 0,
            _options.HighRiskCountries.Contains(country, StringComparer.OrdinalIgnoreCase)));
        customer.RiskScore = risk.Score;
        customer.RiskRating = risk.Rating;
        CmsAudit.Add(_db, _access.Context, "banking.customer.register", "bank-customer", customer.Id.ToString(),
            new { customer.Reference, type, country, synthetic = true });
        PlatformEvents.Stage(_db, "banking.customer.registered", 1, new { customerId = customer.Id, reference = customer.Reference, type, countryCode = country },
            _access.Context, idempotencyKey: $"customer:{customer.Id}");
        _engine.Notify(customer.Id, userId, "customer.registered", "Welcome to Arabic Diraco",
            "We are checking your details. You can look around; payments open once the verification is complete.", "/");
        await _db.SaveChangesAsync(ct);
        return ToDto(customer, BankMemberRoles.Owner);
    }

    public async Task<BankCustomerDto> ProfileAsync(string reference, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        return ToDto(m.Customer, m.Member.Role);
    }

    public async Task<BankCustomerDto> UpdateProfileAsync(string reference, BankProfileInput input, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct, track: true);
        RequireRole(m, BankMemberRoles.CanManageMembers, "change the profile");
        var c = m.Customer;
        var before = new { c.DisplayName, c.Phone, c.DualApprovalThresholdMinor };
        var errors = new CmsValidationErrors();
        if (input.DisplayName is not null) c.DisplayName = Text(input.DisplayName, 2, 120, errors, "displayName", true) ?? c.DisplayName;
        if (input.Phone is not null)
        {
            var phone = Text(input.Phone, 0, 32, errors, "phone", false);
            if (phone is not null && !System.Text.RegularExpressions.Regex.IsMatch(phone, "^\\+?[0-9 ]{6,20}$")) errors.AddOnce("phone", "Use digits, optionally starting with +.");
            else c.Phone = phone;
        }
        if (input.DualApprovalThreshold is not null)
        {
            if (c.Type != BankCustomerTypes.Business) errors.AddOnce("dualApprovalThreshold", "Only business customers have approval rules.");
            else if (string.IsNullOrWhiteSpace(input.DualApprovalThreshold)) c.DualApprovalThresholdMinor = null;
            else
            {
                var minor = BankMoney.Parse(input.DualApprovalThreshold, _options.ReportingCurrency, out var error);
                if (minor is null || minor <= 0) errors.AddOnce("dualApprovalThreshold", error ?? "Enter an amount above zero.");
                else c.DualApprovalThresholdMinor = minor;
            }
        }
        if (errors.Count > 0) throw CmsException.Invalid("Check the profile.", errors);
        CmsAudit.Add(_db, _access.Context, "banking.customer.update", "bank-customer", c.Id.ToString(), new { c.Reference },
            before: before, after: new { c.DisplayName, c.Phone, c.DualApprovalThresholdMinor });
        await _db.SaveChangesAsync(ct);
        return ToDto(c, m.Member.Role);
    }

    // ---------------------------------------------------------------- Accounts, balances, activity

    private BankAccount NewAccount(BankCustomer customer, string currency, string? name) => new()
    {
        CustomerId = customer.Id, Kind = BankAccountKinds.Customer, Number = BankIdentifiers.AccountNumber(), Currency = currency,
        Name = name ?? $"{currency} account", Status = BankAccountStatuses.Active, AllowNegative = false
    };

    public async Task<BankOverviewDto> OverviewAsync(string reference, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        var accounts = await AccountsAsync(m.Customer.Id, ct);
        var totals = accounts.GroupBy(a => a.Currency).OrderBy(g => g.Key)
            .Select(g => new BankTotalDto(g.Key, BankMoney.Format(g.Sum(a => a.Balance.AvailableMinor), g.Key), g.Sum(a => a.Balance.AvailableMinor))).ToList();
        var recent = await ActivityQueryAsync(m.Customer.Id, null, null, null, 0, 8, ct);
        var pending = await PendingApprovalCountAsync(m, ct);
        var unread = await _db.BankNotifications.CountAsync(n => n.CustomerId == m.Customer.Id && n.ReadAtUtc == null &&
            (n.UserId == null || n.UserId == m.Member.UserId), ct);
        return new BankOverviewDto(ToDto(m.Customer, m.Member.Role), accounts, totals, recent.Items, pending, unread, Sandbox());
    }

    private async Task<int> PendingApprovalCountAsync(Membership m, CancellationToken ct) =>
        !BankMemberRoles.CanApprove(m.Member.Role) ? 0
            : await _db.BankTransfers.CountAsync(t => t.CustomerId == m.Customer.Id && t.Status == BankTransferStates.PendingApproval &&
                t.InitiatedByUserId != m.Member.UserId, ct);

    private async Task<List<BankAccountDto>> AccountsAsync(Guid customerId, CancellationToken ct)
    {
        var accounts = await _db.BankAccounts.AsNoTracking().Where(a => a.CustomerId == customerId && a.Status != BankAccountStatuses.Closed)
            .OrderBy(a => a.CreatedAtUtc).ToListAsync(ct);
        var balances = await _ledger.BalancesAsync(accounts, ct);
        return accounts.Select(a => ToDto(a, balances[a.Id])).ToList();
    }

    public async Task<List<BankAccountDto>> ListAccountsAsync(string reference, CancellationToken ct) =>
        await AccountsAsync((await MemberAsync(reference, ct)).Customer.Id, ct);

    public async Task<BankAccountDto> OpenAccountAsync(string reference, BankOpenAccountInput input, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        RequireRole(m, BankMemberRoles.CanManageMembers, "open accounts");
        if (m.Customer.Status is BankCustomerStatuses.Closed or BankCustomerStatuses.Restricted)
            throw CmsException.Conflict("CUSTOMER_NOT_ACTIVE", "New accounts can't be opened for this customer.");
        var errors = new CmsValidationErrors();
        var currency = Currency(input.Currency, errors, "currency");
        var name = Text(input.Name, 0, 80, errors, "name", false);
        if (await _db.BankAccounts.CountAsync(a => a.CustomerId == m.Customer.Id && a.Status != BankAccountStatuses.Closed, ct) >= MaxAccountsPerCustomer)
            errors.AddOnce("currency", $"A customer can have up to {MaxAccountsPerCustomer} accounts.");
        if (errors.Count > 0) throw CmsException.Invalid("Check the account.", errors);
        var account = NewAccount(m.Customer, currency!, name);
        _db.BankAccounts.Add(account);
        CmsAudit.Add(_db, _access.Context, "banking.account.open", "bank-account", account.Id.ToString(),
            new { customer = m.Customer.Reference, account.Number, account.Currency });
        await _db.SaveChangesAsync(ct);
        return ToDto(account, new BankBalance(0, 0));
    }

    public async Task<BankPage<BankActivityDto>> ActivityAsync(string reference, Guid? accountId, string? from, string? to, int page, int pageSize, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        var (fromDate, toDate) = Range(from, to);
        pageSize = Math.Clamp(pageSize, 1, 100);
        page = Math.Max(1, page);
        return await ActivityQueryAsync(m.Customer.Id, accountId, fromDate, toDate, (page - 1) * pageSize, pageSize, ct) with { Page = page, PageSize = pageSize };
    }

    private async Task<BankPage<BankActivityDto>> ActivityQueryAsync(Guid customerId, Guid? accountId, DateTime? from, DateTime? to, int skip, int take, CancellationToken ct)
    {
        var query = from p in _db.BankPostings.AsNoTracking()
                    join a in _db.BankAccounts.AsNoTracking() on p.AccountId equals a.Id
                    join t in _db.BankTransactions.AsNoTracking() on p.TransactionId equals t.Id
                    where a.CustomerId == customerId
                    select new { p, a, t };
        if (accountId is { } id) query = query.Where(x => x.a.Id == id);
        if (from is { } f) query = query.Where(x => x.t.PostedAtUtc >= f);
        if (to is { } u) query = query.Where(x => x.t.PostedAtUtc < u);
        var total = await query.CountAsync(ct);
        var rows = await query.OrderByDescending(x => x.t.PostedAtUtc).ThenByDescending(x => x.p.Sequence).Skip(skip).Take(take).ToListAsync(ct);
        return new BankPage<BankActivityDto>(rows.Select(x => ToDto(x.p, x.a, x.t)).ToList(), total, 1, take);
    }

    public async Task<BankStatementDto> StatementAsync(string reference, Guid accountId, string? from, string? to, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        var account = await _db.BankAccounts.AsNoTracking().FirstOrDefaultAsync(a => a.Id == accountId && a.CustomerId == m.Customer.Id, ct)
            ?? throw CmsException.NotFound("The account");
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var fromDate = ParseDate(from) ?? new DateOnly(today.Year, today.Month, 1);
        var toDate = ParseDate(to) ?? today;
        if (toDate < fromDate) throw CmsException.Invalid("The end date is before the start date.", new { to = "Before the start date." });
        var start = fromDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var end = toDate.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var rows = await (from p in _db.BankPostings.AsNoTracking()
                          join t in _db.BankTransactions.AsNoTracking() on p.TransactionId equals t.Id
                          where p.AccountId == account.Id && t.PostedAtUtc >= start && t.PostedAtUtc < end
                          orderby p.Sequence
                          select new { p, t }).Take(StatementLimit + 1).ToListAsync(ct);
        var truncated = rows.Count > StatementLimit;
        if (truncated) rows = rows.Take(StatementLimit).ToList();
        long opening;
        if (rows.Count > 0) opening = rows[0].p.BalanceAfterMinor - rows[0].p.AmountMinor;
        else
            opening = await (from p in _db.BankPostings.AsNoTracking()
                             join t in _db.BankTransactions.AsNoTracking() on p.TransactionId equals t.Id
                             where p.AccountId == account.Id && t.PostedAtUtc < start
                             orderby p.Sequence descending
                             select (long?)p.BalanceAfterMinor).FirstOrDefaultAsync(ct) ?? 0;
        var closing = rows.Count > 0 ? rows[^1].p.BalanceAfterMinor : opening;
        var balance = await _ledger.BalanceAsync(account, ct);
        return new BankStatementDto(ToDto(account, balance), fromDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), toDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            BankMoney.Format(opening, account.Currency), BankMoney.Format(closing, account.Currency),
            BankMoney.Format(rows.Where(r => r.p.AmountMinor > 0).Sum(r => r.p.AmountMinor), account.Currency),
            BankMoney.Format(-rows.Where(r => r.p.AmountMinor < 0).Sum(r => r.p.AmountMinor), account.Currency),
            rows.Select(r => ToDto(r.p, account, r.t)).ToList(), truncated);
    }

    /// <summary>The statement as CSV (values that start like a formula are prefixed so spreadsheets don't run them).</summary>
    public static string StatementCsv(BankStatementDto s)
    {
        static string Cell(string? v)
        {
            v ??= string.Empty;
            if (v.Length > 0 && "=+-@\t\r".Contains(v[0]) && !decimal.TryParse(v, NumberStyles.Number, CultureInfo.InvariantCulture, out _)) v = "'" + v;
            return v.Contains(',') || v.Contains('"') || v.Contains('\n') ? $"\"{v.Replace("\"", "\"\"")}\"" : v;
        }
        var sb = new StringBuilder();
        sb.AppendLine($"Account,{Cell(s.Account.Number)},Currency,{s.Account.Currency},From,{s.From},To,{s.To}");
        sb.AppendLine($"Opening balance,{s.OpeningBalance},Closing balance,{s.ClosingBalance}");
        sb.AppendLine("Date,Reference,Description,Amount,Balance");
        foreach (var l in s.Lines.OrderBy(l => l.PostedAtUtc))
            sb.AppendLine(string.Join(',', l.PostedAtUtc.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture), Cell(l.TransactionReference),
                Cell(l.Description), l.Amount, l.BalanceAfter));
        sb.AppendLine("Simulated sandbox statement: not a statement of a licensed bank.");
        return sb.ToString();
    }

    // ---------------------------------------------------------------- Members (business)

    public async Task<List<BankMemberDto>> MembersAsync(string reference, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        return await MemberListAsync(m.Customer.Id, ct);
    }

    internal async Task<List<BankMemberDto>> MemberListAsync(Guid customerId, CancellationToken ct) =>
        await (from mm in _db.BankCustomerMembers.AsNoTracking()
               join u in _db.Users.AsNoTracking() on mm.UserId equals u.Id
               where mm.CustomerId == customerId && mm.Status == "active"
               orderby mm.CreatedAtUtc
               select new BankMemberDto(mm.Id, u.Id, u.Email, u.DisplayName, mm.Role, mm.Status, mm.CreatedAtUtc)).ToListAsync(ct);

    public async Task<BankMemberDto> AddMemberAsync(string reference, BankMemberInput input, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        RequireRole(m, BankMemberRoles.CanManageMembers, "manage authorised users");
        if (m.Customer.Type != BankCustomerTypes.Business) throw CmsException.Conflict("NOT_BUSINESS", "Only business customers have authorised users.");
        var errors = new CmsValidationErrors();
        var role = (input.Role ?? string.Empty).Trim().ToLowerInvariant();
        if (!BankMemberRoles.All.Contains(role)) errors.AddOnce("role", "Choose owner, admin, approver, initiator or viewer.");
        else if (role == BankMemberRoles.Owner && m.Member.Role != BankMemberRoles.Owner) errors.AddOnce("role", "Only an owner can add an owner.");
        var email = (input.Email ?? string.Empty).Trim().ToLowerInvariant();
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Email.ToLower() == email, ct);
        if (user is null) errors.AddOnce("email", "No Arabic Diraco user has this email address. Ask them to create an account first.");
        else if (await _db.BankCustomerMembers.AnyAsync(x => x.CustomerId == m.Customer.Id && x.UserId == user.Id && x.Status == "active", ct))
            errors.AddOnce("email", "This person is already an authorised user.");
        if (errors.Count > 0) throw CmsException.Invalid("Check the authorised user.", errors);
        var member = new BankCustomerMember { CustomerId = m.Customer.Id, UserId = user!.Id, Role = role, AddedById = m.Member.UserId };
        _db.BankCustomerMembers.Add(member);
        CmsAudit.Add(_db, _access.Context, "banking.member.add", "bank-customer", m.Customer.Id.ToString(), new { m.Customer.Reference, userId = user.Id, role });
        _engine.Notify(m.Customer.Id, user.Id, "member.added", "You were added as an authorised user",
            $"You can now use {m.Customer.DisplayName}'s banking as {role}.", "/");
        await _db.SaveChangesAsync(ct);
        return new BankMemberDto(member.Id, user.Id, user.Email, user.DisplayName, role, member.Status, member.CreatedAtUtc);
    }

    public async Task<BankMemberDto> UpdateMemberAsync(string reference, Guid memberId, BankMemberInput input, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        RequireRole(m, BankMemberRoles.CanManageMembers, "manage authorised users");
        var member = await _db.BankCustomerMembers.FirstOrDefaultAsync(x => x.Id == memberId && x.CustomerId == m.Customer.Id && x.Status == "active", ct)
            ?? throw CmsException.NotFound("The authorised user");
        var role = (input.Role ?? string.Empty).Trim().ToLowerInvariant();
        if (!BankMemberRoles.All.Contains(role)) throw CmsException.Invalid("Choose owner, admin, approver, initiator or viewer.", new { role = "Unknown role." });
        if ((role == BankMemberRoles.Owner || member.Role == BankMemberRoles.Owner) && m.Member.Role != BankMemberRoles.Owner)
            throw CmsException.Forbidden("Only an owner can change who is an owner.");
        if (member.Role == BankMemberRoles.Owner && role != BankMemberRoles.Owner) await RequireAnotherOwnerAsync(m.Customer.Id, member.Id, ct);
        var before = member.Role;
        member.Role = role;
        CmsAudit.Add(_db, _access.Context, "banking.member.update", "bank-customer", m.Customer.Id.ToString(), new { m.Customer.Reference, member.UserId },
            before: new { role = before }, after: new { role });
        await _db.SaveChangesAsync(ct);
        return (await MemberListAsync(m.Customer.Id, ct)).First(x => x.Id == member.Id);
    }

    public async Task RemoveMemberAsync(string reference, Guid memberId, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        RequireRole(m, BankMemberRoles.CanManageMembers, "manage authorised users");
        var member = await _db.BankCustomerMembers.FirstOrDefaultAsync(x => x.Id == memberId && x.CustomerId == m.Customer.Id && x.Status == "active", ct)
            ?? throw CmsException.NotFound("The authorised user");
        if (member.Role == BankMemberRoles.Owner)
        {
            if (m.Member.Role != BankMemberRoles.Owner) throw CmsException.Forbidden("Only an owner can remove an owner.");
            await RequireAnotherOwnerAsync(m.Customer.Id, member.Id, ct);
        }
        member.Status = "removed";
        foreach (var card in await _db.BankCards.Where(c => c.CustomerId == m.Customer.Id && c.HolderUserId == member.UserId &&
                     c.Status != BankCardStatuses.Cancelled).ToListAsync(ct))
        {
            await _cards.SetStatusAsync(card.ProviderToken, BankCardStatuses.Cancelled, ct);
            card.Status = BankCardStatuses.Cancelled;
            card.Version = Guid.NewGuid();
        }
        CmsAudit.Add(_db, _access.Context, "banking.member.remove", "bank-customer", m.Customer.Id.ToString(), new { m.Customer.Reference, member.UserId });
        await _db.SaveChangesAsync(ct);
    }

    private async Task RequireAnotherOwnerAsync(Guid customerId, Guid memberId, CancellationToken ct)
    {
        if (!await _db.BankCustomerMembers.AnyAsync(x => x.CustomerId == customerId && x.Id != memberId && x.Status == "active" && x.Role == BankMemberRoles.Owner, ct))
            throw CmsException.Conflict("LAST_OWNER", "A customer always keeps at least one owner.");
    }

    // ---------------------------------------------------------------- Beneficiaries

    public async Task<List<BankBeneficiaryDto>> BeneficiariesAsync(string reference, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        return (await _db.BankBeneficiaries.AsNoTracking().Where(b => b.CustomerId == m.Customer.Id && b.Status == "active")
            .OrderBy(b => b.Name).ToListAsync(ct)).Select(ToDto).ToList();
    }

    public async Task<BankBeneficiaryDto> AddBeneficiaryAsync(string reference, BankBeneficiaryInput input, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        RequireRole(m, BankMemberRoles.CanInitiate, "add beneficiaries");
        var errors = new CmsValidationErrors();
        var name = Text(input.Name, 2, 140, errors, "name", true);
        var type = (input.Type ?? "internal").Trim().ToLowerInvariant();
        var beneficiary = new BankBeneficiary { CustomerId = m.Customer.Id, Name = name ?? string.Empty, Type = type, CreatedById = m.Member.UserId };
        if (type == "internal")
        {
            var number = (input.AccountNumber ?? string.Empty).Trim().ToUpperInvariant();
            if (!BankIdentifiers.IsAccountNumber(number)) errors.AddOnce("accountNumber", "Enter an Arabic Diraco account number (ADC and 13 digits).");
            else
            {
                var target = await _db.BankAccounts.AsNoTracking().FirstOrDefaultAsync(a => a.Number == number && a.Kind == BankAccountKinds.Customer &&
                    a.Status != BankAccountStatuses.Closed, ct);
                if (target is null) errors.AddOnce("accountNumber", "No open account has this number.");
                else { beneficiary.AccountNumber = number; beneficiary.Currency = target.Currency; beneficiary.CountryCode = "AE"; }
            }
        }
        else if (type == "external")
        {
            var iban = BankIdentifiers.NormaliseIban(input.Iban);
            if (!BankIdentifiers.IsValidIban(iban)) errors.AddOnce("iban", "Check the IBAN: it doesn't pass the IBAN check.");
            var bic = string.IsNullOrWhiteSpace(input.Bic) ? null : input.Bic.Trim().ToUpperInvariant();
            if (bic is not null && !BankIdentifiers.IsValidBic(bic)) errors.AddOnce("bic", "Enter an 8 or 11 character BIC (SWIFT code).");
            beneficiary.Iban = iban;
            beneficiary.Bic = bic;
            beneficiary.BankName = Text(input.BankName, 0, 140, errors, "bankName", false);
            beneficiary.CountryCode = iban.Length >= 2 ? iban[..2] : "AE";
            beneficiary.Currency = Currency(input.Currency ?? "AED", errors, "currency") ?? "AED";
            if (BankCrypto.IsCrypto(beneficiary.Currency)) errors.AddOnce("currency", "Bank beneficiaries are paid in AED, EUR, USD or GBP. Send crypto to a wallet address.");
        }
        else errors.AddOnce("type", "Choose internal or external.");
        if (errors.Count > 0) throw CmsException.Invalid("Check the beneficiary.", errors);

        var screening = await _screening.ScreenAsync(new ScreeningSubject(beneficiary.Name, beneficiary.CountryCode, "beneficiary"), ct);
        beneficiary.ScreeningStatus = screening.PotentialMatch ? "potential_match" : "clear";
        _db.BankBeneficiaries.Add(beneficiary);
        if (screening.PotentialMatch)
            _engine.OpenCase(m.Customer.Id, BankCaseTypes.Screening, "high", $"Potential screening match for beneficiary {beneficiary.Name}.",
                new { beneficiaryId = beneficiary.Id, screening.Matches }, provider: screening.Provider, providerReference: screening.Reference);
        CmsAudit.Add(_db, _access.Context, "banking.beneficiary.add", "bank-beneficiary", beneficiary.Id.ToString(),
            new { m.Customer.Reference, type, screening = beneficiary.ScreeningStatus });
        await _db.SaveChangesAsync(ct);
        return ToDto(beneficiary);
    }

    public async Task RemoveBeneficiaryAsync(string reference, Guid id, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        RequireRole(m, BankMemberRoles.CanInitiate, "remove beneficiaries");
        var b = await _db.BankBeneficiaries.FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id && x.Status == "active", ct)
            ?? throw CmsException.NotFound("The beneficiary");
        b.Status = "removed";
        CmsAudit.Add(_db, _access.Context, "banking.beneficiary.remove", "bank-beneficiary", b.Id.ToString(), new { m.Customer.Reference });
        await _db.SaveChangesAsync(ct);
    }

    // ---------------------------------------------------------------- Exchange quotes

    public async Task<BankQuoteDto> QuoteAsync(string reference, BankQuoteInput input, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        RequireRole(m, BankMemberRoles.CanInitiate, "exchange money");
        var errors = new CmsValidationErrors();
        var sell = Currency(input.SellCurrency, errors, "sellCurrency");
        var buy = Currency(input.BuyCurrency, errors, "buyCurrency");
        if (sell is not null && sell == buy) errors.AddOnce("buyCurrency", "Choose a different currency.");
        long? amount = sell is null ? null : BankMoney.Parse(input.SellAmount, sell, out var amountError) is { } a and > 0 ? a : null;
        if (sell is not null && amount is null) errors.AddOnce("sellAmount", "Enter an amount above zero.");
        if (errors.Count > 0) throw CmsException.Invalid("Check the exchange.", errors);
        var rate = await _fx.GetRateAsync(sell!, buy!, ct);
        var customerRate = BankMoney.ApplySpread(rate.Rate, _options.FxSpreadBasisPoints);
        var quote = new BankFxQuote
        {
            CustomerId = m.Customer.Id, SellCurrency = sell!, BuyCurrency = buy!, SellAmountMinor = amount!.Value,
            BuyAmountMinor = BankMoney.Convert(amount.Value, sell!, customerRate, buy!), MidRate = rate.Rate, CustomerRate = customerRate,
            SpreadBasisPoints = _options.FxSpreadBasisPoints, Provider = rate.Provider, ExpiresAtUtc = DateTime.UtcNow.AddSeconds(_options.FxQuoteSeconds)
        };
        if (quote.BuyAmountMinor <= 0) throw CmsException.Invalid("The amount is too small to exchange.", new { sellAmount = "Too small." });
        _db.BankFxQuotes.Add(quote);
        await _db.SaveChangesAsync(ct);
        return ToDto(quote);
    }

    // ---------------------------------------------------------------- Transfers

    public async Task<BankTransferDto> CreateTransferAsync(string reference, BankTransferInput input, CancellationToken ct)
    {
        var key = (input.IdempotencyKey ?? string.Empty).Trim();
        if (key.Length is < 8 or > 100) throw CmsException.Invalid("Send an idempotency key (8 to 100 characters) with every payment.", new { idempotencyKey = "Required." });
        var hash = string.Equals(input.Type?.Trim(), BankTransferTypes.Crypto, StringComparison.OrdinalIgnoreCase)
            ? BankIdentifiers.RequestHash(input.Type, input.FromAccountId, input.ToAddress?.Trim(), input.Network?.Trim().ToLowerInvariant(), input.Amount, input.Description)
            : BankIdentifiers.RequestHash(input.Type, input.FromAccountId, input.ToAccountNumber, input.BeneficiaryId, input.Amount, input.QuoteId, input.Description);
        var transferId = await _ledger.AtomicAsync(async () =>
        {
            await _ledger.LockAsync(ct, input.FromAccountId);
            var m = await MemberAsync(reference, ct, track: true);
            var existing = await _db.BankTransfers.AsNoTracking().FirstOrDefaultAsync(t => t.CustomerId == m.Customer.Id && t.IdempotencyKey == key, ct);
            if (existing is not null)
            {
                if (existing.RequestHash != hash)
                    throw CmsException.Conflict("IDEMPOTENCY_KEY_REUSED", "This idempotency key was already used for a different payment.");
                return existing.Id;
            }
            RequireRole(m, BankMemberRoles.CanInitiate, "make payments");
            RequireActive(m.Customer);
            var transfer = await BuildTransferAsync(m, input, key, hash, ct);
            _db.BankTransfers.Add(transfer);
            var from = await _db.BankAccounts.FirstAsync(a => a.Id == transfer.FromAccountId, ct);
            await _ledger.PlaceHoldAsync(from, transfer.AmountMinor + transfer.FeeMinor, "transfer", transfer.Id, null, ct);
            _db.BankTransferEvents.Add(new BankTransferEvent
            {
                TransferId = transfer.Id, FromStatus = string.Empty, ToStatus = BankTransferStates.Created, ActorUserId = m.Member.UserId, ActorType = "customer"
            });
            CmsAudit.Add(_db, _access.Context, "banking.transfer.create", "bank-transfer", transfer.Id.ToString(), new
            {
                m.Customer.Reference, transfer = transfer.Reference, transfer.Type, amount = BankMoney.Format(transfer.AmountMinor, transfer.Currency), transfer.Currency
            });
            await _engine.AdvanceAsync(transfer, m.Customer, "customer", ct);
            return transfer.Id;
        }, ct);
        return await TransferAsync(reference, transferId, ct);
    }

    private async Task<BankTransfer> BuildTransferAsync(Membership m, BankTransferInput input, string key, string hash, CancellationToken ct)
    {
        var errors = new CmsValidationErrors();
        var type = (input.Type ?? BankTransferTypes.Internal).Trim().ToLowerInvariant();
        if (!BankTransferTypes.All.Contains(type)) errors.AddOnce("type", "Choose internal, fx, external or crypto.");
        var from = input.FromAccountId is { } fromId
            ? await _db.BankAccounts.AsNoTracking().FirstOrDefaultAsync(a => a.Id == fromId && a.CustomerId == m.Customer.Id && a.Status != BankAccountStatuses.Closed, ct)
            : null;
        if (from is null) errors.AddOnce("fromAccountId", "Choose one of your accounts.");
        var description = Text(input.Description, 0, 140, errors, "description", false);
        var transfer = new BankTransfer
        {
            Reference = BankIdentifiers.Reference("TR", 10), CustomerId = m.Customer.Id, Type = type, Description = description,
            IdempotencyKey = key, RequestHash = hash, InitiatedByUserId = m.Member.UserId, Status = BankTransferStates.Created
        };
        if (from is not null)
        {
            transfer.FromAccountId = from.Id;
            transfer.Currency = transfer.CreditCurrency = from.Currency;
            var amount = BankMoney.Parse(input.Amount, from.Currency, out var amountError);
            if (amount is null || amount <= 0) errors.AddOnce("amount", amountError ?? "Enter an amount above zero.");
            else transfer.AmountMinor = transfer.CreditAmountMinor = amount.Value;
        }
        if (errors.Count > 0) throw CmsException.Invalid("Check the payment.", errors);

        switch (type)
        {
            case BankTransferTypes.Internal:
            {
                var number = (input.ToAccountNumber ?? string.Empty).Trim().ToUpperInvariant();
                BankBeneficiary? beneficiary = null;
                if (input.BeneficiaryId is { } bid)
                {
                    beneficiary = await _db.BankBeneficiaries.AsNoTracking().FirstOrDefaultAsync(b => b.Id == bid && b.CustomerId == m.Customer.Id &&
                        b.Status == "active" && b.Type == "internal", ct);
                    if (beneficiary is null) { errors.AddOnce("beneficiaryId", "Choose one of your internal beneficiaries."); break; }
                    number = beneficiary.AccountNumber!;
                    transfer.BeneficiaryId = beneficiary.Id;
                }
                var to = await _db.BankAccounts.AsNoTracking().FirstOrDefaultAsync(a => a.Number == number && a.Kind == BankAccountKinds.Customer &&
                    a.Status != BankAccountStatuses.Closed, ct);
                if (to is null) errors.AddOnce("toAccountNumber", "No open account has this number.");
                else if (to.Id == from!.Id) errors.AddOnce("toAccountNumber", "Choose a different account.");
                else if (to.Currency != from.Currency) errors.AddOnce("toAccountNumber", $"That account is in {to.Currency}. Exchange first, or pay from a {to.Currency} account.");
                else transfer.ToAccountId = to.Id;
                break;
            }
            case BankTransferTypes.Fx:
            {
                var number = (input.ToAccountNumber ?? string.Empty).Trim().ToUpperInvariant();
                var to = await _db.BankAccounts.AsNoTracking().FirstOrDefaultAsync(a => a.Number == number && a.CustomerId == m.Customer.Id &&
                    a.Status != BankAccountStatuses.Closed, ct);
                if (to is null) { errors.AddOnce("toAccountNumber", "Choose one of your own accounts."); break; }
                var quote = input.QuoteId is { } qid ? await _db.BankFxQuotes.FirstOrDefaultAsync(q => q.Id == qid && q.CustomerId == m.Customer.Id, ct) : null;
                if (quote is null) errors.AddOnce("quoteId", "Get a quote first.");
                else if (quote.Status != "open" || quote.ExpiresAtUtc < DateTime.UtcNow) errors.AddOnce("quoteId", "The quote has expired. Get a new one.");
                else if (quote.SellCurrency != from!.Currency || quote.BuyCurrency != to.Currency || quote.SellAmountMinor != transfer.AmountMinor)
                    errors.AddOnce("quoteId", "The quote is for a different amount or currencies.");
                else
                {
                    quote.Status = "used";
                    transfer.ToAccountId = to.Id;
                    transfer.FxQuoteId = quote.Id;
                    transfer.FxRate = quote.CustomerRate;
                    transfer.CreditAmountMinor = quote.BuyAmountMinor;
                    transfer.CreditCurrency = quote.BuyCurrency;
                }
                break;
            }
            case BankTransferTypes.External:
            {
                var beneficiary = input.BeneficiaryId is { } bid
                    ? await _db.BankBeneficiaries.AsNoTracking().FirstOrDefaultAsync(b => b.Id == bid && b.CustomerId == m.Customer.Id && b.Status == "active" && b.Type == "external", ct)
                    : null;
                if (beneficiary is null) { errors.AddOnce("beneficiaryId", "Choose one of your external beneficiaries."); break; }
                if (beneficiary.Currency != from!.Currency) { errors.AddOnce("beneficiaryId", $"This beneficiary is paid in {beneficiary.Currency}."); break; }
                if (BankCrypto.IsCrypto(from.Currency)) { errors.AddOnce("fromAccountId", "Send crypto to a wallet address instead."); break; }
                transfer.BeneficiaryId = beneficiary.Id;
                transfer.FeeMinor = BankMoney.ToMinor(_options.ExternalTransferFees.GetValueOrDefault(from.Currency), from.Currency);
                break;
            }
            case BankTransferTypes.Crypto:
            {
                if (!BankCrypto.IsCrypto(from!.Currency)) { errors.AddOnce("fromAccountId", "Choose one of your crypto accounts (USDC, BTC or ETH)."); break; }
                var network = BankCrypto.Network(from.Currency, input.Network);
                if (network is null) { errors.AddOnce("network", $"{from.Currency} can be sent on {string.Join(" or ", BankCrypto.Networks[from.Currency])}."); break; }
                var address = (input.ToAddress ?? string.Empty).Trim();
                if (!BankCrypto.IsValidAddress(network, address)) { errors.AddOnce("toAddress", $"This isn't a {network} address. Check it carefully: crypto sent to a wrong address can't be recovered."); break; }
                var own = await _db.BankAccounts.AsNoTracking().Where(a => a.CustomerId == m.Customer.Id && a.Currency == from.Currency).Select(a => a.Id).ToListAsync(ct);
                if (own.Any(id => BankCrypto.SandboxAddress(id, network) == address)) { errors.AddOnce("toAddress", "That is your own receive address."); break; }
                transfer.CryptoNetwork = network;
                transfer.CryptoAddress = address;
                transfer.FeeMinor = BankMoney.ToMinor(_options.CryptoNetworkFees.GetValueOrDefault(from.Currency), from.Currency);
                break;
            }
        }
        if (errors.Count > 0) throw CmsException.Invalid("Check the payment.", errors);
        return transfer;
    }

    public async Task<BankPage<BankTransferDto>> TransfersAsync(string reference, string? status, int page, int pageSize, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        pageSize = Math.Clamp(pageSize, 1, 100);
        page = Math.Max(1, page);
        var query = _db.BankTransfers.AsNoTracking().Where(t => t.CustomerId == m.Customer.Id);
        if (!string.IsNullOrWhiteSpace(status)) query = query.Where(t => t.Status == status);
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(t => t.CreatedAtUtc).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        var list = new List<BankTransferDto>();
        foreach (var t in items) list.Add(await ToDtoAsync(t, m, withHistory: false, ct));
        return new BankPage<BankTransferDto>(list, total, page, pageSize);
    }

    public async Task<BankTransferDto> TransferAsync(string reference, Guid id, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        var t = await _db.BankTransfers.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id, ct)
            ?? throw CmsException.NotFound("The payment");
        return await ToDtoAsync(t, m, withHistory: true, ct);
    }

    /// <summary>A second authorised user approves a business payment (four-eyes rule). The initiator can't approve their own.</summary>
    public async Task<BankTransferDto> ApproveTransferAsync(string reference, Guid id, BankDecisionInput input, CancellationToken ct)
    {
        await _ledger.AtomicAsync(async () =>
        {
            var m = await MemberAsync(reference, ct, track: true);
            RequireRole(m, BankMemberRoles.CanApprove, "approve payments");
            var t = await _db.BankTransfers.FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The payment");
            await _ledger.LockAsync(ct, t.FromAccountId);
            if (t.Status != BankTransferStates.PendingApproval) throw CmsException.Conflict("TRANSFER_STATE", "This payment isn't waiting for approval.");
            if (t.InitiatedByUserId == m.Member.UserId) throw CmsException.Forbidden("Someone else must approve a payment you made.");
            RequireActive(m.Customer);
            t.ApprovedByUserId = m.Member.UserId;
            CmsAudit.Add(_db, _access.Context, "banking.transfer.approve", "bank-transfer", t.Id.ToString(),
                new { m.Customer.Reference, transfer = t.Reference, note = CmsText.Truncate(input.Note ?? string.Empty, 300) });
            await _engine.ExecuteAsync(t, m.Customer, "customer", ct);
            return t.Id;
        }, ct);
        return await TransferAsync(reference, id, ct);
    }

    public async Task<BankTransferDto> RejectTransferAsync(string reference, Guid id, BankDecisionInput input, CancellationToken ct)
    {
        await _ledger.AtomicAsync(async () =>
        {
            var m = await MemberAsync(reference, ct);
            RequireRole(m, BankMemberRoles.CanApprove, "decline payments");
            var t = await _db.BankTransfers.FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The payment");
            await _ledger.LockAsync(ct, t.FromAccountId);
            if (t.Status != BankTransferStates.PendingApproval) throw CmsException.Conflict("TRANSFER_STATE", "This payment isn't waiting for approval.");
            if (t.InitiatedByUserId == m.Member.UserId) throw CmsException.Forbidden("Cancel your own payment instead.");
            var note = CmsText.Truncate((input.Note ?? string.Empty).Trim(), 300);
            await _engine.EndWithoutMoneyAsync(t, BankTransferStates.Rejected, string.IsNullOrEmpty(note) ? "Declined by an approver." : $"Declined: {note}", "customer", ct);
            CmsAudit.Add(_db, _access.Context, "banking.transfer.reject", "bank-transfer", t.Id.ToString(), new { m.Customer.Reference, transfer = t.Reference, note });
            return t.Id;
        }, ct);
        return await TransferAsync(reference, id, ct);
    }

    public async Task<BankTransferDto> CancelTransferAsync(string reference, Guid id, CancellationToken ct)
    {
        await _ledger.AtomicAsync(async () =>
        {
            var m = await MemberAsync(reference, ct);
            var t = await _db.BankTransfers.FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The payment");
            await _ledger.LockAsync(ct, t.FromAccountId);
            if (t.InitiatedByUserId != m.Member.UserId && !BankMemberRoles.CanManageMembers(m.Member.Role))
                throw CmsException.Forbidden("Only the person who made the payment or an admin can cancel it.");
            if (t.Status != BankTransferStates.PendingApproval) throw CmsException.Conflict("TRANSFER_STATE", "Only a payment waiting for approval can be cancelled.");
            await _engine.EndWithoutMoneyAsync(t, BankTransferStates.Cancelled, "Cancelled.", "customer", ct);
            CmsAudit.Add(_db, _access.Context, "banking.transfer.cancel", "bank-transfer", t.Id.ToString(), new { m.Customer.Reference, transfer = t.Reference });
            return t.Id;
        }, ct);
        return await TransferAsync(reference, id, ct);
    }

    // ---------------------------------------------------------------- Cards

    public async Task<List<BankCardDto>> CardsAsync(string reference, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        var query = _db.BankCards.AsNoTracking().Where(c => c.CustomerId == m.Customer.Id && c.Status != BankCardStatuses.Cancelled);
        if (!BankMemberRoles.CanManageCards(m.Member.Role)) query = query.Where(c => c.HolderUserId == m.Member.UserId);
        var cards = await query.OrderBy(c => c.CreatedAtUtc).ToListAsync(ct);
        var accounts = await _db.BankAccounts.AsNoTracking().Where(a => a.CustomerId == m.Customer.Id).ToDictionaryAsync(a => a.Id, ct);
        return cards.Select(c => ToDto(c, accounts[c.AccountId])).ToList();
    }

    public async Task<BankCardDto> RequestCardAsync(string reference, BankCardInput input, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        RequireRole(m, BankMemberRoles.CanManageCards, "order cards");
        RequireActive(m.Customer);
        var errors = new CmsValidationErrors();
        var form = (input.Form ?? "virtual").Trim().ToLowerInvariant();
        if (form is not ("virtual" or "physical")) errors.AddOnce("form", "Choose virtual or physical.");
        var account = input.AccountId is { } aid
            ? await _db.BankAccounts.AsNoTracking().FirstOrDefaultAsync(a => a.Id == aid && a.CustomerId == m.Customer.Id && a.Status == BankAccountStatuses.Active, ct)
            : null;
        if (account is null) errors.AddOnce("accountId", "Choose one of your active accounts.");
        else if (BankCrypto.IsCrypto(account.Currency)) errors.AddOnce("accountId", "Cards are linked to a money account (AED, EUR, USD or GBP), not a crypto wallet.");
        var holderId = input.HolderUserId ?? m.Member.UserId;
        var holder = await (from mm in _db.BankCustomerMembers.AsNoTracking()
                            join u in _db.Users.AsNoTracking() on mm.UserId equals u.Id
                            where mm.CustomerId == m.Customer.Id && mm.UserId == holderId && mm.Status == "active"
                            select u).FirstOrDefaultAsync(ct);
        if (holder is null) errors.AddOnce("holderUserId", "The cardholder must be an authorised user.");
        if (await _db.BankCards.CountAsync(c => c.CustomerId == m.Customer.Id && c.Status != BankCardStatuses.Cancelled, ct) >= 20)
            errors.AddOnce("form", "A customer can have up to 20 cards.");
        var design = ReadDesign(input.Design, errors);
        if (errors.Count > 0) throw CmsException.Invalid("Check the card.", errors);
        var card = new BankCard
        {
            CustomerId = m.Customer.Id, AccountId = account!.Id, HolderUserId = holder!.Id,
            HolderName = CmsText.Truncate(m.Customer.Type == BankCustomerTypes.Personal ? m.Customer.LegalName : holder.DisplayName, 26).ToUpperInvariant(),
            Form = form, Design = design
        };
        var issued = await _cards.IssueAsync(new CardIssueRequest(card.Id, card.HolderName, form, account.Currency), ct);
        card.Provider = issued.Provider;
        card.ProviderToken = issued.Token;
        card.Brand = issued.Brand;
        card.Last4 = issued.Last4;
        card.ExpiryMonth = issued.ExpiryMonth;
        card.ExpiryYear = issued.ExpiryYear;
        // A virtual card works at once; a physical one once the holder activates it after delivery.
        card.Status = form == "virtual" ? BankCardStatuses.Active : BankCardStatuses.Requested;
        _db.BankCards.Add(card);
        CmsAudit.Add(_db, _access.Context, "banking.card.issue", "bank-card", card.Id.ToString(), new { m.Customer.Reference, form, card.Last4, holder = holder.Id });
        StageCard(card, string.Empty);
        await _db.SaveChangesAsync(ct);
        return ToDto(card, account);
    }

    /// <summary>freeze, unfreeze, activate or cancel. The holder may freeze and unfreeze their own card; owners and admins any card.</summary>
    public async Task<BankCardDto> CardActionAsync(string reference, Guid id, string action, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        var card = await _db.BankCards.FirstOrDefaultAsync(c => c.Id == id && c.CustomerId == m.Customer.Id && c.Status != BankCardStatuses.Cancelled, ct)
            ?? throw CmsException.NotFound("The card");
        var isHolder = card.HolderUserId == m.Member.UserId;
        if (!isHolder && !BankMemberRoles.CanManageCards(m.Member.Role)) throw CmsException.NotFound("The card");
        var before = card.Status;
        var next = action switch
        {
            "freeze" when card.Status == BankCardStatuses.Active => BankCardStatuses.Frozen,
            "unfreeze" when card.Status == BankCardStatuses.Frozen => BankCardStatuses.Active,
            "activate" when card.Status == BankCardStatuses.Requested && isHolder => BankCardStatuses.Active,
            "cancel" when BankMemberRoles.CanManageCards(m.Member.Role) || isHolder => BankCardStatuses.Cancelled,
            _ => throw CmsException.Conflict("CARD_STATE", $"A {card.Status} card can't be {action}d here.")
        };
        if (next == BankCardStatuses.Active && before == BankCardStatuses.Frozen && m.Customer.Status != BankCustomerStatuses.Active)
            throw CmsException.Conflict("CUSTOMER_NOT_ACTIVE", "The card can't be unfrozen right now. Contact support.");
        await _cards.SetStatusAsync(card.ProviderToken, next, ct);
        card.Status = next;
        card.Version = Guid.NewGuid();
        CmsAudit.Add(_db, _access.Context, $"banking.card.{action}", "bank-card", card.Id.ToString(), new { m.Customer.Reference, card.Last4 },
            before: new { status = before }, after: new { status = next });
        StageCard(card, before);
        _engine.Notify(m.Customer.Id, card.HolderUserId, $"card.{action}", $"Card •••• {card.Last4} {next}", $"Your card ending {card.Last4} is now {next}.", "/cards");
        await _db.SaveChangesAsync(ct);
        var account = await _db.BankAccounts.AsNoTracking().FirstAsync(a => a.Id == card.AccountId, ct);
        return ToDto(card, account);
    }

    /// <summary>
    /// Another look for a card. The holder may change it, and owners and admins. A physical card is printed when it is
    /// ordered, so it keeps the look it got then.
    /// </summary>
    public async Task<BankCardDto> CardDesignAsync(string reference, Guid id, BankCardDesignInput input, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        var card = await _db.BankCards.FirstOrDefaultAsync(c => c.Id == id && c.CustomerId == m.Customer.Id && c.Status != BankCardStatuses.Cancelled, ct)
            ?? throw CmsException.NotFound("The card");
        if (card.HolderUserId != m.Member.UserId && !BankMemberRoles.CanManageCards(m.Member.Role)) throw CmsException.NotFound("The card");
        if (card.Form == "physical")
            throw CmsException.Conflict("CARD_PRINTED", "A physical card is printed when you order it. Order a new one for another look.");
        var errors = new CmsValidationErrors();
        var design = ReadDesign(input.Design, errors);
        if (errors.Count > 0) throw CmsException.Invalid("Check the design.", errors);
        if (design != card.Design)
        {
            CmsAudit.Add(_db, _access.Context, "banking.card.design", "bank-card", card.Id.ToString(), new { m.Customer.Reference, card.Last4 },
                before: new { design = card.Design }, after: new { design });
            card.Design = design;
            card.Version = Guid.NewGuid();
            await _db.SaveChangesAsync(ct);
        }
        var account = await _db.BankAccounts.AsNoTracking().FirstAsync(a => a.Id == card.AccountId, ct);
        return ToDto(card, account);
    }

    private static string? ReadDesign(string? text, CmsValidationErrors errors)
    {
        if (string.IsNullOrWhiteSpace(text)) return null;
        var design = text.Trim();
        if (!BankCardDesigns.IsValid(design)) errors.AddOnce("design", "This design can't be read. Please make it again.");
        return design;
    }

    public async Task<BankCardDto> CardLimitsAsync(string reference, Guid id, BankCardLimitsInput input, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        var card = await _db.BankCards.FirstOrDefaultAsync(c => c.Id == id && c.CustomerId == m.Customer.Id && c.Status != BankCardStatuses.Cancelled, ct)
            ?? throw CmsException.NotFound("The card");
        if (card.HolderUserId != m.Member.UserId && !BankMemberRoles.CanManageCards(m.Member.Role)) throw CmsException.NotFound("The card");
        var account = await _db.BankAccounts.AsNoTracking().FirstAsync(a => a.Id == card.AccountId, ct);
        var errors = new CmsValidationErrors();
        long? Limit(string? text, string field)
        {
            if (string.IsNullOrWhiteSpace(text)) return null;
            var v = BankMoney.Parse(text, account.Currency, out var e);
            if (v is null || v <= 0) { errors.AddOnce(field, e ?? "Enter an amount above zero."); return null; }
            return v;
        }
        var before = new { card.DailyLimitMinor, card.MonthlyLimitMinor, card.OnlinePayments, card.Contactless };
        if (input.DailyLimit is not null) card.DailyLimitMinor = Limit(input.DailyLimit, "dailyLimit");
        if (input.MonthlyLimit is not null) card.MonthlyLimitMinor = Limit(input.MonthlyLimit, "monthlyLimit");
        if (card.DailyLimitMinor is { } d && card.MonthlyLimitMinor is { } mo && d > mo) errors.AddOnce("dailyLimit", "The daily limit can't be above the monthly limit.");
        if (input.OnlinePayments is { } online) card.OnlinePayments = online;
        if (input.Contactless is { } contactless) card.Contactless = contactless;
        if (errors.Count > 0) throw CmsException.Invalid("Check the limits.", errors);
        card.Version = Guid.NewGuid();
        CmsAudit.Add(_db, _access.Context, "banking.card.limits", "bank-card", card.Id.ToString(), new { m.Customer.Reference, card.Last4 },
            before: before, after: new { card.DailyLimitMinor, card.MonthlyLimitMinor, card.OnlinePayments, card.Contactless });
        await _db.SaveChangesAsync(ct);
        return ToDto(card, account);
    }

    /// <summary>
    /// Sandbox only: what the card processor would send when the card is used online. Checks the card, its limits and the
    /// available balance, and reserves the amount (a hold). The money moves when the payment settles.
    /// </summary>
    public async Task<BankCardAuthorizationDto> SimulateCardPaymentAsync(string reference, Guid id, BankCardAuthorizationInput input, CancellationToken ct)
    {
        var key = (input.IdempotencyKey ?? string.Empty).Trim();
        if (key.Length is < 8 or > 100) throw CmsException.Invalid("Send an idempotency key (8 to 100 characters).", new { idempotencyKey = "Required." });
        return await _ledger.AtomicAsync(async () =>
        {
            var m = await MemberAsync(reference, ct);
            var card = await _db.BankCards.AsNoTracking().FirstOrDefaultAsync(c => c.Id == id && c.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The card");
            if (card.HolderUserId != m.Member.UserId && !BankMemberRoles.CanManageCards(m.Member.Role)) throw CmsException.NotFound("The card");
            await _ledger.LockAsync(ct, card.AccountId);
            var account = await _db.BankAccounts.FirstAsync(a => a.Id == card.AccountId, ct);
            var amount = BankMoney.Parse(input.Amount, account.Currency, out var amountError);
            if (amount is null || amount <= 0) throw CmsException.Invalid("Check the amount.", new { amount = amountError ?? "Above zero." });
            var merchant = CmsText.Truncate(string.IsNullOrWhiteSpace(input.Merchant) ? "Sandbox merchant" : input.Merchant.Trim(), 80);
            var previous = await _db.BankHolds.AsNoTracking().FirstOrDefaultAsync(h => h.CardId == card.Id && h.Reason == "card:" + key, ct);
            if (previous is not null) return new BankCardAuthorizationDto(previous.Id, "approved", null, BankMoney.Format(previous.AmountMinor, previous.Currency), previous.Currency);
            string? decline = null;
            if (card.Status != BankCardStatuses.Active) decline = $"The card is {card.Status}.";
            else if (!card.OnlinePayments) decline = "Online payments are switched off for this card.";
            else if (m.Customer.Status != BankCustomerStatuses.Active) decline = "The customer can't make payments right now.";
            else
            {
                var dayStart = DateTime.UtcNow.Date;
                var monthStart = new DateTime(dayStart.Year, dayStart.Month, 1, 0, 0, 0, DateTimeKind.Utc);
                var spent = await _db.BankHolds.AsNoTracking().Where(h => h.CardId == card.Id && h.Status != BankHoldStatuses.Released && h.CreatedAtUtc >= monthStart)
                    .Select(h => new { h.AmountMinor, h.CreatedAtUtc }).ToListAsync(ct);
                if (card.DailyLimitMinor is { } dl && spent.Where(s => s.CreatedAtUtc >= dayStart).Sum(s => s.AmountMinor) + amount > dl) decline = "The daily limit would be exceeded.";
                else if (card.MonthlyLimitMinor is { } ml && spent.Sum(s => s.AmountMinor) + amount > ml) decline = "The monthly limit would be exceeded.";
                else if ((await _ledger.BalanceAsync(account, ct)).AvailableMinor < amount) decline = "Not enough available money.";
            }
            if (decline is not null)
            {
                CmsAudit.Add(_db, _access.Context, "banking.card.declined", "bank-card", card.Id.ToString(), new { m.Customer.Reference, card.Last4, reason = decline }, outcome: "denied");
                return new BankCardAuthorizationDto(Guid.Empty, "declined", decline, BankMoney.Format(amount.Value, account.Currency), account.Currency);
            }
            var hold = await _ledger.PlaceHoldAsync(account, amount.Value, "card:" + key, null, card.Id, ct);
            CmsAudit.Add(_db, _access.Context, "banking.card.authorize", "bank-card", card.Id.ToString(),
                new { m.Customer.Reference, card.Last4, merchant, amount = BankMoney.Format(amount.Value, account.Currency), account.Currency, hold = hold.Id });
            _engine.Notify(m.Customer.Id, card.HolderUserId, "card.authorized", "Card payment", $"{BankMoney.Format(amount.Value, account.Currency)} {account.Currency} at {merchant} (pending).", "/cards");
            return new BankCardAuthorizationDto(hold.Id, "approved", null, BankMoney.Format(amount.Value, account.Currency), account.Currency);
        }, ct);
    }

    // ---------------------------------------------------------------- Crypto: receive

    /// <summary>
    /// How to receive money on an account: the account number for a money account; for a crypto account, its receive
    /// address on each network the asset moves on (sandbox addresses, made up from the account id).
    /// </summary>
    public async Task<BankReceiveDto> ReceiveAsync(string reference, Guid accountId, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        var account = await _db.BankAccounts.AsNoTracking().FirstOrDefaultAsync(a => a.Id == accountId && a.CustomerId == m.Customer.Id, ct)
            ?? throw CmsException.NotFound("The account");
        if (!BankCrypto.IsCrypto(account.Currency))
            return new BankReceiveDto(account.Id, account.Number, account.Currency, false, new List<BankReceiveAddressDto>(),
                "Share this account number to receive money from another Diraco account.");
        var addresses = BankCrypto.Networks[account.Currency].Select(n => new BankReceiveAddressDto(n, BankCrypto.SandboxAddress(account.Id, n), true)).ToList();
        return new BankReceiveDto(account.Id, account.Number, account.Currency, true, addresses,
            $"Only send {account.Currency} on the network shown. Sandbox: these addresses are not on a real network; use a test deposit instead.");
    }

    /// <summary>Sandbox only: a simulated incoming deposit arrives on a crypto account, as if confirmed on the network.</summary>
    public async Task<BankActivityDto> SimulateCryptoDepositAsync(string reference, Guid accountId, BankCryptoDepositInput input, CancellationToken ct)
    {
        if (_options.Mode != BankingOptions.SandboxMode) throw CmsException.Forbidden("Test deposits exist only in the sandbox.");
        var postingId = await _ledger.AtomicAsync(async () =>
        {
            await _ledger.LockAsync(ct, accountId);
            var m = await MemberAsync(reference, ct);
            RequireActive(m.Customer);
            var account = await _db.BankAccounts.FirstOrDefaultAsync(a => a.Id == accountId && a.CustomerId == m.Customer.Id, ct)
                ?? throw CmsException.NotFound("The account");
            var errors = new CmsValidationErrors();
            if (!BankCrypto.IsCrypto(account.Currency)) errors.AddOnce("accountId", "Test deposits are for crypto accounts.");
            else if (account.Status != BankAccountStatuses.Active) errors.AddOnce("accountId", "The account isn't active.");
            var network = BankCrypto.IsCrypto(account.Currency) ? BankCrypto.Network(account.Currency, input.Network) : null;
            if (BankCrypto.IsCrypto(account.Currency) && network is null) errors.AddOnce("network", "Choose a network this asset moves on.");
            var amount = errors.Count == 0 ? BankMoney.Parse(input.Amount, account.Currency, out var amountError) : null;
            if (errors.Count == 0 && (amount is null || amount <= 0)) errors.AddOnce("amount", "Enter an amount above zero.");
            if (amount is { } a && a > 0)
            {
                var rate = (await _fx.GetRateAsync(account.Currency, _options.ReportingCurrency, ct)).Rate;
                var inReporting = BankMoney.Convert(a, account.Currency, rate, _options.ReportingCurrency);
                if (inReporting > BankMoney.ToMinor(_options.SandboxFundingLimit, _options.ReportingCurrency))
                    errors.AddOnce("amount", $"A test deposit can be worth at most {_options.SandboxFundingLimit:N0} {_options.ReportingCurrency}.");
            }
            if (errors.Count > 0) throw CmsException.Invalid("Check the deposit.", errors);
            var settlement = await _ledger.SystemAccountAsync(BankSystemAccounts.Settlement, account.Currency, ct);
            var hash = BankCrypto.SandboxTxHash(network!);
            var tx = await _ledger.Post(BankTransactionKinds.CryptoIn, $"Received {account.Currency} on {network} (sandbox)", $"crypto-in:{hash}",
                new[]
                {
                    new BankPostingLine(settlement, -amount!.Value),
                    new BankPostingLine(account, amount.Value, $"Received on {BankCrypto.NetworkName(network)}")
                }, m.Member.UserId, ct);
            _engine.StagePosted(tx);
            _engine.Notify(m.Customer.Id, null, "crypto.received", "Crypto received",
                $"{BankMoney.Format(amount.Value, account.Currency)} {account.Currency} arrived on {account.Number} ({network}, sandbox).", "/activity");
            CmsAudit.Add(_db, _access.Context, "banking.crypto.deposit", "bank-account", account.Id.ToString(),
                new { m.Customer.Reference, account.Number, amount = BankMoney.Format(amount.Value, account.Currency), account.Currency, network });
            return tx.Id;
        }, ct);
        var page = await ActivityAsync(reference, accountId, null, null, 1, 5, ct);
        return page.Items.First(i => i.TransactionId == postingId);
    }

    private void StageCard(BankCard card, string before) =>
        PlatformEvents.Stage(_db, "banking.card.status_changed", 1, new
        {
            cardId = card.Id, customerId = card.CustomerId, fromStatus = before, toStatus = card.Status, form = card.Form
        }, _access.Context, idempotencyKey: $"card:{card.Id}:{card.Version}");

    // ---------------------------------------------------------------- Notifications

    public async Task<List<BankNotificationDto>> NotificationsAsync(string reference, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        return await _db.BankNotifications.AsNoTracking()
            .Where(n => n.CustomerId == m.Customer.Id && (n.UserId == null || n.UserId == m.Member.UserId))
            .OrderByDescending(n => n.CreatedAtUtc).Take(50)
            .Select(n => new BankNotificationDto(n.Id, n.Type, n.Title, n.Body, n.Link, n.ReadAtUtc != null, n.CreatedAtUtc)).ToListAsync(ct);
    }

    public async Task MarkNotificationsReadAsync(string reference, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        var now = DateTime.UtcNow;
        foreach (var n in await _db.BankNotifications.Where(n => n.CustomerId == m.Customer.Id && n.ReadAtUtc == null &&
                     (n.UserId == null || n.UserId == m.Member.UserId)).ToListAsync(ct))
            n.ReadAtUtc = now;
        await _db.SaveChangesAsync(ct);
    }

    // ---------------------------------------------------------------- Mapping and helpers

    internal static BankCustomerDto ToDto(BankCustomer c, string role) => new(
        c.Id, c.Reference, c.Type, c.DisplayName, c.LegalName, c.Email, c.Phone, c.CountryCode,
        c.DateOfBirth?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), c.RegistrationNumber, c.Status, c.VerificationStatus,
        c.RiskRating, c.RiskScore, c.DualApprovalThresholdMinor is { } t ? BankMoney.Format(t, "AED") : null, c.IsSynthetic, role, c.CreatedAtUtc);

    internal static BankAccountDto ToDto(BankAccount a, BankBalance b) => new(a.Id, a.Number, a.Name, a.Currency, a.Kind, a.Status,
        new BankBalanceDto(BankMoney.Format(b.LedgerMinor, a.Currency), BankMoney.Format(b.AvailableMinor, a.Currency), BankMoney.Format(b.HeldMinor, a.Currency),
            b.LedgerMinor, b.AvailableMinor, b.HeldMinor), a.CreatedAtUtc);

    internal static BankActivityDto ToDto(BankPosting p, BankAccount a, BankTransaction t) => new(
        p.Id, t.Id, t.Reference, t.Kind, p.Description ?? t.Description, BankMoney.Format(p.AmountMinor, p.Currency), p.AmountMinor, p.Currency,
        BankMoney.Format(p.BalanceAfterMinor, p.Currency), a.Id, a.Number, t.PostedAtUtc, t.TransferId, t.CardId);

    internal static BankBeneficiaryDto ToDto(BankBeneficiary b) => new(b.Id, b.Name, b.Type, b.AccountNumber, b.Iban, b.Bic, b.BankName,
        b.CountryCode, b.Currency, b.ScreeningStatus, b.CreatedAtUtc);

    internal static BankQuoteDto ToDto(BankFxQuote q) => new(q.Id, q.SellCurrency, q.BuyCurrency, BankMoney.Format(q.SellAmountMinor, q.SellCurrency),
        BankMoney.Format(q.BuyAmountMinor, q.BuyCurrency), BankMoney.FormatRate(q.MidRate), BankMoney.FormatRate(q.CustomerRate),
        q.SpreadBasisPoints, BankMoney.Format(0, q.SellCurrency), q.ExpiresAtUtc, q.Provider);

    internal static BankCardDto ToDto(BankCard c, BankAccount a) => new(c.Id, c.AccountId, a.Number, c.HolderName, c.Form, c.Brand, c.Last4,
        $"{c.ExpiryMonth:00}/{c.ExpiryYear % 100:00}", c.Status, c.DailyLimitMinor is { } d ? BankMoney.Format(d, a.Currency) : null,
        c.MonthlyLimitMinor is { } m ? BankMoney.Format(m, a.Currency) : null, c.OnlinePayments, c.Contactless, a.Currency, c.CreatedAtUtc, c.Design);

    private async Task<BankTransferDto> ToDtoAsync(BankTransfer t, Membership m, bool withHistory, CancellationToken ct) =>
        await TransferDtoAsync(_db, t, withHistory,
            t.Status == BankTransferStates.PendingApproval && BankMemberRoles.CanApprove(m.Member.Role) && t.InitiatedByUserId != m.Member.UserId,
            t.Status == BankTransferStates.PendingApproval && (t.InitiatedByUserId == m.Member.UserId || BankMemberRoles.CanManageMembers(m.Member.Role)), ct);

    internal static async Task<BankTransferDto> TransferDtoAsync(IApplicationDbContext db, BankTransfer t, bool withHistory, bool needsMyApproval, bool canCancel, CancellationToken ct)
    {
        var from = await db.BankAccounts.AsNoTracking().Where(a => a.Id == t.FromAccountId).Select(a => a.Number).FirstAsync(ct);
        var to = t.ToAccountId is { } tid ? await db.BankAccounts.AsNoTracking().Where(a => a.Id == tid).Select(a => a.Number).FirstOrDefaultAsync(ct) : null;
        var beneficiary = t.BeneficiaryId is { } bid ? await db.BankBeneficiaries.AsNoTracking().Where(b => b.Id == bid).Select(b => b.Name).FirstOrDefaultAsync(ct) : null;
        var history = withHistory
            ? (await db.BankTransferEvents.AsNoTracking().Where(e => e.TransferId == t.Id).ToListAsync(ct))
                .OrderBy(e => e.CreatedAtUtc).Select(e => new BankTransferEventDto(e.FromStatus, e.ToStatus, e.Reason, e.ActorType, e.CreatedAtUtc)).ToList()
            : new List<BankTransferEventDto>();
        return new BankTransferDto(t.Id, t.Reference, t.CustomerId, t.Type, t.FromAccountId, from, to, beneficiary,
            BankMoney.Format(t.AmountMinor, t.Currency), t.Currency, BankMoney.Format(t.CreditAmountMinor, t.CreditCurrency), t.CreditCurrency,
            t.FxRate is { } r ? BankMoney.FormatRate(r) : null, BankMoney.Format(t.FeeMinor, t.Currency), t.Description, t.Status, t.StatusReason,
            t.Rail, t.ProviderReference, t.TransactionId, needsMyApproval, canCancel, t.CreatedAtUtc, t.CompletedAtUtc, history,
            t.CryptoNetwork, t.CryptoAddress);
    }

    private string? Currency(string? code, CmsValidationErrors errors, string field)
    {
        var c = (code ?? string.Empty).Trim().ToUpperInvariant();
        if (!_options.Currencies.Contains(c)) { errors.AddOnce(field, $"Choose one of {string.Join(", ", _options.Currencies)}."); return null; }
        return c;
    }

    internal static string? Text(string? value, int min, int max, CmsValidationErrors errors, string field, bool required)
    {
        var v = value?.Trim();
        if (string.IsNullOrEmpty(v))
        {
            if (required) errors.AddOnce(field, "Required.");
            return null;
        }
        if (v.Length < min || v.Length > max) { errors.AddOnce(field, $"Use {min} to {max} characters."); return null; }
        if (v.Any(char.IsControl)) { errors.AddOnce(field, "Remove control characters."); return null; }
        return v;
    }

    private static DateOnly? ParseDate(string? text) =>
        DateOnly.TryParseExact(text ?? string.Empty, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d : null;

    private static (DateTime?, DateTime?) Range(string? from, string? to) =>
        (ParseDate(from)?.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc), ParseDate(to)?.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc));
}
