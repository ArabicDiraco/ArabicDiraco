using System.Reflection;
using System.Text;
using ArabicDiraco.Application.Diro;
using Microsoft.Extensions.Options;
using Stripe;
using Stripe.Checkout;

namespace ArabicDiraco.Infrastructure.Diro;

/// <summary>
/// Stripe through its official .NET SDK (Stripe.net). Two flows: a hosted Checkout Session (cards with Apple Pay and
/// Google Pay where the payer's device offers them, plus the methods switched on in the Stripe Dashboard) and a
/// PaymentIntent for the Payment Element in an app or site. Webhooks are verified with Stripe's signing secret.
/// </summary>
public sealed class StripeProvider : IDiroPaymentProvider
{
    private readonly HttpClient _http;
    private readonly DiroOptions _options;

    public StripeProvider(HttpClient http, IOptions<DiroOptions> options)
    {
        _http = http;
        _options = options.Value;
    }

    public string Name => DiroProviders.Stripe;

    public bool IsConfigured(string mode) =>
        !string.IsNullOrWhiteSpace(_options.Stripe.Key(mode)) && (mode == DiroModes.Test || _options.LiveApproved);

    private StripeClient Client(string mode)
    {
        var key = _options.Stripe.Key(mode);
        if (string.IsNullOrWhiteSpace(key) || !IsConfigured(mode)) throw new ProviderException($"Stripe isn't set up for {mode} mode.", 503, "not_configured");
        var o = new StripeClientOptions { ApiKey = key, HttpClient = new SystemNetHttpClient(_http) };
        if (!string.IsNullOrWhiteSpace(_options.Stripe.BaseUrl)) o.ApiBase = _options.Stripe.BaseUrl.TrimEnd('/');
        return new StripeClient(o);
    }

    // DIRO method id <-> Stripe payment method type. Apple Pay and Google Pay are card wallets at Stripe.
    public static string ToStripeType(string diro) => diro switch
    {
        "applepay" or "googlepay" => "card", "przelewy24" => "p24", _ => diro
    };

    public static string ToDiroMethod(string stripe) => stripe switch
    {
        "apple_pay" => "applepay", "google_pay" => "googlepay", "p24" => "przelewy24", _ => stripe
    };

    public async Task<ProviderPayment> CreatePaymentAsync(ProviderCreateRequest r, CancellationToken ct)
    {
        var client = Client(r.Mode);
        var metadata = new Dictionary<string, string>(r.Metadata) { ["diro_payment"] = r.InternalId };
        var request = new RequestOptions { IdempotencyKey = r.IdempotencyKey };
        try
        {
            if (r.Flow == "elements")
            {
                var o = new PaymentIntentCreateOptions
                {
                    Amount = r.AmountMinor, Currency = r.Currency.ToLowerInvariant(), Description = r.Description, Metadata = metadata,
                    ReceiptEmail = r.CustomerEmail
                };
                if (r.Method is null) o.AutomaticPaymentMethods = new PaymentIntentAutomaticPaymentMethodsOptions { Enabled = true };
                else o.AllowedPaymentMethodTypes = new List<string> { ToStripeType(r.Method) };
                var pi = await new PaymentIntentService(client).CreateAsync(o, request, ct);
                return Map(pi, null, Array.Empty<Dispute>());
            }

            var s = new SessionCreateOptions
            {
                Mode = "payment",
                ClientReferenceId = r.InternalId,
                SuccessUrl = r.ReturnUrl,
                CancelUrl = r.ReturnUrl,
                CustomerEmail = r.CustomerEmail,
                Metadata = metadata,
                // Stripe allows 30 minutes to 24 hours.
                ExpiresAt = Clamp(r.ExpiresAtUtc),
                PaymentIntentData = new SessionPaymentIntentDataOptions { Description = r.Description, Metadata = metadata },
                LineItems = new List<SessionLineItemOptions>
                {
                    new()
                    {
                        Quantity = 1,
                        PriceData = new SessionLineItemPriceDataOptions
                        {
                            Currency = r.Currency.ToLowerInvariant(), UnitAmount = r.AmountMinor,
                            ProductData = new SessionLineItemPriceDataProductDataOptions { Name = r.Description }
                        }
                    }
                }
            };
            if (r.Method is not null) s.AllowedPaymentMethodTypes = new List<string> { ToStripeType(r.Method) };
            var session = await new SessionService(client).CreateAsync(s, request, ct);
            return Map(session, null, Array.Empty<Dispute>());
        }
        catch (StripeException e) { throw Wrap(e); }
    }

