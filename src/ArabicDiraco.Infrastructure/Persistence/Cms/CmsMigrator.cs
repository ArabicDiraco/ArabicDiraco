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
