using W1.Domain.Common;
using W1.Domain.Enums;

namespace W1.Domain.Entities;

public class SavedItem : BaseEntity
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    public ContentType ContentType { get; set; }
    public Guid ContentId { get; set; }
}
