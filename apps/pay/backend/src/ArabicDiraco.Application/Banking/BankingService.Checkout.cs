using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>
/// Hosted checkouts on payment links: card and Wero through Mollie or Stripe. The payer picks a method on Diraco Diro,
/// is sent to the provider's own payment page and comes back to Diro. Nothing is booked until the provider says the
/// payment is paid (its webhook, or the payer's return, whichever comes first; both read the status from the provider).
/// Then the business's account is credited with the amount minus the acceptance fee, like every other link payment.
/// </summary>
public sealed partial class BankingService
{
    private bool HostedEnabled(string provider) => provider switch
    {
        HostedProviders.Mollie => _checkoutOptions.Mollie.Enabled,
        HostedProviders.Stripe => _checkoutOptions.Stripe.Enabled,
        _ => false
    };

    private IHostedCheckoutClient? HostedClient(string provider) =>
        HostedEnabled(provider) ? _checkouts.FirstOrDefault(c => c.Provider == provider) : null;

    /// <summary>The provider that takes this method in this currency: the configured one first, else any that is on.</summary>
    private IHostedCheckoutClient? HostedFor(string method, string currency)
    {
        var preferred = method == LinkMethods.Wero ? _checkoutOptions.WeroProvider : _checkoutOptions.CardProvider;
        return _checkouts.Where(c => HostedEnabled(c.Provider) && c.Supports(method, currency))
            .OrderBy(c => c.Provider == preferred ? 0 : 1).FirstOrDefault();
    }

    /// <summary>The methods a payer of this link can use, in the order Diro shows them.</summary>
    private List<BankLinkMethodDto> LinkMethodsFor(BankPaymentLink link)
    {
        var methods = new List<BankLinkMethodDto>();
        if (link.AcceptCard)
        {
            var card = HostedFor(LinkMethods.Card, link.Currency);
            methods.Add(new BankLinkMethodDto(LinkMethods.Card, card?.Provider ?? (UseHyperswitch ? "hyperswitch" : "sandbox"), card is not null));
            // Wero is a bank wallet: it goes with "card and bank" payments, euros only.
            if (HostedFor(LinkMethods.Wero, link.Currency) is { } wero) methods.Add(new BankLinkMethodDto(LinkMethods.Wero, wero.Provider, true));
        }
        if (link.AcceptCrypto) methods.Add(new BankLinkMethodDto(LinkMethods.Crypto, "diraco", false));
        return methods;
    }

    private async Task<BankCheckout?> CheckoutByKeyAsync(string code, string key, CancellationToken ct)
    {
        var c = (code ?? string.Empty).Trim().ToUpperInvariant();
        return await (from x in _db.BankCheckouts.AsNoTracking()
                      join l in _db.BankPaymentLinks.AsNoTracking() on x.LinkId equals l.Id
                      where x.IdempotencyKey == key && l.Code == c
                      select x).FirstOrDefaultAsync(ct);
    }

