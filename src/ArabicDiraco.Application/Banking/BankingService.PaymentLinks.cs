using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>
/// Getting paid: payment links and QR codes. A customer (usually a business) makes a link for a money account; a payer
/// opens it on Diraco Pay and pays by card or with crypto. The business receives the amount minus the acceptance fee.
/// In the sandbox no card network or crypto network is connected: paying is simulated, no card details are asked for,
/// and the money comes from the sandbox settlement account.
/// </summary>
public sealed partial class BankingService
{
    public static class LinkStatuses
    {
        public const string Active = "active", Paid = "paid", Cancelled = "cancelled", Expired = "expired";
    }

    public static readonly IReadOnlyList<string> LinkCryptoAssets = new[] { "USDC", "BTC", "ETH" };

    [GeneratedRegex(@"^[^@\s]{1,64}@[^@\s]{1,255}\.[A-Za-z]{2,}$")]
    private static partial Regex EmailPattern();

    public async Task<BankPaymentLinkDto> CreatePaymentLinkAsync(string reference, BankPaymentLinkInput input, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        RequireRole(m, BankMemberRoles.CanInitiate, "make payment links");
        RequireActive(m.Customer);
        var errors = new CmsValidationErrors();
        var title = Text(input.Title, 2, 80, errors, "title", true);
        var description = Text(input.Description, 0, 300, errors, "description", false);
        var account = input.AccountId is { } aid
            ? await _db.BankAccounts.AsNoTracking().FirstOrDefaultAsync(a => a.Id == aid && a.CustomerId == m.Customer.Id, ct)
            : null;
        if (account is null) errors.AddOnce("accountId", "Choose the account the money goes to.");
        else if (BankCrypto.IsCrypto(account.Currency)) errors.AddOnce("accountId", "Payments land on a money account (AED, EUR, USD or GBP).");
        else if (account.Status != BankAccountStatuses.Active) errors.AddOnce("accountId", "The account isn't active.");
        long? amount = null;
        if (account is not null && !string.IsNullOrWhiteSpace(input.Amount))
        {
            amount = BankMoney.Parse(input.Amount, account.Currency, out var amountError);
            if (amount is null || amount <= 0) errors.AddOnce("amount", amountError ?? "Enter an amount above zero, or leave it empty so the payer types it.");
        }
        if (!input.AcceptCard && !input.AcceptCrypto) errors.AddOnce("acceptCard", "Accept card, crypto or both.");
        if (input.ExpiresInDays is { } days && (days < 1 || days > 365)) errors.AddOnce("expiresInDays", "Use 1 to 365 days, or leave it empty.");
        if (await _db.BankPaymentLinks.CountAsync(l => l.CustomerId == m.Customer.Id && l.Status == LinkStatuses.Active, ct) >= 500)
            errors.AddOnce("title", "A customer can have up to 500 active links. Cancel some first.");
        if (errors.Count > 0) throw CmsException.Invalid("Check the payment link.", errors);

        var link = new BankPaymentLink
        {
            CustomerId = m.Customer.Id, AccountId = account!.Id, Code = BankIdentifiers.Reference("L", 10)[2..], Title = title!, Description = description,
            AmountMinor = amount, Currency = account.Currency, Reusable = input.Reusable, AcceptCard = input.AcceptCard, AcceptCrypto = input.AcceptCrypto,
            ExpiresAtUtc = input.ExpiresInDays is { } d ? DateTime.UtcNow.AddDays(d) : null, CreatedById = m.Member.UserId
        };
        _db.BankPaymentLinks.Add(link);
        CmsAudit.Add(_db, _access.Context, "banking.link.create", "bank-payment-link", link.Id.ToString(),
            new { m.Customer.Reference, link.Code, link.Title, amount = amount is { } a ? BankMoney.Format(a, link.Currency) : null, link.Currency, link.Reusable });
        await _db.SaveChangesAsync(ct);
        return LinkDto(link, account.Number);
    }