    private static DateTime Clamp(DateTime expires)
    {
        var now = DateTime.UtcNow;
        if (expires < now.AddMinutes(31)) return now.AddMinutes(31);
        if (expires > now.AddHours(23)) return now.AddHours(23);
        return expires;
    }

    public async Task<ProviderPayment> GetPaymentAsync(string mode, string paymentId, string? checkoutId, CancellationToken ct)
    {
        var client = Client(mode);
        try
        {
            Session? session = null;
            PaymentIntent? pi = null;
            var expand = new List<string> { "latest_charge" };
            if (checkoutId is not null || paymentId.StartsWith("cs_", StringComparison.Ordinal))
            {
                session = await new SessionService(client).GetAsync(checkoutId ?? paymentId, new SessionGetOptions { Expand = new List<string> { "payment_intent.latest_charge" } }, null, ct);
                pi = session.PaymentIntent;
            }
            else pi = await new PaymentIntentService(client).GetAsync(paymentId, new PaymentIntentGetOptions { Expand = expand }, null, ct);
            var disputes = pi is null ? new List<Dispute>() : (await new DisputeService(client).ListAsync(new DisputeListOptions { PaymentIntent = pi.Id, Limit = 100 }, null, ct)).Data;
            return session is not null ? Map(session, pi, disputes) : Map(pi!, pi!.LatestCharge, disputes);
        }
        catch (StripeException e) { throw Wrap(e); }
    }

    public async Task<ProviderPayment> CancelPaymentAsync(string mode, string paymentId, string? checkoutId, CancellationToken ct)
    {
        var client = Client(mode);
        try
        {
            if (checkoutId is not null || paymentId.StartsWith("cs_", StringComparison.Ordinal))
            {
                var service = new SessionService(client);
                var session = await service.GetAsync(checkoutId ?? paymentId, null, null, ct);
                if (session.Status != "open") throw new ProviderException("Stripe says this checkout can't be cancelled any more.", 422, "not_cancelable");
                await service.ExpireAsync(session.Id, null, null, ct);
                return await GetPaymentAsync(mode, paymentId, session.Id, ct);
            }
            var pi = await new PaymentIntentService(client).CancelAsync(paymentId, null, null, ct);
            return Map(pi, null, Array.Empty<Dispute>());
        }
        catch (StripeException e) { throw Wrap(e); }
    }

    public async Task<ProviderRefund> RefundPaymentAsync(string mode, string paymentId, long amountMinor, string currency, string idempotencyKey, string? reason, CancellationToken ct)
    {
        var client = Client(mode);
        try
        {
            var intent = paymentId;
            if (paymentId.StartsWith("cs_", StringComparison.Ordinal))
                intent = (await new SessionService(client).GetAsync(paymentId, null, null, ct)).PaymentIntentId
                    ?? throw new ProviderException("This checkout has no payment to refund.", 422, "no_payment");
            var o = new RefundCreateOptions { PaymentIntent = intent, Amount = amountMinor, Metadata = new Dictionary<string, string> { ["diro_refund"] = idempotencyKey } };
            if (reason is "duplicate" or "fraudulent" or "requested_by_customer") o.Reason = reason;
            return MapRefund(await new RefundService(client).CreateAsync(o, new RequestOptions { IdempotencyKey = idempotencyKey }, ct));
        }
        catch (StripeException e) { throw Wrap(e); }
    }

    public async Task<ProviderRefund> GetRefundAsync(string mode, string paymentId, string refundId, CancellationToken ct)
    {
        try { return MapRefund(await new RefundService(Client(mode)).GetAsync(refundId, null, null, ct)); }
        catch (StripeException e) { throw Wrap(e); }
    }

