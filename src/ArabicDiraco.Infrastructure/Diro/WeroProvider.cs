using ArabicDiraco.Application.Diro;

namespace ArabicDiraco.Infrastructure.Diro;

/// <summary>
/// Wero straight through the European Payments Initiative. Not built: EPI's merchant API is only given to acquirers
/// and merchants under contract, and DIRO has no such agreement or specification. This adapter therefore never
/// reports itself as configured and refuses every call; it does not pretend to take a Wero payment.
/// Wero payments are taken today through an acquirer that offers Wero: Mollie (method <c>wero</c>) or Stripe
/// (payment method type <c>wero</c>), chosen with <c>Diro:Wero:Route</c>.
/// </summary>
public sealed class WeroDirectProvider : IDiroPaymentProvider
{
    public const string NotAvailable =
        "Direct Wero (EPI) isn't built: it needs an EPI merchant or acquirer agreement and its API specification. Wero runs through Mollie or Stripe.";

    public string Name => DiroProviders.Wero;
    public bool IsConfigured(string mode) => false;

    private static ProviderException No() => new(NotAvailable, 501, "wero_direct_unavailable");

    public Task<ProviderPayment> CreatePaymentAsync(ProviderCreateRequest request, CancellationToken ct) => throw No();
    public Task<ProviderPayment> GetPaymentAsync(string mode, string paymentId, string? checkoutId, CancellationToken ct) => throw No();
    public Task<ProviderPayment> CancelPaymentAsync(string mode, string paymentId, string? checkoutId, CancellationToken ct) => throw No();
    public Task<ProviderRefund> RefundPaymentAsync(string mode, string paymentId, long amountMinor, string currency, string idempotencyKey, string? reason, CancellationToken ct) => throw No();
    public Task<ProviderRefund> GetRefundAsync(string mode, string paymentId, string refundId, CancellationToken ct) => throw No();
    public Task<IReadOnlyList<ProviderMethod>> GetAvailableMethodsAsync(string mode, long? amountMinor, string currency, CancellationToken ct) =>
        Task.FromResult<IReadOnlyList<ProviderMethod>>(Array.Empty<ProviderMethod>());
    public ProviderWebhook? VerifyWebhook(IReadOnlyDictionary<string, string> headers, byte[] body) => null;
}
