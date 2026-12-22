using ArabicDiraco.Domain.Common;

namespace ArabicDiraco.Domain.Entities;

/// <summary>
/// What the Arabic Diraco iPhone app shows: tabs, news sections, tiles, switches and messages. One row (key
/// <see cref="MainKey"/>) holds the whole document as JSON. Until an administrator saves it, the app uses the built-in
/// default.
/// </summary>
public class MobileAppConfig : BaseEntity
{
    public const string MainKey = "main";

    public string Key { get; set; } = MainKey;
    public string DocumentJson { get; set; } = "{}";
    /// <summary>Goes up by one on each save; a save based on an older revision is refused.</summary>
    public int Revision { get; set; }
    public Guid? UpdatedById { get; set; }
}