    /// <summary>
    /// Sends the payer to Mollie or Stripe. Checks the link and the payer like a direct payment, keeps the attempt, opens
    /// the provider's checkout with the attempt's key (a retry opens the same one) and answers with its address.
    /// </summary>
    private async Task<BankLinkReceiptDto> StartCheckoutAsync(string code, string method, BankLinkPayInput input, string key, CancellationToken ct)
    {
        var (link, customer) = await LinkForPayerAsync(code, false, ct);
        var status = PublicStatus(link, customer);
        if (status != LinkStatuses.Active)
            throw CmsException.Conflict("LINK_NOT_PAYABLE", status switch
            {
                LinkStatuses.Paid => "This link has already been paid.",
                LinkStatuses.Expired => "This link has expired. Ask for a new one.",
                LinkStatuses.Cancelled => "This link was cancelled. Ask for a new one.",
                _ => "This business can't take payments right now."
            });
        var account = await _db.BankAccounts.AsNoTracking().FirstAsync(a => a.Id == link.AccountId, ct);
        if (account.Status != BankAccountStatuses.Active) throw CmsException.Conflict("LINK_NOT_PAYABLE", "This business can't take payments right now.");

        var errors = new CmsValidationErrors();
        if (!link.AcceptCard) errors.AddOnce("method", method == LinkMethods.Wero ? "This link doesn't take Wero." : "This link doesn't take cards.");
        var client = HostedFor(method, link.Currency);
        if (client is null && errors.Count == 0)
            errors.AddOnce("method", method == LinkMethods.Wero
                ? (link.Currency == "EUR" ? "Wero isn't available right now." : "Wero only takes payments in euros.")
                : "Card payments aren't available right now.");
        var (payerName, payerEmail, amount) = await ValidatePayerAsync(link, input, errors, ct);
        if (errors.Count > 0) throw CmsException.Invalid("Check the payment.", errors);

        // A one-off link is kept for the payer who is paying it right now, so two people don't pay the same bill.
        if (!link.Reusable)
        {
            var since = DateTime.UtcNow.AddMinutes(-Math.Clamp(_checkoutOptions.ReserveMinutes, 1, 60));
            if (await _db.BankCheckouts.AnyAsync(x => x.LinkId == link.Id && x.Status == CheckoutStatuses.Open && x.CreatedAtUtc >= since, ct))
                throw CmsException.Conflict("LINK_BEING_PAID", "Someone is paying this link right now. Try again in a few minutes.");
        }

        var checkout = new BankCheckout
        {
            LinkId = link.Id, CustomerId = customer.Id, AccountId = account.Id, Provider = client!.Provider, Method = method,
            Reference = BankIdentifiers.Reference("CO"), Status = CheckoutStatuses.Open, AmountMinor = amount!.Value, Currency = link.Currency,
            PayerName = payerName!, PayerEmail = payerEmail, IdempotencyKey = key
        };
        _db.BankCheckouts.Add(checkout);
        try { await _db.SaveChangesAsync(ct); }
        catch (Exception e) when (_db.IsWriteConflict(e))
        {
            // A double click got here first: answer with that attempt.
            _db.DiscardChanges();
            return await SyncedCheckoutReceiptAsync((await CheckoutByKeyAsync(code, key, ct))!, ct);
        }

        var diro = _checkoutOptions.ReturnBaseUrl.TrimEnd('/');
        var back = $"{diro}/l/{Uri.EscapeDataString(link.Code)}";
        var request = new HostedCheckoutRequest(checkout.Reference, $"diraco-{key}", checkout.AmountMinor, checkout.Currency, method,
            $"{link.Title} · {customer.DisplayName}", $"{back}/done?k={Uri.EscapeDataString(key)}", back,
            client.Provider == HostedProviders.Mollie ? $"{_checkoutOptions.WebhookBaseUrl!.TrimEnd('/')}/api/v1/diraco-pay/webhooks/mollie" : null,
            payerEmail, new Dictionary<string, string> { ["diraco_link"] = link.Code, ["diraco_checkout"] = checkout.Reference });
        HostedCheckoutSession session;
        try
        {
            session = await client.CreateAsync(request, ct);
        }
        catch (Exception e) when (e is HostedCheckoutException or HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            checkout.Status = CheckoutStatuses.Failed;
            checkout.UpdatedAtUtc = DateTime.UtcNow;
            await _db.SaveChangesAsync(ct);
            var name = client.Provider == HostedProviders.Mollie ? "Mollie" : "Stripe";
            if (e is HostedCheckoutException { Status: >= 400 and < 500 } refused)
                throw CmsException.Conflict("PAYMENT_NOT_STARTED", $"{name} couldn't start this payment: {refused.Message}");
            throw new CmsException(503, "PAYMENT_PROVIDER_UNAVAILABLE", $"{name} can't be reached right now. Nothing was charged; try again.");
        }
        checkout.ProviderCheckoutId = session.Id;
        checkout.ProviderPaymentId = session.PaymentId;
        checkout.CheckoutUrl = session.CheckoutUrl;
        checkout.UpdatedAtUtc = DateTime.UtcNow;
        CmsAudit.Add(_db, _access.Context, "banking.link.checkout", "bank-payment-link", link.Id.ToString(),
            new { customer.Reference, link.Code, checkout = checkout.Reference, checkout.Provider, method, amount = BankMoney.Format(checkout.AmountMinor, checkout.Currency), checkout.Currency });
        await _db.SaveChangesAsync(ct);
        return await CheckoutReceiptAsync(checkout, ct);
    }

    /// <summary>
    /// Where a payer stands after Mollie or Stripe sent them back to Diro: <c>paid</c> (with the receipt), <c>pending</c>
    /// (still at the provider, or a bank method that confirms later), or <c>failed</c>/<c>canceled</c>/<c>expired</c>.
    /// </summary>
    public async Task<BankLinkReceiptDto> LinkPaymentStatusAsync(string code, string key, CancellationToken ct)
    {
        key = (key ?? string.Empty).Trim();
        if (key.Length is < 8 or > 100) throw CmsException.NotFound("The payment");
        if (await PreviousLinkPaymentAsync(code, key, ct) is { } paid) return paid;
        var checkout = await CheckoutByKeyAsync(code, key, ct) ?? throw CmsException.NotFound("The payment");
        return await SyncedCheckoutReceiptAsync(checkout, ct);
    }

