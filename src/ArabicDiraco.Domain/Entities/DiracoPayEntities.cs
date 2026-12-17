namespace ArabicDiraco.Domain.Entities;

/// <summary>
/// One payment made on Diraco Pay (pay.diraco.com) for a DIRACO invoice, as the receipt the payer sees.
/// Amounts are kept in minor units (cents, fils) so no rounding happens. No card details are ever stored:
/// paying itself happens at a provider's hosted checkout. While no provider is connected, every receipt
/// has status <c>test</c> and no money moves.
/// </summary>
public class DiracoPayReceipt
{
    public Guid Id { get; set; } = Guid.NewGuid();

    /// <summary>Receipt number shown to the payer, e.g. <c>DP-1A2B3C4D5E</c>. Unique.</summary>
    public string Number { get; set; } = string.Empty;

    /// <summary>The payer's central DIRACO user id (auth.diraco.com), or null when they paid signed out.</summary>
    public string? CentralUserId { get; set; }

    public long AmountMinor { get; set; }
    public string Currency { get; set; } = "EUR";

    /// <summary>Invoice or reference number the payer typed.</summary>
    public string Reference { get; set; } = string.Empty;
    public string PayerName { get; set; } = string.Empty;
    public string PayerEmail { get; set; } = string.Empty;
    public string? Note { get; set; }

    /// <summary><c>test</c> (no provider connected, no money moved) or <c>paid</c>.</summary>
    public string Status { get; set; } = DiracoPayReceiptStatus.Test;

    /// <summary>The Pay site's key for this confirmation, so a double click or retry never pays twice. Unique.</summary>
    public string IdempotencyKey { get; set; } = string.Empty;

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public static class DiracoPayReceiptStatus
{
    public const string Test = "test";
    public const string Paid = "paid";
}

/// <summary>
/// Links a central DIRACO account (auth.diraco.com) to the platform user that Diraco Pay acts as in banking. Created on
/// the payer's first sign-in to Diraco Pay. The platform user is always a plain user made for this link, never an
/// existing staff account, so signing in to Diraco Pay can't lend anyone staff rights.
/// </summary>
public class DiracoPayIdentity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string CentralUserId { get; set; } = string.Empty;
    public Guid UserId { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime LastSessionAtUtc { get; set; } = DateTime.UtcNow;
}