    public async Task<List<BankPaymentLinkDto>> PaymentLinksAsync(string reference, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        var links = await (from l in _db.BankPaymentLinks.AsNoTracking()
                           join a in _db.BankAccounts.AsNoTracking() on l.AccountId equals a.Id
                           where l.CustomerId == m.Customer.Id
                           orderby l.CreatedAtUtc descending
                           select new { l, a.Number }).Take(200).ToListAsync(ct);
        return links.Select(x => LinkDto(x.l, x.Number)).ToList();
    }

    public async Task<BankPaymentLinkDto> CancelPaymentLinkAsync(string reference, Guid id, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        RequireRole(m, BankMemberRoles.CanInitiate, "cancel payment links");
        var link = await _db.BankPaymentLinks.FirstOrDefaultAsync(l => l.Id == id && l.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The payment link");
        if (link.Status == LinkStatuses.Active)
        {
            link.Status = LinkStatuses.Cancelled;
            link.UpdatedAtUtc = DateTime.UtcNow;
            CmsAudit.Add(_db, _access.Context, "banking.link.cancel", "bank-payment-link", link.Id.ToString(), new { m.Customer.Reference, link.Code });
            await _db.SaveChangesAsync(ct);
        }
        var number = await _db.BankAccounts.AsNoTracking().Where(a => a.Id == link.AccountId).Select(a => a.Number).FirstAsync(ct);
        return LinkDto(link, number);
    }

    /// <summary>Sales on the customer's links: totals per currency for today, 7 and 30 days, a 14-day series and the newest payments.</summary>
    public async Task<BankSalesDto> SalesAsync(string reference, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        var now = DateTime.UtcNow;
        var since = now.Date.AddDays(-29);
        var payments = await (from p in _db.BankLinkPayments.AsNoTracking()
                              join l in _db.BankPaymentLinks.AsNoTracking() on p.LinkId equals l.Id
                              where p.CustomerId == m.Customer.Id && p.CreatedAtUtc >= since
                              orderby p.CreatedAtUtc descending
                              select new { p, l.Title }).Take(5000).ToListAsync(ct);
        // Refunded sales don't count as sales (they still show in the list and in "recent", marked refunded).
        var recent = payments.Take(10).Select(x => PaymentDto(x.p, x.Title)).ToList();
        payments = payments.Where(x => x.p.RefundedMinor == 0).ToList();
        var totals = payments.GroupBy(x => x.p.Currency).OrderBy(g => g.Key).Select(g => new BankSalesTotalDto(g.Key,
            BankMoney.Format(g.Where(x => x.p.CreatedAtUtc >= now.Date).Sum(x => x.p.AmountMinor), g.Key),
            BankMoney.Format(g.Where(x => x.p.CreatedAtUtc >= now.Date.AddDays(-6)).Sum(x => x.p.AmountMinor), g.Key),
            BankMoney.Format(g.Sum(x => x.p.AmountMinor), g.Key), g.Count(),
            BankMoney.Format(g.Sum(x => x.p.AmountMinor - x.p.FeeMinor), g.Key))).ToList();
        var days = new List<BankSalesDayDto>();
        foreach (var currency in payments.Select(x => x.p.Currency).Distinct().OrderBy(c => c))
            for (var i = 13; i >= 0; i--)
            {
                var day = now.Date.AddDays(-i);
                var list = payments.Where(x => x.p.Currency == currency && x.p.CreatedAtUtc >= day && x.p.CreatedAtUtc < day.AddDays(1)).ToList();
                days.Add(new BankSalesDayDto(DateOnly.FromDateTime(day), currency, BankMoney.Format(list.Sum(x => x.p.AmountMinor), currency), list.Count));
            }
        var active = await _db.BankPaymentLinks.CountAsync(l => l.CustomerId == m.Customer.Id && l.Status == LinkStatuses.Active, ct);
        return new BankSalesDto(totals, days, recent, active);
    }

    public async Task<BankPage<BankLinkPaymentDto>> LinkPaymentsAsync(string reference, Guid? linkId, int page, int pageSize, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        page = Math.Clamp(page, 1, 10_000);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var query = from p in _db.BankLinkPayments.AsNoTracking()
                    join l in _db.BankPaymentLinks.AsNoTracking() on p.LinkId equals l.Id
                    where p.CustomerId == m.Customer.Id && (linkId == null || p.LinkId == linkId)
                    select new { p, l.Title };
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(x => x.p.CreatedAtUtc).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return new BankPage<BankLinkPaymentDto>(items.Select(x => PaymentDto(x.p, x.Title)).ToList(), total, page, pageSize);
    }

    /// <summary>What a payer sees when they open a link. Unknown code: not found. No account number or customer data.</summary>
    public async Task<BankPublicLinkDto> PublicLinkAsync(string code, CancellationToken ct)
    {
        var (link, customer) = await LinkForPayerAsync(code, false, ct);
        var crypto = new List<BankCryptoPriceDto>();
        if (link.AcceptCrypto)
            foreach (var asset in LinkCryptoAssets.Where(_options.Currencies.Contains))
                crypto.Add(new BankCryptoPriceDto(asset, BankCrypto.Networks[asset],
                    link.AmountMinor is { } a ? await CryptoAmountAsync(a, link.Currency, asset, ct) : null));
        return new BankPublicLinkDto(link.Code, link.Title, link.Description, customer.DisplayName,
            link.AmountMinor is { } amount ? BankMoney.Format(amount, link.Currency) : null, link.Currency, link.Reusable,
            link.AcceptCard, link.AcceptCrypto, PublicStatus(link, customer), crypto, _options.Mode == BankingOptions.SandboxMode, LinkMethodsFor(link));
    }

    /// <summary>
    /// A payer pays a link. Sandbox only: no card network or crypto network is connected, no card details are asked for,
    /// and the money comes from the sandbox settlement account. A retry with the same key returns the first payment.
    /// </summary>
    public async Task<BankLinkReceiptDto> PayLinkAsync(string code, BankLinkPayInput input, CancellationToken ct)
    {
        if (_options.Mode != BankingOptions.SandboxMode) throw CmsException.Forbidden("Paying links is only simulated in the sandbox for now.");
        var key = (input.IdempotencyKey ?? string.Empty).Trim();
        if (key.Length is < 8 or > 100) throw CmsException.Invalid("Send an idempotency key (8 to 100 characters).", new { idempotencyKey = "Required." });
        var previous = await PreviousLinkPaymentAsync(code, key, ct);
        if (previous is not null) return previous;
        // A payer already sent to Mollie or Stripe with this key: the same checkout again, never a second one.
        if (await CheckoutByKeyAsync(code, key, ct) is { } started) return await SyncedCheckoutReceiptAsync(started, ct);

        var (probe, _) = await LinkForPayerAsync(code, false, ct);
        var chosen = (input.Method ?? string.Empty).Trim().ToLowerInvariant();
        if (chosen == LinkMethods.Wero || (chosen == LinkMethods.Card && HostedFor(LinkMethods.Card, probe.Currency) is not null))
            return await StartCheckoutAsync(code, chosen, input, key, ct);
        var paymentId = await _ledger.AtomicAsync(async () =>
        {
            await _ledger.LockAsync(ct, probe.AccountId);
            var (link, customer) = await LinkForPayerAsync(code, true, ct);
            var status = PublicStatus(link, customer);
            if (status != LinkStatuses.Active)
                throw CmsException.Conflict("LINK_NOT_PAYABLE", status switch
                {
                    LinkStatuses.Paid => "This link has already been paid.",
                    LinkStatuses.Expired => "This link has expired. Ask for a new one.",
                    LinkStatuses.Cancelled => "This link was cancelled. Ask for a new one.",
                    _ => "This business can't take payments right now."
                });
            var account = await _db.BankAccounts.FirstAsync(a => a.Id == link.AccountId, ct);
            if (account.Status != BankAccountStatuses.Active) throw CmsException.Conflict("LINK_NOT_PAYABLE", "This business can't take payments right now.");

            var errors = new CmsValidationErrors();
            var method = (input.Method ?? string.Empty).Trim().ToLowerInvariant();
            if (method is not ("card" or "crypto")) errors.AddOnce("method", "Choose card, Wero or crypto.");
            else if (method == "card" && !link.AcceptCard) errors.AddOnce("method", "This link doesn't take cards.");
            else if (method == "crypto" && !link.AcceptCrypto) errors.AddOnce("method", "This link doesn't take crypto.");
            var (payerName, payerEmail, amount) = await ValidatePayerAsync(link, input, errors, ct);
            string? asset = null, network = null, cryptoAmount = null;
            if (method == "crypto")
            {
                asset = (input.Asset ?? string.Empty).Trim().ToUpperInvariant();
                if (!LinkCryptoAssets.Contains(asset) || !_options.Currencies.Contains(asset)) errors.AddOnce("asset", "Choose USDC, BTC or ETH.");
                else if ((network = BankCrypto.Network(asset, input.Network)) is null) errors.AddOnce("network", "Choose a network this asset moves on.");
            }
            if (errors.Count > 0) throw CmsException.Invalid("Check the payment.", errors);

            if (method == "crypto") cryptoAmount = await CryptoAmountAsync(amount!.Value, link.Currency, asset!, ct);
            // Card payments go through the self-hosted Hyperswitch switch when it is on. Its payment id is derived from the
            // link and the Pay site's key, so a retry (or a second attempt after a write conflict) finds the same payment
            // instead of charging again. Only a payment Hyperswitch reports as succeeded is posted to the ledger.
            HyperswitchPayment? switched = null;
            if (method == "card" && UseHyperswitch)
            {
                var switchId = HyperswitchWebhooks.StableId("dp_", $"link:{link.Id}:{key}");
                try
                {
                    switched = await _hyperswitch!.CreateSandboxCardPaymentAsync(switchId, amount!.Value, link.Currency,
                        $"{link.Title} ({link.Code})", new Dictionary<string, string> { ["diraco_link"] = link.Code, ["diraco_key"] = key }, ct);
                }
                catch (HyperswitchException e)
                {
                    throw CmsException.Conflict("PAYMENT_NOT_COMPLETED", $"The card payment didn't go through: {e.Message}");
                }
                catch (Exception e) when (e is HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
                {
                    throw new CmsException(503, "PAYMENT_SWITCH_UNAVAILABLE", "The card payment service can't be reached. Nothing was charged or booked; try again.");
                }
                if (switched.Status != HyperswitchStatuses.Succeeded)
                    throw CmsException.Conflict("PAYMENT_NOT_COMPLETED", switched.Status == HyperswitchStatuses.Failed
                        ? $"The card was declined{(switched.ErrorMessage is { Length: > 0 } m ? $": {m}" : ".")}"
                        : $"The card payment isn't complete yet (status {switched.Status}). Nothing was booked; try again in a moment.");
            }
            var payment = await BookLinkPaymentAsync(link, customer, account, method, amount!.Value, payerName!, payerEmail, key,
                switched is null ? "sandbox" : "hyperswitch",
                switched?.PaymentId ?? (method == "crypto" ? BankCrypto.SandboxTxHash(network!) : BankIdentifiers.Reference("AUTH", 10)),
                switched?.Status ?? HyperswitchStatuses.Succeeded, asset, network, cryptoAmount, ct);
            return payment.Id;
        }, ct);
        var saved = await _db.BankLinkPayments.AsNoTracking().FirstAsync(p => p.Id == paymentId, ct);
        return await ReceiptAsync(saved, ct);
    }

    /// <summary>The payer's name, email and the amount (the link's, or the one they typed), checked.</summary>
    private async Task<(string? PayerName, string? PayerEmail, long? Amount)> ValidatePayerAsync(BankPaymentLink link, BankLinkPayInput input,
        CmsValidationErrors errors, CancellationToken ct)
    {
        var payerName = Text(input.PayerName, 2, 140, errors, "payerName", true);
        var payerEmail = string.IsNullOrWhiteSpace(input.PayerEmail) ? null : input.PayerEmail.Trim().ToLowerInvariant();
        if (payerEmail is not null && (payerEmail.Length > 254 || !EmailPattern().IsMatch(payerEmail))) errors.AddOnce("payerEmail", "Check the email address.");
        var amount = link.AmountMinor;
        if (amount is null)
        {
            amount = BankMoney.Parse(input.Amount, link.Currency, out var amountError);
            if (amount is null || amount <= 0) { errors.AddOnce("amount", amountError ?? "Enter an amount above zero."); amount = null; }
        }
        if (amount is { } a0)
        {
            var rate = (await _fx.GetRateAsync(link.Currency, _options.ReportingCurrency, ct)).Rate;
            if (BankMoney.Convert(a0, link.Currency, rate, _options.ReportingCurrency) > BankMoney.ToMinor(_options.SandboxFundingLimit, _options.ReportingCurrency))
                errors.AddOnce("amount", $"A sandbox payment can be worth at most {_options.SandboxFundingLimit:N0} {_options.ReportingCurrency}.");
        }
        return (payerName, payerEmail, amount);
    }

    /// <summary>
    /// Books a payment on a link: the settlement account pays the amount, the business's account receives it minus the
    /// acceptance fee, Diraco keeps the fee. Runs inside the ledger's atomic block, with the business account locked.
    /// </summary>
    private async Task<BankLinkPayment> BookLinkPaymentAsync(BankPaymentLink link, BankCustomer customer, BankAccount account, string method, long amount,
        string payerName, string? payerEmail, string key, string provider, string providerReference, string providerStatus,
        string? asset, string? network, string? cryptoAmount, CancellationToken ct)
    {
        var bps = method == LinkMethods.Crypto ? _options.LinkCryptoFeeBasisPoints : _options.LinkCardFeeBasisPoints;
        var fee = (amount * bps + 5_000) / 10_000;
        var payment = new BankLinkPayment
        {
            LinkId = link.Id, CustomerId = customer.Id, AccountId = account.Id, Reference = BankIdentifiers.Reference("LP"),
            AmountMinor = amount, FeeMinor = fee, Currency = link.Currency, Method = method, CryptoAsset = asset, CryptoAmount = cryptoAmount,
            CryptoNetwork = network, ProviderReference = providerReference, Provider = provider, ProviderStatus = providerStatus,
            PayerName = payerName, PayerEmail = payerEmail, IdempotencyKey = key
        };
        var settlement = await _ledger.SystemAccountAsync(BankSystemAccounts.Settlement, link.Currency, ct);
        var lines = new List<BankPostingLine>
        {
            new(settlement, -amount),
            new(account, amount - fee, $"{link.Title} · {payerName}")
        };
        if (fee > 0) lines.Add(new BankPostingLine(await _ledger.SystemAccountAsync(BankSystemAccounts.Fees, link.Currency, ct), fee));
        var via = provider switch
        {
            "sandbox" => "sandbox", "hyperswitch" => "Hyperswitch sandbox", HostedProviders.Mollie => "Mollie", HostedProviders.Stripe => "Stripe", _ => provider
        };
        var tx = await _ledger.Post(BankTransactionKinds.LinkPayment, $"Payment link {link.Code}: {link.Title} ({method}, {via})",
            $"link:{link.Id}:{key}", lines, null, ct);
        payment.TransactionId = tx.Id;
        _db.BankLinkPayments.Add(payment);
        link.PaymentCount++;
        link.PaidMinor += amount;
        if (!link.Reusable) link.Status = LinkStatuses.Paid;
        link.UpdatedAtUtc = DateTime.UtcNow;
        _engine.StagePosted(tx);
        var how = method switch { LinkMethods.Wero => "Wero", LinkMethods.Crypto => "crypto", _ => "card" };
        _engine.Notify(customer.Id, null, "link.paid", "Payment received",
            $"{payerName} paid {BankMoney.Format(amount, link.Currency)} {link.Currency} on \"{link.Title}\" by {how} ({via}).", "/sales");
        CmsAudit.Add(_db, _access.Context, "banking.link.paid", "bank-payment-link", link.Id.ToString(),
            new { customer.Reference, link.Code, payment = payment.Reference, amount = BankMoney.Format(amount, link.Currency), link.Currency, method, provider });
        return payment;
    }

    /// <summary>The receipt of a link payment, for the payer who made it (the Pay site asks with the payment's key).</summary>
    private async Task<BankLinkReceiptDto?> PreviousLinkPaymentAsync(string code, string key, CancellationToken ct)
    {
        var p = await (from x in _db.BankLinkPayments.AsNoTracking()
                       join l in _db.BankPaymentLinks.AsNoTracking() on x.LinkId equals l.Id
                       where x.IdempotencyKey == key && l.Code == code
                       select x).FirstOrDefaultAsync(ct);
        return p is null ? null : await ReceiptAsync(p, ct);
    }

    private async Task<BankLinkReceiptDto> ReceiptAsync(BankLinkPayment p, CancellationToken ct)
    {
        var link = await _db.BankPaymentLinks.AsNoTracking().FirstAsync(l => l.Id == p.LinkId, ct);
        var business = await _db.BankCustomers.AsNoTracking().Where(c => c.Id == p.CustomerId).Select(c => c.DisplayName).FirstAsync(ct);
        return new BankLinkReceiptDto(p.Reference, link.Code, link.Title, business, BankMoney.Format(p.AmountMinor, p.Currency), p.Currency, p.Method,
            p.CryptoAsset, p.CryptoAmount, p.CryptoNetwork, p.ProviderReference, p.PayerName, p.CreatedAtUtc, _options.Mode == BankingOptions.SandboxMode,
            "paid", null, p.Provider);
    }

    private async Task<(BankPaymentLink Link, BankCustomer Customer)> LinkForPayerAsync(string code, bool track, CancellationToken ct)
    {
        var c = (code ?? string.Empty).Trim().ToUpperInvariant();
        if (c.Length is < 6 or > 16) throw CmsException.NotFound("The payment link");
        var links = track ? _db.BankPaymentLinks : _db.BankPaymentLinks.AsNoTracking();
        var link = await links.FirstOrDefaultAsync(l => l.Code == c, ct) ?? throw CmsException.NotFound("The payment link");
        var customer = await _db.BankCustomers.AsNoTracking().FirstAsync(x => x.Id == link.CustomerId, ct);
        return (link, customer);
    }

    private static string PublicStatus(BankPaymentLink link, BankCustomer customer) =>
        link.Status != LinkStatuses.Active ? link.Status
        : link.ExpiresAtUtc is { } e && e <= DateTime.UtcNow ? LinkStatuses.Expired
        : customer.Status != BankCustomerStatuses.Active ? "unavailable"
        : LinkStatuses.Active;

    private async Task<string> CryptoAmountAsync(long amountMinor, string currency, string asset, CancellationToken ct)
    {
        var rate = (await _fx.GetRateAsync(currency, asset, ct)).Rate;
        return BankMoney.Format(BankMoney.Convert(amountMinor, currency, rate, asset), asset);
    }

    private static BankPaymentLinkDto LinkDto(BankPaymentLink l, string accountNumber) => new(l.Id, l.Code, l.Title, l.Description,
        l.AmountMinor is { } a ? BankMoney.Format(a, l.Currency) : null, l.Currency, l.AccountId, accountNumber, l.Reusable, l.AcceptCard,
        l.AcceptCrypto, l.Status == LinkStatuses.Active && l.ExpiresAtUtc is { } e && e <= DateTime.UtcNow ? LinkStatuses.Expired : l.Status,
        l.PaymentCount, BankMoney.Format(l.PaidMinor, l.Currency), l.ExpiresAtUtc, l.CreatedAtUtc);

    private static BankLinkPaymentDto PaymentDto(BankLinkPayment p, string title) => new(p.Id, p.Reference, p.LinkId, title,
        BankMoney.Format(p.AmountMinor, p.Currency), BankMoney.Format(p.FeeMinor, p.Currency), BankMoney.Format(p.AmountMinor - p.FeeMinor, p.Currency),
        p.Currency, p.Method, p.CryptoAsset, p.CryptoAmount, p.CryptoNetwork, p.ProviderReference, p.PayerName, p.PayerEmail, p.CreatedAtUtc,
        p.Provider, p.ProviderStatus, p.RefundedMinor > 0 ? BankMoney.Format(p.RefundedMinor, p.Currency) : null, p.RefundReference, p.RefundedAtUtc);
}
