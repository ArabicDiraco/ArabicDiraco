using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;
using ArabicDiraco.Domain.Enums;

namespace ArabicDiraco.Application.Cms;

/// <summary>Roles and role assignments.</summary>
public sealed class CmsRoleService
{
    private static readonly HashSet<string> Privileged = new(StringComparer.Ordinal) { CmsBuiltInRoles.SuperAdmin, CmsBuiltInRoles.Administrator };

    private readonly IApplicationDbContext _db;
    private readonly CmsAccessService _access;

    public CmsRoleService(IApplicationDbContext db, CmsAccessService access)
    {
        _db = db;
        _access = access;
    }

    /// <summary>Adds the built-in roles that are missing. Existing roles, including edited built-in ones, are left alone.</summary>
    public static async Task EnsureBuiltInRolesAsync(IApplicationDbContext db, CancellationToken ct)
    {
        var existing = await db.CmsRoles.IgnoreQueryFilters().Select(r => r.Key).ToListAsync(ct);
        var added = false;
        foreach (var role in CmsBuiltInRoles.All.Where(r => !existing.Contains(r.Key)))
        {
            db.CmsRoles.Add(new CmsRole
            {
                Key = role.Key,
                Name = role.Name,
                Description = role.Description,
                PermissionsJson = CmsJson.Serialize(role.Permissions),
                IsSystem = true
            });
            added = true;
        }
        if (added) await db.SaveChangesAsync(ct);
    }

    private async Task<bool> CanEditAsync(CmsRole role, CancellationToken ct) =>
        role.Key != CmsBuiltInRoles.SuperAdmin &&
        (!Privileged.Contains(role.Key) || await _access.IsSuperAdminAsync(ct));

    public async Task<List<CmsRoleDto>> ListAsync(CancellationToken ct)
    {
        await _access.RequireAsync(CmsResources.SecurityRoles, CmsActions.Read, ct);
        var roles = await _db.CmsRoles.AsNoTracking().OrderByDescending(r => r.IsSystem).ThenBy(r => r.Name).ToListAsync(ct);
        var counts = await _db.CmsUserRoles.AsNoTracking().GroupBy(u => u.RoleId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(g => g.Key, g => g.Count, ct);
        var canManage = await _access.CanAsync(CmsResources.SecurityRoles, CmsActions.Manage, ct);
        var result = new List<CmsRoleDto>();
        foreach (var r in roles)
            result.Add(new CmsRoleDto(r.Id, r.Key, r.Name, r.Description, CmsAccessService.ParsePermissions(r.Key, r.PermissionsJson), r.IsSystem,
                canManage && await CanEditAsync(r, ct), counts.GetValueOrDefault(r.Id)));
        return result;
    }

    private async Task<CmsValidationErrors> ValidateAsync(CmsRoleRequest request, CancellationToken ct)
    {
        var errors = CmsPermissionEngine.Validate(request.Permissions);
        if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > 120) errors.AddOnce("name", "Give the role a name of at most 120 characters.");
        if (request.Description is { Length: > 500 }) errors.AddOnce("description", "The description can have at most 500 characters.");
        if (request.Permissions.All) errors.AddOnce("permissions.all", "Only the Super Administrator role has every permission.");
        var grantsEverything = request.Permissions.Rules.Any(r => r.Resource == "*" && (r.Actions.Contains("*") || r.Actions.Contains(CmsActions.Manage)));
        if (grantsEverything && !await _access.IsSuperAdminAsync(ct))
            errors.AddOnce("permissions.rules", "Only Super Administrators can create roles with access to everything.");
        if (request.Permissions.Rules.Any(r => CmsPermissionEngine.ResourceMatches(r.Resource, CmsResources.SecurityRoles) && (r.Actions.Contains(CmsActions.Manage) || r.Actions.Contains("*")))
            && !await _access.IsSuperAdminAsync(ct) && !await _access.CanAsync(CmsResources.SecurityRoles, CmsActions.Manage, ct))
            errors.AddOnce("permissions.rules", "You can't give out role management.");
        return errors;
    }

    public async Task<CmsRoleDto> CreateAsync(CmsRoleRequest request, CancellationToken ct)
    {
        await _access.RequireAsync(CmsResources.SecurityRoles, CmsActions.Manage, ct);
        var errors = await ValidateAsync(request, ct);
        var key = string.IsNullOrWhiteSpace(request.Key) ? CmsText.Slugify(request.Name) : request.Key.Trim();
        if (!CmsSchemaValidator.IsValidSlug(key)) errors.AddOnce("key", "Use lower-case letters, digits and hyphens for the key.");
        else if (await _db.CmsRoles.IgnoreQueryFilters().AnyAsync(r => r.Key == key, ct)) errors.AddOnce("key", $"There is already a role '{key}'.");
        if (errors.Count > 0) throw CmsException.Invalid("Check the role.", errors);

        var role = new CmsRole
        {
            Key = key,
            Name = request.Name.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            PermissionsJson = CmsJson.Serialize(request.Permissions),
            IsSystem = false
        };
        _db.CmsRoles.Add(role);
        CmsAudit.Add(_db, _access.Context, "cms.role.create", "cms.role", role.Id.ToString(), new { role = key, rules = request.Permissions.Rules.Count });
        await _db.SaveChangesAsync(ct);
        return (await ListAsync(ct)).First(r => r.Id == role.Id);
    }

