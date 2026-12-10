using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Infrastructure.Persistence.Cms;

/// <summary>A versioned, ordered database change. Statements must be safe to run on a database that already has the change.</summary>
public sealed record CmsMigration(string Id, string Description, Func<ArabicDiracoDbContext, IReadOnlyList<string>> Statements);

/// <summary>
/// Applies database migrations in order and records each one in <c>CmsSchemaMigrations</c>, so the history can be
/// inspected and every change runs once. On PostgreSQL each migration runs in its own transaction. Databases that are
/// created from the model (the in-memory demo and tests) only record the history.
/// </summary>
public static class CmsMigrator
{
    private const string NpgsqlProvider = "Npgsql.EntityFrameworkCore.PostgreSQL";

    private static readonly string[] CoreTables =
    {
        "CmsCollections", "CmsCollectionVersions", "CmsRecords", "CmsVersions",
        "CmsLocks", "CmsRoles", "CmsUserRoles", "CmsModuleStates"
    };

    /// <summary>All migrations, oldest first. Never edit or reorder one that has shipped: add a new one.</summary>
    public static readonly IReadOnlyList<CmsMigration> Migrations = new List<CmsMigration>
    {
        new("20261210_01_cms_core",
            "Website operating system tables: collections, schema versions, records, versions, locks, roles, role assignments, module state",
            db => SiteContentBootstrap.BuildStatements(db.Database.GenerateCreateScript(), CoreTables)),

        new("20261210_02_cms_search_indexes",
            "GIN indexes on record data for filtering, and an index on the audit log by resource",
            _ => new[]
            {
                "CREATE INDEX IF NOT EXISTS \"IX_CmsRecords_DataJson_gin\" ON \"CmsRecords\" USING gin (\"DataJson\" jsonb_path_ops);",
                "CREATE INDEX IF NOT EXISTS \"IX_CmsRecords_PublishedJson_gin\" ON \"CmsRecords\" USING gin (\"PublishedJson\" jsonb_path_ops);",
                "CREATE INDEX IF NOT EXISTS \"IX_AuditLogs_EntityName_EntityId\" ON \"AuditLogs\" (\"EntityName\", \"EntityId\");"
            }),

        new("20261210_03_platform_authorization_audit",
            "Central authorization and audit: actor, outcome, before/after and approval on audit rows; a hash-chained audit ledger guarded by the database; temporary role assignments; delegations; approval requests",
            db => AuthorizationAndAuditStatements(db)),

        new("20261210_04_products_registry",
            "Multi-product platform: product registry and the domain registry that maps host names to products",
            db => SiteContentBootstrap.BuildStatements(db.Database.GenerateCreateScript(), new[] { "Products", "ProductDomains" })),
    };

    private static IReadOnlyList<string> AuthorizationAndAuditStatements(ArabicDiracoDbContext db)
    {
        var statements = new List<string>
        {
            "ALTER TABLE \"AuditLogs\" ADD COLUMN IF NOT EXISTS \"ActorType\" character varying(16) NULL;",
            "ALTER TABLE \"AuditLogs\" ADD COLUMN IF NOT EXISTS \"ActorId\" character varying(100) NULL;",
            "ALTER TABLE \"AuditLogs\" ADD COLUMN IF NOT EXISTS \"OnBehalfOfUserId\" uuid NULL;",
            "ALTER TABLE \"AuditLogs\" ADD COLUMN IF NOT EXISTS \"Outcome\" character varying(16) NULL;",
            "ALTER TABLE \"AuditLogs\" ADD COLUMN IF NOT EXISTS \"BeforeJson\" text NULL;",
            "ALTER TABLE \"AuditLogs\" ADD COLUMN IF NOT EXISTS \"AfterJson\" text NULL;",
            "ALTER TABLE \"AuditLogs\" ADD COLUMN IF NOT EXISTS \"ApprovalId\" uuid NULL;",
            "CREATE INDEX IF NOT EXISTS \"IX_AuditLogs_ActorType_TimestampUtc\" ON \"AuditLogs\" (\"ActorType\", \"TimestampUtc\");",
            "ALTER TABLE \"CmsUserRoles\" ADD COLUMN IF NOT EXISTS \"ExpiresAtUtc\" timestamp with time zone NULL;",
            "ALTER TABLE \"CmsUserRoles\" ADD COLUMN IF NOT EXISTS \"Reason\" character varying(500) NULL;",
            "ALTER TABLE \"CmsUserRoles\" ADD COLUMN IF NOT EXISTS \"ApprovalId\" uuid NULL;",
        };
        statements.AddRange(SiteContentBootstrap.BuildStatements(db.Database.GenerateCreateScript(),
            new[] { "AuditChainEntries", "CmsAccessGrants", "CmsApprovalRequests" }));
        statements.AddRange(AuditGuardStatements);
        return statements;
    }

