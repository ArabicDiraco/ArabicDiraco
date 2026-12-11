using ArabicDiraco.Domain.Common;

namespace ArabicDiraco.Domain.Entities;

/// <summary>
/// Links a person's DIRACO identity at the central auth platform (auth.diraco.com) to the API's user row.
/// The auth platform owns the identity and the password; the API keeps only this link and the user row that its
/// own data (practice accounts, orders, likes, …) belongs to. One link per user and one per central identity.
/// </summary>
public class CentralIdentityLink : BaseEntity
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    /// <summary>Host of the auth platform that issued the identity, e.g. <c>auth.diraco.com</c>.</summary>
    public string Issuer { get; set; } = string.Empty;

    /// <summary>The person's id at the auth platform.</summary>
    public string Subject { get; set; } = string.Empty;

    /// <summary>How the link was made: <c>new-account</c> or <c>verified-email</c> (an existing customer account).</summary>
    public string LinkedBy { get; set; } = string.Empty;

    /// <summary>The website (app key in <c>CentralAuth:Apps</c>) the person first signed in through.</summary>
    public string AppKey { get; set; } = string.Empty;

    public DateTime LastSignInAtUtc { get; set; } = DateTime.UtcNow;
}