    public async Task<CmsRoleDto> UpdateAsync(Guid id, CmsRoleRequest request, CancellationToken ct)
    {
        await _access.RequireAsync(CmsResources.SecurityRoles, CmsActions.Manage, ct);
        var role = await _db.CmsRoles.FirstOrDefaultAsync(r => r.Id == id, ct) ?? throw CmsException.NotFound("The role");
        if (!await CanEditAsync(role, ct))
            throw CmsException.Forbidden(role.Key == CmsBuiltInRoles.SuperAdmin
                ? "The Super Administrator role always has every permission."
                : "Only Super Administrators can change this role.");
        var errors = await ValidateAsync(request, ct);
        if (errors.Count > 0) throw CmsException.Invalid("Check the role.", errors);

        var before = role.PermissionsJson;
        role.Name = request.Name.Trim();
        role.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        role.PermissionsJson = CmsJson.Serialize(request.Permissions);
        CmsAudit.Add(_db, _access.Context, "cms.role.update", "cms.role", role.Id.ToString(), new
        {
            role = role.Key,
            changes = CmsJsonDiff.Compare(System.Text.Json.Nodes.JsonNode.Parse(before), System.Text.Json.Nodes.JsonNode.Parse(role.PermissionsJson), 50).Select(c => c.Path)
        });
        await _db.SaveChangesAsync(ct);
        return (await ListAsync(ct)).First(r => r.Id == role.Id);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        await _access.RequireAsync(CmsResources.SecurityRoles, CmsActions.Manage, ct);
        var role = await _db.CmsRoles.FirstOrDefaultAsync(r => r.Id == id, ct) ?? throw CmsException.NotFound("The role");
        if (role.IsSystem) throw CmsException.Conflict("SYSTEM_ROLE", "Built-in roles can't be deleted.");
        var assignments = await _db.CmsUserRoles.Where(u => u.RoleId == id).ToListAsync(ct);
        foreach (var a in assignments) _db.CmsUserRoles.Remove(a);
        _db.CmsRoles.Remove(role);
        CmsAudit.Add(_db, _access.Context, "cms.role.delete", "cms.role", role.Id.ToString(), new { role = role.Key, unassigned = assignments.Count });
        await _db.SaveChangesAsync(ct);
    }

    /// <summary>Staff accounts and everyone with assigned roles, optionally filtered by name or e-mail.</summary>
    public async Task<List<CmsUserAccessDto>> ListUsersAsync(string? q, CancellationToken ct)
    {
        await _access.RequireAsync(CmsResources.SecurityRoles, CmsActions.Read, ct);
        var roles = await _db.CmsRoles.AsNoTracking().ToDictionaryAsync(r => r.Id, r => r.Key, ct);
        var assignments = await _db.CmsUserRoles.AsNoTracking().ToListAsync(ct);
        var assignedIds = assignments.Select(a => a.UserId).Distinct().ToList();
        var staff = new[] { UserRole.SuperAdmin, UserRole.Admin, UserRole.Editor };

        var query = _db.Users.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim().ToLower();
            query = query.Where(u => u.Email.ToLower().Contains(term) || u.DisplayName.ToLower().Contains(term) || u.Username.ToLower().Contains(term));
        }
        else
        {
            query = query.Where(u => staff.Contains(u.Role) || assignedIds.Contains(u.Id));
        }
        var users = await query.OrderBy(u => u.Email).Take(100).ToListAsync(ct);
        return users.Select(u =>
        {
            var explicitRoles = assignments.Where(a => a.UserId == u.Id && roles.ContainsKey(a.RoleId)).Select(a => roles[a.RoleId]).ToList();
            var defaultRole = CmsBuiltInRoles.DefaultFor(u.Role);
            var effective = explicitRoles.Count > 0 ? explicitRoles.ToList() : defaultRole is null ? new List<string>() : new List<string> { defaultRole };
            if (u.Role == UserRole.SuperAdmin && !effective.Contains(CmsBuiltInRoles.SuperAdmin)) effective.Add(CmsBuiltInRoles.SuperAdmin);
            return new CmsUserAccessDto(u.Id, u.Email, string.IsNullOrWhiteSpace(u.DisplayName) ? u.Username : u.DisplayName, u.Role.ToString(),
                effective, explicitRoles.Count > 0, defaultRole);
        }).ToList();
    }

    /// <summary>Replaces a user's assigned roles. An empty list returns the user to the default for their account role.</summary>
    public async Task<CmsUserAccessDto> SetUserRolesAsync(Guid userId, CmsUserRolesRequest request, CancellationToken ct)
    {
        await _access.RequireAsync(CmsResources.SecurityRoles, CmsActions.Manage, ct);
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, ct) ?? throw CmsException.NotFound("The user");
        var wanted = request.Roles.Distinct().ToList();
        var roles = await _db.CmsRoles.Where(r => wanted.Contains(r.Key)).ToListAsync(ct);
        var unknown = wanted.Except(roles.Select(r => r.Key)).ToList();
        if (unknown.Count > 0) throw CmsException.Invalid($"Unknown role: {string.Join(", ", unknown)}.");

        var current = await _db.CmsUserRoles.Where(a => a.UserId == userId).ToListAsync(ct);
        var currentKeys = await _db.CmsRoles.Where(r => current.Select(c => c.RoleId).Contains(r.Id)).Select(r => r.Key).ToListAsync(ct);
        var touched = currentKeys.Except(wanted).Concat(wanted.Except(currentKeys)).ToList();
        if (touched.Any(Privileged.Contains) && !await _access.IsSuperAdminAsync(ct))
            throw CmsException.Forbidden("Only Super Administrators can give or take away the Administrator and Super Administrator roles.");
        if (userId == _access.Context.UserId && currentKeys.Any(Privileged.Contains) && !wanted.Any(Privileged.Contains) && user.Role != UserRole.SuperAdmin)
            throw CmsException.Conflict("SELF_LOCKOUT", "You can't take away your own administrator role.");

        foreach (var a in current) _db.CmsUserRoles.Remove(a);
        foreach (var role in roles) _db.CmsUserRoles.Add(new CmsUserRole { UserId = userId, RoleId = role.Id, AssignedById = _access.Context.UserId });
        CmsAudit.Add(_db, _access.Context, "cms.user.roles", "cms.user", userId.ToString(), new { user = user.Email, before = currentKeys, after = wanted });
        await _db.SaveChangesAsync(ct);
        return (await ListUsersAsync(user.Email, ct)).First(u => u.UserId == userId);
    }
}