    private async Task<BankLinkReceiptDto> SyncedCheckoutReceiptAsync(BankCheckout checkout, CancellationToken ct)
    {
        checkout = await SyncCheckoutAsync(checkout.Id, ct);
        if (checkout.PaymentId is { } pid) return await ReceiptAsync(await _db.BankLinkPayments.AsNoTracking().FirstAsync(p => p.Id == pid, ct), ct);
        return await CheckoutReceiptAsync(checkout, ct);
    }

    /// <summary>Reads the checkout's status from its provider and books it once paid. Safe to call any number of times.</summary>
    private async Task<BankCheckout> SyncCheckoutAsync(Guid checkoutId, CancellationToken ct)
    {
        var checkout = await _db.BankCheckouts.AsNoTracking().FirstAsync(c => c.Id == checkoutId, ct);
        if (CheckoutStatuses.IsFinal(checkout.Status) || checkout.ProviderCheckoutId is null) return checkout;
        var client = HostedClient(checkout.Provider);
        if (client is null) return checkout;
        HostedCheckoutSession session;
        try { session = await client.GetAsync(checkout.ProviderCheckoutId, ct); }
        catch (Exception e) when (e is HostedCheckoutException or HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            return checkout; // the provider can't be read right now: still pending, the webhook or a later look settles it
        }
        if (session.Status == CheckoutStatuses.Paid) await SettleCheckoutAsync(checkout.Id, session, ct);
        else if (CheckoutStatuses.IsFinal(session.Status))
        {
            var tracked = await _db.BankCheckouts.FirstAsync(c => c.Id == checkout.Id, ct);
            if (tracked.Status == CheckoutStatuses.Open)
            {
                tracked.Status = session.Status;
                tracked.CompletedAtUtc = DateTime.UtcNow;
                tracked.UpdatedAtUtc = DateTime.UtcNow;
                await _db.SaveChangesAsync(ct);
            }
        }
        return await _db.BankCheckouts.AsNoTracking().FirstAsync(c => c.Id == checkoutId, ct);
    }

    /// <summary>
    /// Books a paid checkout on the business's account. Once only: the checkout row and the ledger's idempotency key
    /// (<c>link:{link}:{key}</c>) both stop a second booking. The provider's amount must be the one DIRACO asked for.
    /// </summary>
    private async Task SettleCheckoutAsync(Guid checkoutId, HostedCheckoutSession session, CancellationToken ct)
    {
        var probe = await _db.BankCheckouts.AsNoTracking().FirstAsync(c => c.Id == checkoutId, ct);
        await _ledger.AtomicAsync(async () =>
        {
            await _ledger.LockAsync(ct, probe.AccountId);
            var checkout = await _db.BankCheckouts.FirstAsync(c => c.Id == checkoutId, ct);
            if (checkout.PaymentId is not null) return checkout.Id;
            if (session.AmountMinor != checkout.AmountMinor || !string.Equals(session.Currency, checkout.Currency, StringComparison.OrdinalIgnoreCase))
            {
                // Never book an amount DIRACO didn't ask for; operations look at it.
                checkout.Status = CheckoutStatuses.Failed;
                checkout.UpdatedAtUtc = DateTime.UtcNow;
                CmsAudit.Add(_db, _access.Context, "banking.link.checkout_mismatch", "bank-checkout", checkout.Id.ToString(),
                    new { checkout.Reference, checkout.Provider, session.Id, expected = checkout.AmountMinor, got = session.AmountMinor, session.Currency });
                return checkout.Id;
            }
            var link = await _db.BankPaymentLinks.FirstAsync(l => l.Id == checkout.LinkId, ct);
            var customer = await _db.BankCustomers.AsNoTracking().FirstAsync(c => c.Id == checkout.CustomerId, ct);
            var account = await _db.BankAccounts.FirstAsync(a => a.Id == checkout.AccountId, ct);
            // The payer has paid at the provider: the money is theirs to receive even if the link changed meanwhile.
            var payment = await BookLinkPaymentAsync(link, customer, account, checkout.Method, checkout.AmountMinor, checkout.PayerName, checkout.PayerEmail,
                checkout.IdempotencyKey, checkout.Provider, session.PaymentId ?? session.Id, "succeeded", null, null, null, ct);
            checkout.Status = CheckoutStatuses.Paid;
            checkout.PaymentId = payment.Id;
            checkout.ProviderPaymentId = session.PaymentId ?? checkout.ProviderPaymentId;
            checkout.CompletedAtUtc = DateTime.UtcNow;
            checkout.UpdatedAtUtc = DateTime.UtcNow;
            return checkout.Id;
        }, ct);
    }

