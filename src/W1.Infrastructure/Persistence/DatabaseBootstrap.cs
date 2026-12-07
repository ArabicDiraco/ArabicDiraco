using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;

namespace W1.Infrastructure.Persistence;

public static class DatabaseBootstrap
{
    /// <summary>
    /// Creates W1 tables when they are missing. <see cref="DatabaseFacade.EnsureCreated"/> is skipped
    /// when the Postgres database already contains other schemas (for example Neon Auth).
    /// </summary>
    public static void EnsureSchema(W1DbContext db)
    {
        if (!db.Database.CanConnect())
            return;

        if (HasUsersTable(db))
        {
            SiteContentBootstrap.EnsureTables(db);
            return;
        }

        db.GetService<IRelationalDatabaseCreator>().CreateTables();
    }

    public static async Task EnsureSchemaAsync(W1DbContext db, CancellationToken ct = default)
    {
        if (!await db.Database.CanConnectAsync(ct))
            return;

        if (HasUsersTable(db))
        {
            SiteContentBootstrap.EnsureTables(db);
            return;
        }

        await db.GetService<IRelationalDatabaseCreator>().CreateTablesAsync(ct);
    }

    public static bool HasUsersTable(W1DbContext db)
    {
        try
        {
            _ = db.Users.Any();
            return true;
        }
        catch
        {
            return false;
        }
    }
}
