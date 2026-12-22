using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.MobileApp;

/// <summary>The iPhone app's document: administrators edit it, the website hands it to the app.</summary>
public sealed class MobileAppService
{
    private const string Changed = "Someone else changed the app while you were editing. Reload to see their changes.";

    private readonly IApplicationDbContext _db;
    private readonly CmsAccessService _access;

    public MobileAppService(IApplicationDbContext db, CmsAccessService access)
    {
        _db = db;
        _access = access;
    }

    public async Task<MobileAppAdminDto> GetAdminAsync(CancellationToken ct)
    {
        await _access.RequireAsync(MobileAppResources.App, CmsActions.Read, ct);
        return await ToAdminAsync(await RowAsync(ct), ct);
    }

    /// <summary>What the app shows. Open to everyone.</summary>
    public async Task<MobileAppDocument> GetPublicAsync(CancellationToken ct) => Read(await RowAsync(ct));

    public async Task<MobileAppAdminDto> UpdateAsync(MobileAppUpdateInput input, CancellationToken ct)
    {
        await _access.RequireAsync(MobileAppResources.App, CmsActions.Update, ct);
        if (input.Document is null) throw CmsException.Invalid("Send the app's settings.", new { document = "Required." });

        var row = await _db.MobileAppConfigs.FirstOrDefaultAsync(n => n.Key == MobileAppConfig.MainKey, ct);
        var current = row?.Revision ?? 0;
        if (input.Revision != current) throw CmsException.Conflict("REVISION_CHANGED", Changed, new { revision = current });

        var (doc, errors) = MobileAppRules.Normalize(input.Document);
        if (errors.Count > 0) throw CmsException.Invalid("Check the marked fields.", errors);

        var before = Read(row);
        var now = DateTime.UtcNow;
        if (row is null)
        {
            row = new MobileAppConfig { CreatedAtUtc = now };
            _db.MobileAppConfigs.Add(row);
        }
        row.DocumentJson = CmsJson.Serialize(doc);
        row.Revision = current + 1;
        row.UpdatedAtUtc = now;
        row.UpdatedById = _access.Context.UserId;

        CmsAudit.Add(_db, _access.Context, "mobile-app.update", "mobile-app", MobileAppConfig.MainKey,
            new { revision = row.Revision }, before: before, after: doc);
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // Two saves at once: the unique key or the revision check stopped the second one.
            throw CmsException.Conflict("REVISION_CHANGED", Changed);
        }
        return await ToAdminAsync(row, ct);
    }

    private Task<MobileAppConfig?> RowAsync(CancellationToken ct) =>
        _db.MobileAppConfigs.AsNoTracking().FirstOrDefaultAsync(n => n.Key == MobileAppConfig.MainKey, ct);

    private async Task<MobileAppAdminDto> ToAdminAsync(MobileAppConfig? row, CancellationToken ct)
    {
        string? updatedBy = null;
        if (row?.UpdatedById is { } userId)
            updatedBy = await _db.Users.AsNoTracking().Where(u => u.Id == userId).Select(u => u.Email).FirstOrDefaultAsync(ct);
        return new MobileAppAdminDto(Read(row), row?.Revision ?? 0, row is null, MobileAppRules.Default(), MobileAppRules.StickerNames,
            row?.UpdatedAtUtc, updatedBy, await _access.CanAsync(MobileAppResources.App, CmsActions.Update, ct));
    }

    private static MobileAppDocument Read(MobileAppConfig? row) =>
        row is null ? MobileAppRules.Default() : CmsJson.Deserialize(row.DocumentJson, MobileAppRules.Default());
}