    private async Task<BankLinkReceiptDto> CheckoutReceiptAsync(BankCheckout c, CancellationToken ct)
    {
        var link = await _db.BankPaymentLinks.AsNoTracking().FirstAsync(l => l.Id == c.LinkId, ct);
        var business = await _db.BankCustomers.AsNoTracking().Where(x => x.Id == c.CustomerId).Select(x => x.DisplayName).FirstAsync(ct);
        var status = c.Status == CheckoutStatuses.Open ? "pending" : c.Status;
        return new BankLinkReceiptDto(c.Reference, link.Code, link.Title, business, BankMoney.Format(c.AmountMinor, c.Currency), c.Currency, c.Method,
            null, null, null, c.ProviderPaymentId, c.PayerName, c.CreatedAtUtc, _options.Mode == BankingOptions.SandboxMode,
            status, c.Status == CheckoutStatuses.Open ? c.CheckoutUrl : null, c.Provider);
    }

    // ---------------------------------------------------------------- Webhooks

    /// <summary>
    /// Mollie's webhook carries only the payment id. The status is read back from Mollie with DIRACO's key, so a forged
    /// call can at most make DIRACO look. Unknown ids are answered too (Mollie retries otherwise) and kept as unmatched.
    /// </summary>
    public async Task<string> HandleMollieWebhookAsync(string? id, CancellationToken ct)
    {
        if (HostedClient(HostedProviders.Mollie) is null) throw CmsException.NotFound("The webhook");
        id = (id ?? string.Empty).Trim();
        if (id.Length is 0 or > 100) throw CmsException.Invalid("Send the payment id.");
        var checkout = await _db.BankCheckouts.AsNoTracking().FirstOrDefaultAsync(c => c.Provider == HostedProviders.Mollie && c.ProviderCheckoutId == id, ct);
        string outcome;
        string? status = null;
        if (checkout is null) outcome = "unmatched";
        else
        {
            var synced = await SyncCheckoutAsync(checkout.Id, ct);
            status = synced.Status;
            outcome = "matched";
        }
        await RecordProviderEventAsync(HostedProviders.Mollie, $"{id}:{status ?? "unknown"}:{DateTime.UtcNow:yyyyMMddHHmmss}", "payment.updated", id, status, outcome, ct);
        return outcome;
    }

    /// <summary>
    /// Stripe's webhook: the <c>Stripe-Signature</c> must match the endpoint secret and be recent. Each event is kept once.
    /// The checkout's status is then read from Stripe, not taken from the event body.
    /// </summary>
    public async Task<string> HandleStripeWebhookAsync(byte[] body, string? signature, CancellationToken ct)
    {
        if (HostedClient(HostedProviders.Stripe) is null) throw CmsException.NotFound("The webhook");
        if (!StripeWebhooks.Verify(_checkoutOptions.Stripe.WebhookSecret, body, signature, DateTimeOffset.UtcNow))
            throw new CmsException(401, "BAD_SIGNATURE", "The webhook signature doesn't match.");
        var hook = StripeWebhooks.Parse(body) ?? throw CmsException.Invalid("This isn't a Stripe event.");
        if (await _db.BankProviderEvents.AnyAsync(e => e.Provider == HostedProviders.Stripe && e.EventId == hook.Id, ct)) return "duplicate";
        var outcome = "ignored";
        string? status = null;
        if (hook.SessionId is { } sid && hook.Type.StartsWith("checkout.session.", StringComparison.Ordinal))
        {
            var checkout = await _db.BankCheckouts.AsNoTracking().FirstOrDefaultAsync(c => c.Provider == HostedProviders.Stripe && c.ProviderCheckoutId == sid, ct);
            if (checkout is null) outcome = "unmatched";
            else
            {
                status = (await SyncCheckoutAsync(checkout.Id, ct)).Status;
                outcome = "matched";
            }
        }
        return await RecordProviderEventAsync(HostedProviders.Stripe, hook.Id, hook.Type, hook.SessionId, status, outcome, ct) ? outcome : "duplicate";
    }

    private async Task<bool> RecordProviderEventAsync(string provider, string eventId, string type, string? objectId, string? status, string outcome, CancellationToken ct)
    {
        _db.BankProviderEvents.Add(new BankProviderEvent
        {
            Provider = provider, EventId = Cut(eventId, 100)!, EventType = Cut(type, 60)!, ObjectId = Cut(objectId, 100), ObjectStatus = Cut(status, 40), Outcome = outcome
        });
        try { await _db.SaveChangesAsync(ct); return true; }
        catch (Exception e) when (_db.IsWriteConflict(e)) { _db.DiscardChanges(); return false; }
    }
}
