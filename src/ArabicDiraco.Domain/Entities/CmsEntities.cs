using ArabicDiraco.Domain.Common;

namespace ArabicDiraco.Domain.Entities;

// Website operating system ("CMS"): collections defined in the admin, their records, versions,
// locks, roles and module state. The JSON columns are jsonb on PostgreSQL.

/// <summary>A data structure created in the admin, such as "Insurance plans" or "Companies".</summary>
public class CmsCollection : BaseEntity
{
    public string Slug { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string PluralName { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? Icon { get; set; }
    public string? Group { get; set; }

    /// <summary>Field definitions (see the field engine).</summary>
    public string FieldsJson { get; set; } = "[]";

    /// <summary>Collection settings: title field, drafts, public API, list columns, version limit.</summary>
    public string SettingsJson { get; set; } = "{}";

    /// <summary>Increases with every schema change; each change is kept in <see cref="CmsCollectionVersion"/>.</summary>
    public int SchemaVersion { get; set; } = 1;

    public bool IsSystem { get; set; }
    public Guid? CreatedById { get; set; }
    public Guid? UpdatedById { get; set; }
}

/// <summary>A schema version of a collection, with what changed compared to the previous one.</summary>
public class CmsCollectionVersion : BaseEntity
{
    public Guid CollectionId { get; set; }
    public int Version { get; set; }
    public string FieldsJson { get; set; } = "[]";
    public string SettingsJson { get; set; } = "{}";
    public string ChangesJson { get; set; } = "{}";
    public string? Note { get; set; }
    public Guid? AuthorId { get; set; }
    public string? AuthorEmail { get; set; }
}

public enum CmsRecordStatus
{
    Draft = 0,
    Published = 1,
    /// <summary>Published, with saved changes that are not published yet.</summary>
    Changed = 2,
    Archived = 3
}

/// <summary>A record of a collection. Editors work on <see cref="DataJson"/>; the public API serves <see cref="PublishedJson"/>.</summary>
public class CmsRecord : BaseEntity
{
    public Guid CollectionId { get; set; }

    public string Title { get; set; } = string.Empty;
    public string? Slug { get; set; }

    public string DataJson { get; set; } = "{}";
    public string? PublishedJson { get; set; }
    public string TranslationsJson { get; set; } = "{}";

    public CmsRecordStatus Status { get; set; } = CmsRecordStatus.Draft;
    /// <summary>Increases with every saved change; used to refuse saves based on an outdated copy.</summary>
    public int Revision { get; set; } = 1;
    public int SchemaVersion { get; set; } = 1;
    public int SortOrder { get; set; }

    public Guid? OwnerId { get; set; }
    public Guid? CreatedById { get; set; }
    public Guid? UpdatedById { get; set; }

    public DateTime? PublishedAtUtc { get; set; }
    public DateTime? ScheduledPublishAtUtc { get; set; }
    public DateTime? ExpiresAtUtc { get; set; }
    public DateTime? ArchivedAtUtc { get; set; }
}

/// <summary>An immutable snapshot of a resource (for now: records), used for history, compare and rollback.</summary>
public class CmsVersion : BaseEntity
{
    public string ResourceType { get; set; } = string.Empty;
    public Guid ResourceId { get; set; }
    public int Number { get; set; }
    public string DataJson { get; set; } = "{}";
    /// <summary>create, save, publish, unpublish, restore.</summary>
    public string Kind { get; set; } = "save";
    public string? Note { get; set; }
    public Guid? AuthorId { get; set; }
    public string? AuthorEmail { get; set; }
}

/// <summary>Who is editing a resource right now. Renewed by the editor; expires on its own.</summary>
public class CmsLock : BaseEntity
{
    public string ResourceType { get; set; } = string.Empty;
    public Guid ResourceId { get; set; }
    public Guid UserId { get; set; }
    public string? UserEmail { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
}

/// <summary>A role with a permission document. Built-in roles have <see cref="IsSystem"/> set.</summary>
public class CmsRole : BaseEntity
{
    public string Key { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string PermissionsJson { get; set; } = "{}";
    public bool IsSystem { get; set; }
}

public class CmsUserRole : BaseEntity
{
    public Guid UserId { get; set; }
    public Guid RoleId { get; set; }
    public Guid? AssignedById { get; set; }
}

/// <summary>Stored state of a module from the module registry: enabled or not, and its configuration.</summary>
public class CmsModuleState : BaseEntity
{
    public string Key { get; set; } = string.Empty;
    public bool Enabled { get; set; } = true;
    public string ConfigJson { get; set; } = "{}";
    public string Version { get; set; } = string.Empty;
    public Guid? UpdatedById { get; set; }
}

/// <summary>A database migration that has been applied.</summary>
public class CmsSchemaMigration
{
    public string Id { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public DateTime AppliedAtUtc { get; set; } = DateTime.UtcNow;
    /// <summary>"sql" when statements ran on PostgreSQL; "model" when the database is created from the model (in-memory).</summary>
    public string Mode { get; set; } = "sql";
}
