using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>
/// Refunds of link payments, and the signed events Hyperswitch sends back. A refund goes back to the payer the way they
/// paid: through Hyperswitch for a card payment it processed, simulated for a sandbox payment. Crypto payments can't be
/// refunded here yet: that needs the payer's own wallet address and a licensed crypto partner.
/// </summary>
public sealed partial class BankingService
{
    private bool UseHyperswitch => _hyperswitchOptions.Enabled && _hyperswitch is not null;

    /// <summary>
    /// Refunds a link payment in full: the business account gives back what it received, Diraco gives back its fee, and the
    /// payer gets the whole amount. Owners, admins and approvers only. A second refund of the same payment is refused.
    /// </summary>
    public async Task<BankLinkPaymentDto> RefundLinkPaymentAsync(string reference, Guid paymentId, BankLinkRefundInput input, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        RequireRole(m, BankMemberRoles.CanApprove, "refund payments");
        await WirelessSecurityHolds.RequireNoneAsync(_db, m.Member.UserId, ct);
        var errors = new CmsValidationErrors();
        var reason = Text(input.Reason, 0, 140, errors, "reason", false);
        if (errors.Count > 0) throw CmsException.Invalid("Check the refund.", errors);
        var probe = await _db.BankLinkPayments.AsNoTracking().FirstOrDefaultAsync(p => p.Id == paymentId && p.CustomerId == m.Customer.Id, ct)
            ?? throw CmsException.NotFound("The payment");

        await _ledger.AtomicAsync(async () =>
        {
            await _ledger.LockAsync(ct, probe.AccountId);
            var payment = await _db.BankLinkPayments.FirstAsync(p => p.Id == paymentId, ct);
            if (payment.RefundedMinor > 0) throw CmsException.Conflict("ALREADY_REFUNDED", "This payment was already refunded.");
            if (payment.Method == LinkMethods.Crypto)
                throw CmsException.Conflict("REFUND_NOT_AVAILABLE", "Crypto payments can't be refunded here yet: send the crypto back from your wallet.");
            if (payment.Provider == "hyperswitch" && !UseHyperswitch)
                throw CmsException.Conflict("REFUND_NOT_AVAILABLE", "The payment switch this payment went through isn't connected right now.");
            var hosted = payment.Provider is HostedProviders.Mollie or HostedProviders.Stripe ? HostedClient(payment.Provider) : null;
            if (payment.Provider is HostedProviders.Mollie or HostedProviders.Stripe && hosted is null)
                throw CmsException.Conflict("REFUND_NOT_AVAILABLE", "The payment provider this payment went through isn't connected right now.");

            var account = await _db.BankAccounts.FirstAsync(a => a.Id == payment.AccountId, ct);
            var settlement = await _ledger.SystemAccountAsync(BankSystemAccounts.Settlement, payment.Currency, ct);
            var net = payment.AmountMinor - payment.FeeMinor;
            var lines = new List<BankPostingLine>
            {
                new(account, -net, $"Refund {payment.Reference} · {payment.PayerName}"),
                new(settlement, payment.AmountMinor)
            };
            if (payment.FeeMinor > 0) lines.Add(new BankPostingLine(await _ledger.SystemAccountAsync(BankSystemAccounts.Fees, payment.Currency, ct), -payment.FeeMinor));
            // The ledger refuses this when the account no longer holds enough: nothing is refunded then.
            var tx = await _ledger.Post(BankTransactionKinds.LinkRefund, $"Refund of {payment.Reference}{(reason is null ? "" : $": {reason}")}",
                $"link-refund:{payment.Id}", lines, m.Member.UserId, ct, reversalOfId: payment.TransactionId);

            string status = HyperswitchStatuses.Succeeded;
            string? providerRef = null;
            if (payment.Provider == "hyperswitch")
            {
                // Last, so a refused refund rolls the ledger lines back. The refund id is derived from the payment: a retry
                // after a failed save finds the refund Hyperswitch already made instead of refunding twice.
                HyperswitchRefund refund;
                try
                {
                    refund = await _hyperswitch!.RefundAsync(HyperswitchWebhooks.StableId("dr_", $"refund:{payment.Id}"),
                        payment.ProviderReference!, payment.AmountMinor, reason ?? "requested_by_customer", ct);
                }
                catch (HyperswitchException e)
                {
                    throw CmsException.Conflict("REFUND_FAILED", $"The refund didn't go through: {e.Message}");
                }
                catch (Exception e) when (e is HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
                {
                    throw new CmsException(503, "PAYMENT_SWITCH_UNAVAILABLE", "The payment service can't be reached. Nothing was refunded; try again.");
                }
                if (refund.Status == HyperswitchStatuses.Failed)
                    throw CmsException.Conflict("REFUND_FAILED", $"The refund didn't go through{(refund.ErrorMessage is { Length: > 0 } msg ? $": {msg}" : ".")}");
                status = refund.Status;
                providerRef = refund.RefundId;
            }
            else if (hosted is not null)
            {
                // Mollie or Stripe: last, so a refused refund rolls the ledger lines back. The idempotency key is derived
                // from the payment, so a retry after a failed save gets the refund already made, not a second one.
                HostedRefund refund;
                try
                {
                    refund = await hosted.RefundAsync(payment.ProviderReference!, payment.AmountMinor, payment.Currency, $"diraco-refund-{payment.Id}", reason, ct);
                }
                catch (HostedCheckoutException e) when (e.Status is >= 400 and < 500)
                {
                    throw CmsException.Conflict("REFUND_FAILED", $"The refund didn't go through: {e.Message}");
                }
                catch (Exception e) when (e is HostedCheckoutException or HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
                {
                    throw new CmsException(503, "PAYMENT_PROVIDER_UNAVAILABLE", "The payment provider can't be reached. Nothing was refunded; try again.");
                }
                if (refund.Status == "failed") throw CmsException.Conflict("REFUND_FAILED", "The refund didn't go through.");
                status = refund.Status;
                providerRef = refund.Id;
            }
            payment.RefundedMinor = payment.AmountMinor;
            payment.RefundReference = BankIdentifiers.Reference("RF");
            payment.RefundProviderReference = providerRef;
            payment.RefundTransactionId = tx.Id;
            payment.RefundedAtUtc = DateTime.UtcNow;
            payment.ProviderStatus = status == HyperswitchStatuses.Succeeded ? "refunded" : $"refund_{status}";
            payment.UpdatedAtUtc = DateTime.UtcNow;
            _engine.StagePosted(tx);
            _engine.Notify(m.Customer.Id, null, "link.refunded", "Payment refunded",
                $"{BankMoney.Format(payment.AmountMinor, payment.Currency)} {payment.Currency} went back to {payment.PayerName} ({payment.Reference}).", "/sales");
            CmsAudit.Add(_db, _access.Context, "banking.link.refunded", "bank-link-payment", payment.Id.ToString(),
                new { m.Customer.Reference, payment = payment.Reference, refund = payment.RefundReference, amount = BankMoney.Format(payment.AmountMinor, payment.Currency),
                    payment.Currency, payment.Provider, reason });
            return payment.Id;
        }, ct);

        var saved = await _db.BankLinkPayments.AsNoTracking().FirstAsync(p => p.Id == paymentId, ct);
        var title = await _db.BankPaymentLinks.AsNoTracking().Where(l => l.Id == saved.LinkId).Select(l => l.Title).FirstAsync(ct);
        return PaymentDto(saved, title);
    }

    /// <summary>
    /// A webhook from Hyperswitch. The signature must match (HMAC-SHA512 of the raw body with the profile's hash key).
    /// Each event is kept once. A payment or refund DIRACO knows gets its provider status updated; money is never posted
    /// from a webhook alone (the payment flow posts it when Hyperswitch confirms), so an unknown succeeded payment is kept
    /// as <c>unmatched</c> for operations to look at.
    /// </summary>
    public async Task<string> HandleHyperswitchWebhookAsync(byte[] body, string? signature, CancellationToken ct)
    {
        if (!UseHyperswitch) throw CmsException.NotFound("The webhook");
        if (!HyperswitchWebhooks.Verify(_hyperswitchOptions.WebhookKey, body, signature))
            throw new CmsException(401, "BAD_SIGNATURE", "The webhook signature doesn't match.");
        var hook = HyperswitchWebhooks.Parse(body) ?? throw CmsException.Invalid("This isn't a Hyperswitch webhook.");
        if (await _db.BankProviderEvents.AnyAsync(e => e.Provider == "hyperswitch" && e.EventId == hook.EventId, ct)) return "duplicate";

        var outcome = "ignored";
        if (hook.ContentType == "payment_details" && hook.PaymentId is { } pid)
        {
            var p = await _db.BankLinkPayments.FirstOrDefaultAsync(x => x.Provider == "hyperswitch" && x.ProviderReference == pid, ct);
            if (p is null) outcome = "unmatched";
            else
            {
                outcome = "matched";
                // A refunded payment keeps its refund status; Hyperswitch may still report the payment itself.
                if (p.RefundedMinor == 0 && hook.Status is { } st) { p.ProviderStatus = st; p.UpdatedAtUtc = DateTime.UtcNow; }
            }
        }
        else if (hook.ContentType == "refund_details" && hook.RefundId is { } rid)
        {
            var p = await _db.BankLinkPayments.FirstOrDefaultAsync(x => x.RefundProviderReference == rid, ct);
            if (p is null) outcome = "unmatched";
            else
            {
                outcome = "matched";
                if (hook.Status is { } st) { p.ProviderStatus = st == HyperswitchStatuses.Succeeded ? "refunded" : $"refund_{st}"; p.UpdatedAtUtc = DateTime.UtcNow; }
            }
        }
        _db.BankProviderEvents.Add(new BankProviderEvent
        {
            Provider = "hyperswitch", EventId = hook.EventId, EventType = Cut(hook.EventType, 60)!, ObjectId = Cut(hook.RefundId ?? hook.PaymentId, 100),
            ObjectStatus = Cut(hook.Status, 40), Outcome = outcome
        });
        try { await _db.SaveChangesAsync(ct); }
        catch (Exception e) when (_db.IsWriteConflict(e)) { _db.DiscardChanges(); return "duplicate"; }
        return outcome;
    }

    private static string? Cut(string? s, int max) => s is null ? null : s.Length > max ? s[..max] : s;
}