    // Currencies some methods are limited to at Stripe; the method itself has to be switched on for the account.
    private static readonly Dictionary<string, string[]> CurrencyLimits = new()
    {
        ["ideal"] = new[] { "EUR" }, ["bancontact"] = new[] { "EUR" }, ["eps"] = new[] { "EUR" }, ["giropay"] = new[] { "EUR" },
        ["przelewy24"] = new[] { "EUR", "PLN" }, ["blik"] = new[] { "PLN" }, ["sepa_debit"] = new[] { "EUR" }, ["wero"] = new[] { "EUR" },
        ["twint"] = new[] { "CHF" }, ["swish"] = new[] { "SEK" }, ["mobilepay"] = new[] { "DKK", "EUR", "NOK", "SEK" },
        ["bacs_debit"] = new[] { "GBP" }, ["multibanco"] = new[] { "EUR" }, ["mb_way"] = new[] { "EUR" }, ["satispay"] = new[] { "EUR" }
    };

    private static readonly Dictionary<string, string> Names = new()
    {
        ["card"] = "Card", ["applepay"] = "Apple Pay", ["googlepay"] = "Google Pay", ["ideal"] = "iDEAL", ["bancontact"] = "Bancontact",
        ["przelewy24"] = "Przelewy24", ["sepa_debit"] = "SEPA Direct Debit", ["paypal"] = "PayPal", ["klarna"] = "Klarna", ["eps"] = "EPS",
        ["link"] = "Link", ["revolut_pay"] = "Revolut Pay", ["wero"] = "Wero"
    };

    /// <summary>
    /// The methods switched on and available in the account's default payment method configuration, read from Stripe.
    /// </summary>
    public async Task<IReadOnlyList<ProviderMethod>> GetAvailableMethodsAsync(string mode, long? amountMinor, string currency, CancellationToken ct)
    {
        StripeList<PaymentMethodConfiguration> configs;
        try { configs = await new PaymentMethodConfigurationService(Client(mode)).ListAsync(new PaymentMethodConfigurationListOptions { Limit = 20 }, null, ct); }
        catch (StripeException e) { throw Wrap(e); }
        var config = configs.Data.FirstOrDefault(c => c.IsDefault && c.Active) ?? configs.Data.FirstOrDefault(c => c.Active && c.Application is null);
        if (config is null) return Array.Empty<ProviderMethod>();
        return MethodsFrom(config, currency);
    }

    public static IReadOnlyList<ProviderMethod> MethodsFrom(PaymentMethodConfiguration config, string currency)
    {
        var list = new List<ProviderMethod>();
        foreach (var prop in typeof(PaymentMethodConfiguration).GetProperties(BindingFlags.Public | BindingFlags.Instance))
        {
            if (!prop.PropertyType.Name.StartsWith("PaymentMethodConfiguration", StringComparison.Ordinal)) continue;
            var value = prop.GetValue(config);
            if (value?.GetType().GetProperty("Available")?.GetValue(value) is not true) continue;
            var id = ToDiroMethod(Snake(prop.Name));
            if (CurrencyLimits.TryGetValue(id, out var currencies) && !currencies.Contains(currency)) continue;
            list.Add(new ProviderMethod(id, Names.TryGetValue(id, out var n) ? n : prop.Name, DiroProviders.Stripe, null, null, null));
        }
        return list;
    }

    private static string Snake(string pascal)
    {
        var sb = new StringBuilder();
        for (var i = 0; i < pascal.Length; i++)
        {
            if (char.IsUpper(pascal[i]) && i > 0) sb.Append('_');
            sb.Append(char.ToLowerInvariant(pascal[i]));
        }
        return sb.ToString();
    }

    public ProviderWebhook? VerifyWebhook(IReadOnlyDictionary<string, string> headers, byte[] body)
    {
        if (!headers.TryGetValue("stripe-signature", out var signature) || string.IsNullOrEmpty(signature)) return null;
        var json = Encoding.UTF8.GetString(body);
        foreach (var mode in new[] { DiroModes.Test, DiroModes.Live })
        {
            var secret = _options.Stripe.WebhookSecret(mode);
            if (string.IsNullOrEmpty(secret) || !IsConfigured(mode)) continue;
            Event e;
            try { e = EventUtility.ConstructEvent(json, signature, secret, 300, throwOnApiVersionMismatch: false); }
            catch (StripeException) { continue; }
            if (e.Livemode != (mode == DiroModes.Live)) return null;
            string? paymentId = null, checkoutId = null;
            switch (e.Data?.Object)
            {
                case Session s: checkoutId = s.Id; paymentId = s.PaymentIntentId; break;
                case PaymentIntent pi: paymentId = pi.Id; break;
                case Charge c: paymentId = c.PaymentIntentId; break;
                case Dispute d: paymentId = d.PaymentIntentId; break;
                case Refund r: paymentId = r.PaymentIntentId; break;
            }
            return new ProviderWebhook(e.Id, e.Type, paymentId, checkoutId, mode);
        }
        return null;
    }

