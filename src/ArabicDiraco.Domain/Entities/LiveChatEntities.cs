namespace ArabicDiraco.Domain.Entities;

/// <summary>
/// A publishable key the Diro app (and other mobile apps) uses to start a Live Chat session (<c>dlive_pk_…</c>).
/// Only its SHA-256 hash is stored. Moved from the Diraco Pay website, which kept it in a JSON file.
/// </summary>
public class LiveChatKey
{
    /// <summary><c>key_</c> + 20 hex characters, as the iOS SDK and the admin know it.</summary>
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    /// <summary>The first characters of the key and an ellipsis, so staff can recognise it.</summary>
    public string Prefix { get; set; } = string.Empty;
    public string Hash { get; set; } = string.Empty;
    public string CreatedBy { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? LastUsedAtUtc { get; set; }
    public DateTime? RevokedAtUtc { get; set; }
}

/// <summary>One Live Chat conversation between a customer (in the app) and support staff.</summary>
public class LiveChatConversation
{
    /// <summary><c>chat_</c> + 20 hex characters.</summary>
    public string Id { get; set; } = string.Empty;
    /// <summary><c>open</c>, <c>pending</c> (waiting for the customer) or <c>resolved</c>.</summary>
    public string Status { get; set; } = "open";
    public string? Subject { get; set; }
    /// <summary>The customer as the app describes them (name, e-mail, device, locale, metadata), as JSON.</summary>
    public string CustomerJson { get; set; } = "{}";
    /// <summary>Name, e-mail and external id in one lower-case text, for the admin's search.</summary>
    public string SearchText { get; set; } = string.Empty;
    public string? AssignedAgent { get; set; }
    public int UnreadForAgent { get; set; }
    public int UnreadForCustomer { get; set; }
    public string LastMessagePreview { get; set; } = string.Empty;
    public DateTime LastMessageAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    /// <summary>SHA-256 of the customer's per-conversation session token (<c>dlive_st_…</c>). The token itself is never stored.</summary>
    public string SessionTokenHash { get; set; } = string.Empty;
    public string SdkKeyId { get; set; } = string.Empty;
}

/// <summary>One message in a Live Chat conversation. Internal notes are seen by staff only.</summary>
public class LiveChatMessage
{
    /// <summary><c>msg_</c> + 20 hex characters.</summary>
    public string Id { get; set; } = string.Empty;
    public string ConversationId { get; set; } = string.Empty;
    /// <summary>Order within the conversation (1, 2, …).</summary>
    public long Sequence { get; set; }
    /// <summary><c>customer</c>, <c>agent</c> or <c>system</c>.</summary>
    public string SenderRole { get; set; } = "customer";
    public string SenderName { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
    public bool Internal { get; set; }
    /// <summary>The sender's own id for the message, so a retry is not stored twice.</summary>
    public string? ClientMessageId { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

/// <summary>
/// Editable interface texts and languages of a website that keeps its own text catalogue (for example Diraco Pay):
/// the website registers its fields and default texts, editors override texts per language in the admin.
/// Moved from the Diraco Pay website, which kept the overrides in a JSON file.
/// </summary>
public class SiteTextSettings
{
    /// <summary>The website, e.g. <c>diraco-pay</c>.</summary>
    public string SiteKey { get; set; } = string.Empty;
    public string DefaultLanguage { get; set; } = "en";
    /// <summary>[{ code, name, nativeName, dir, enabled }]</summary>
    public string LanguagesJson { get; set; } = "[]";
    /// <summary>{ language: { textKey: text } }: only texts that differ from the website's defaults.</summary>
    public string OverridesJson { get; set; } = "{}";
    /// <summary>The website's sections, fields and default texts, as it registered them.</summary>
    public string CatalogueJson { get; set; } = "{}";
    public DateTime? CatalogueAtUtc { get; set; }
    public DateTime? UpdatedAtUtc { get; set; }
    public string? UpdatedBy { get; set; }
}