/// <summary>What the admin shows the current user: menu entries, resources and collections they may use.</summary>
public sealed class CmsRegistryService
{
    private readonly IApplicationDbContext _db;
    private readonly CmsAccessService _access;
    private readonly CmsModuleService _modules;

    public CmsRegistryService(IApplicationDbContext db, CmsAccessService access, CmsModuleService modules)
    {
        _db = db;
        _access = access;
        _modules = modules;
    }

    private static readonly string[] CollectionActions = { CmsActions.Read, CmsActions.Create, CmsActions.Update, CmsActions.Delete, CmsActions.Publish };

    public async Task<CmsRegistryDto> GetAsync(CancellationToken ct)
    {
        _access.RequireUserId();
        var statuses = await _modules.GetStatusesAsync(ct);
        var enabled = statuses.Values.Where(s => s.Enabled).ToList();

        var navigation = new List<CmsNavItemDto>();
        var resources = new List<CmsResourceDto>();
        foreach (var module in enabled)
        {
            foreach (var item in module.Definition.Navigation)
                if (await _access.CanAsync(item.Resource, item.Action, ct))
                    navigation.Add(new CmsNavItemDto(item.Label, item.Path, item.Icon, item.Group, module.Definition.Key, item.Keywords));
            foreach (var resource in module.Definition.Resources)
            {
                var allowed = new List<string>();
                foreach (var action in resource.Actions)
                    if (await _access.CanAsync(resource.Key, action, ct)) allowed.Add(action);
                resources.Add(new CmsResourceDto(resource.Key, resource.Label, resource.Group, module.Definition.Key, resource.Actions, allowed));
            }
        }

        var collections = new List<CmsRegistryCollectionDto>();
        if (enabled.Any(s => s.Definition.Key == "data"))
        {
            foreach (var c in await _db.CmsCollections.AsNoTracking().OrderBy(c => c.Group).ThenBy(c => c.PluralName).ToListAsync(ct))
            {
                var allowed = new List<string>();
                foreach (var action in CollectionActions)
                    if (await _access.CanAsync(CmsResources.Collection(c.Slug), action, ct)) allowed.Add(action);
                if (!allowed.Contains(CmsActions.Read)) continue;
                collections.Add(new CmsRegistryCollectionDto(c.Slug, c.Name, c.PluralName, c.Icon, c.Group, allowed));
                resources.Add(new CmsResourceDto(CmsResources.Collection(c.Slug), c.PluralName, "Data", "data", CollectionActions, allowed));
            }
        }

        var roles = (await _access.GetRolesAsync(ct)).Select(r => r.Key).ToList();
        return new CmsRegistryDto(CmsPlatform.CoreVersion, _access.Context.Environment, roles, navigation, resources, collections,
            enabled.Select(s => s.Definition.Key).ToList());
    }

    public async Task<List<CmsMigrationDto>> MigrationsAsync(CancellationToken ct)
    {
        await _access.RequireAsync(CmsResources.SystemMigrations, CmsActions.Read, ct);
        return await _db.CmsSchemaMigrations.AsNoTracking().OrderBy(m => m.Id)
            .Select(m => new CmsMigrationDto(m.Id, m.Description, m.AppliedAtUtc, m.Mode)).ToListAsync(ct);
    }
}