    /// <summary>
    /// Makes the audit trail append-only in the database itself: audit rows can't be deleted or truncated, and only
    /// their personal details (email, IP address, user agent) can be cleared, for example when an account is erased.
    /// Chain entries can't be changed at all.
    /// </summary>
    public static readonly IReadOnlyList<string> AuditGuardStatements = new[]
    {
        """
CREATE OR REPLACE FUNCTION platform_audit_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'UPDATE' THEN
    RAISE EXCEPTION 'Audit records are append-only (% refused on %)', TG_OP, TG_TABLE_NAME USING ERRCODE = '42501';
  END IF;
  IF ROW(NEW."Id", NEW."UserId", NEW."Action", NEW."EntityName", NEW."EntityId", NEW."DetailsJson", NEW."TimestampUtc",
         NEW."ActorType", NEW."ActorId", NEW."OnBehalfOfUserId", NEW."Outcome", NEW."BeforeJson", NEW."AfterJson", NEW."ApprovalId")
     IS DISTINCT FROM
     ROW(OLD."Id", OLD."UserId", OLD."Action", OLD."EntityName", OLD."EntityId", OLD."DetailsJson", OLD."TimestampUtc",
         OLD."ActorType", OLD."ActorId", OLD."OnBehalfOfUserId", OLD."Outcome", OLD."BeforeJson", OLD."AfterJson", OLD."ApprovalId") THEN
    RAISE EXCEPTION 'Audit records are append-only: only personal details can be cleared' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
""",
        """
CREATE OR REPLACE FUNCTION platform_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only (% refused)', TG_TABLE_NAME, TG_OP USING ERRCODE = '42501';
END $$;
""",
        "DROP TRIGGER IF EXISTS \"TR_AuditLogs_guard\" ON \"AuditLogs\";",
        "CREATE TRIGGER \"TR_AuditLogs_guard\" BEFORE UPDATE OR DELETE ON \"AuditLogs\" FOR EACH ROW EXECUTE FUNCTION platform_audit_guard();",
        "DROP TRIGGER IF EXISTS \"TR_AuditLogs_no_truncate\" ON \"AuditLogs\";",
        "CREATE TRIGGER \"TR_AuditLogs_no_truncate\" BEFORE TRUNCATE ON \"AuditLogs\" FOR EACH STATEMENT EXECUTE FUNCTION platform_append_only();",
        "DROP TRIGGER IF EXISTS \"TR_AuditChainEntries_append_only\" ON \"AuditChainEntries\";",
        "CREATE TRIGGER \"TR_AuditChainEntries_append_only\" BEFORE UPDATE OR DELETE ON \"AuditChainEntries\" FOR EACH ROW EXECUTE FUNCTION platform_append_only();",
        "DROP TRIGGER IF EXISTS \"TR_AuditChainEntries_no_truncate\" ON \"AuditChainEntries\";",
        "CREATE TRIGGER \"TR_AuditChainEntries_no_truncate\" BEFORE TRUNCATE ON \"AuditChainEntries\" FOR EACH STATEMENT EXECUTE FUNCTION platform_append_only();",
    };

    public static bool IsPostgres(ArabicDiracoDbContext db) =>
        db.Database.IsRelational() && string.Equals(db.Database.ProviderName, NpgsqlProvider, StringComparison.Ordinal);

    /// <summary>Applies pending migrations. Returns the ids that were applied in this run.</summary>
    public static List<string> Run(ArabicDiracoDbContext db, ILogger? logger = null)
    {
        logger ??= NullLogger.Instance;
        var applied = new List<string>();
        var postgres = IsPostgres(db);

        if (postgres)
        {
            foreach (var statement in SiteContentBootstrap.BuildStatements(db.Database.GenerateCreateScript(), new[] { "CmsSchemaMigrations" }))
                db.Database.ExecuteSqlRaw(statement);
        }
        else if (db.Database.IsRelational())
        {
            // Other relational providers are not supported by these migrations.
            logger.LogWarning("Database migrations run on PostgreSQL only; provider {Provider} is skipped.", db.Database.ProviderName);
            return applied;
        }

        var done = db.CmsSchemaMigrations.AsNoTracking().Select(m => m.Id).ToHashSet(StringComparer.Ordinal);

        foreach (var migration in Migrations)
        {
            if (done.Contains(migration.Id))
                continue;

            if (postgres)
            {
                using var transaction = db.Database.BeginTransaction();
                try
                {
                    foreach (var statement in migration.Statements(db))
                        db.Database.ExecuteSqlRaw(statement);

                    db.CmsSchemaMigrations.Add(new CmsSchemaMigration { Id = migration.Id, Description = migration.Description, Mode = "sql" });
                    db.SaveChanges();
                    transaction.Commit();
                }
                catch (Exception ex)
                {
                    transaction.Rollback();
                    db.ChangeTracker.Clear();
                    logger.LogError(ex, "Database migration {Migration} failed; later migrations were not applied.", migration.Id);
                    throw;
                }
            }
            else
            {
                db.CmsSchemaMigrations.Add(new CmsSchemaMigration { Id = migration.Id, Description = migration.Description, Mode = "model" });
                db.SaveChanges();
            }

            applied.Add(migration.Id);
            logger.LogInformation("Database migration {Migration} applied.", migration.Id);
        }

        return applied;
    }
}