    // ---------------------------------------------------------------- Mapping

    public static string MapIntentStatus(string status) => status switch
    {
        "succeeded" => DiroPaymentStatuses.Paid,
        "processing" => DiroPaymentStatuses.Processing,
        "requires_capture" => DiroPaymentStatuses.Authorized,
        "canceled" => DiroPaymentStatuses.Cancelled,
        _ => DiroPaymentStatuses.Pending // requires_payment_method, requires_confirmation, requires_action: the payer can still pay
    };

    private static ProviderPayment Map(Session s, PaymentIntent? pi, IReadOnlyList<Dispute> disputes)
    {
        string status, providerStatus;
        if (pi is not null && pi.Status is "succeeded" or "processing" or "requires_capture" or "canceled")
        {
            status = MapIntentStatus(pi.Status);
            providerStatus = $"pi:{pi.Status}";
        }
        else
        {
            providerStatus = $"session:{s.Status}/{s.PaymentStatus}";
            status = s.Status switch
            {
                "expired" => DiroPaymentStatuses.Expired,
                "complete" when s.PaymentStatus == "paid" => DiroPaymentStatuses.Paid,
                "complete" => DiroPaymentStatuses.Processing,
                _ => DiroPaymentStatuses.Pending
            };
        }
        var charge = pi?.LatestCharge;
        return new ProviderPayment(pi?.Id ?? s.Id, s.Id, status, providerStatus, s.Url, s.AmountTotal ?? 0, (s.Currency ?? "eur").ToUpperInvariant(),
            Method(charge), charge?.AmountRefunded ?? 0, ChargedBack(disputes), null, pi?.LastPaymentError?.Message, MapDisputes(disputes));
    }

    private static ProviderPayment Map(PaymentIntent pi, Charge? charge, IReadOnlyList<Dispute> disputes) =>
        new(pi.Id, null, MapIntentStatus(pi.Status), $"pi:{pi.Status}", null, pi.Amount, pi.Currency.ToUpperInvariant(), Method(charge),
            charge?.AmountRefunded ?? 0, ChargedBack(disputes), pi.ClientSecret, pi.LastPaymentError?.Message, MapDisputes(disputes));

    private static string? Method(Charge? c)
    {
        var d = c?.PaymentMethodDetails;
        if (d is null) return null;
        if (d.Type == "card" && d.Card?.Wallet?.Type is { } wallet) return ToDiroMethod(wallet);
        return ToDiroMethod(d.Type);
    }

    // Inquiries (warning_*) don't take money from the merchant, so only real disputes count.
    private static bool Inquiry(Dispute d) => d.Status.StartsWith("warning_", StringComparison.Ordinal);

    private static long ChargedBack(IReadOnlyList<Dispute> disputes) => disputes.Where(d => !Inquiry(d) && d.Status != "won").Sum(d => d.Amount);

    private static List<ProviderDispute> MapDisputes(IReadOnlyList<Dispute> disputes) =>
        disputes.Where(d => !Inquiry(d)).Select(d => new ProviderDispute(d.Id, d.Amount, d.Currency.ToUpperInvariant(), d.Status, d.Reason,
            Closed: d.Status is "won" or "lost", Won: d.Status == "won")).ToList();

    public static ProviderRefund MapRefund(Refund r)
    {
        var status = r.Status switch { "succeeded" => "succeeded", "failed" or "canceled" => "failed", _ => "pending" };
        return new ProviderRefund(r.Id, status, r.Amount, status == "failed" ? r.FailureReason ?? $"Stripe: {r.Status}" : null);
    }

    private static ProviderException Wrap(StripeException e) =>
        new($"Stripe: {e.StripeError?.Message ?? e.Message}", (int)e.HttpStatusCode, e.StripeError?.Code ?? "stripe_error");
}
