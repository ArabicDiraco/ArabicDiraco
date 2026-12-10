using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.RateLimiting;
using ArabicDiraco.Application.Cms;

namespace ArabicDiraco.Api.Controllers.v1;

/// <summary>
/// Turns expected CMS failures into <c>{ success: false, error: { code, message, details }, requestId }</c> with the
/// right status code. Unexpected errors still reach the global error middleware.
/// </summary>
public sealed class CmsExceptionFilter : IExceptionFilter
{
    public void OnException(ExceptionContext context)
    {
        if (context.Exception is not CmsException e) return;
        var requestId = context.HttpContext.Items["RequestId"]?.ToString() ?? context.HttpContext.TraceIdentifier;
        context.Result = new ObjectResult(new
        {
            success = false,
            error = new { code = e.Code, message = e.Message, details = e.Details },
            requestId
        })
        { StatusCode = e.Status };
        context.ExceptionHandled = true;
    }
}

/// <summary>Platform registry, modules and migrations.</summary>
[ApiController]
[Route("api/v1/cms")]
[Authorize]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class CmsPlatformController : ControllerBase
{
    private readonly CmsRegistryService _registry;
    private readonly CmsModuleService _modules;
    private readonly CmsRecordService _records;

    public CmsPlatformController(CmsRegistryService registry, CmsModuleService modules, CmsRecordService records)
    {
        _registry = registry;
        _modules = modules;
        _records = records;
    }

    /// <summary>Menu entries, resources, collections and roles of the signed-in user.</summary>
    [HttpGet("registry")]
    public async Task<ActionResult<CmsRegistryDto>> Registry(CancellationToken ct) => await _registry.GetAsync(ct);

    [HttpGet("modules")]
    public async Task<ActionResult<List<CmsModuleDto>>> Modules(CancellationToken ct) =>
        (await _modules.ListAsync(ct)).Select(ToDto).ToList();

    /// <summary>Enables, disables or configures a module.</summary>
    [HttpPatch("modules/{key}")]
    public async Task<ActionResult<CmsModuleDto>> UpdateModule(string key, [FromBody] CmsModuleUpdateRequest request, CancellationToken ct) =>
        ToDto(await _modules.UpdateAsync(key, request.Enabled, request.Config, ct));

    /// <summary>Searches every collection the user may read; at most <c>perCollection</c> hits each.</summary>
    [HttpGet("search")]
    public async Task<ActionResult<List<CmsSearchHitDto>>> Search([FromQuery] string? q, [FromQuery] int perCollection = 3, CancellationToken ct = default) =>
        await _records.SearchAsync(q, perCollection, ct);

    [HttpGet("migrations")]
    public async Task<ActionResult<List<CmsMigrationDto>>> Migrations(CancellationToken ct) => await _registry.MigrationsAsync(ct);

    private static CmsModuleDto ToDto(CmsModuleStatus s) => new(
        s.Definition.Key, s.Definition.Name, s.Definition.Description, s.Definition.Version, s.Definition.RequiresCore,
        s.Definition.Dependencies, s.Definition.CanDisable, s.Enabled, s.Compatible, s.Problems, s.Definition.ConfigFields, s.Config,
        s.Definition.Resources);
}

/// <summary>Roles, permissions and role assignments. All checks happen in the services.</summary>
[ApiController]
[Route("api/v1/cms")]
[Authorize]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class CmsSecurityController : ControllerBase
{
    private readonly CmsRoleService _roles;

    public CmsSecurityController(CmsRoleService roles) => _roles = roles;

    [HttpGet("roles")]
    public async Task<ActionResult<List<CmsRoleDto>>> Roles(CancellationToken ct) => await _roles.ListAsync(ct);

    [HttpPost("roles")]
    public async Task<ActionResult<CmsRoleDto>> CreateRole([FromBody] CmsRoleRequest request, CancellationToken ct) =>
        StatusCode(201, await _roles.CreateAsync(request, ct));

    [HttpPut("roles/{id:guid}")]
    public async Task<ActionResult<CmsRoleDto>> UpdateRole(Guid id, [FromBody] CmsRoleRequest request, CancellationToken ct) =>
        await _roles.UpdateAsync(id, request, ct);

    [HttpDelete("roles/{id:guid}")]
    public async Task<IActionResult> DeleteRole(Guid id, CancellationToken ct)
    {
        await _roles.DeleteAsync(id, ct);
        return NoContent();
    }

    /// <summary>Staff accounts and users with roles; with q, any matching user.</summary>
    [HttpGet("access/users")]
    public async Task<ActionResult<List<CmsUserAccessDto>>> Users([FromQuery] string? q, CancellationToken ct) => await _roles.ListUsersAsync(q, ct);

    [HttpPut("access/users/{userId:guid}")]
    public async Task<ActionResult<CmsUserAccessDto>> SetUserRoles(Guid userId, [FromBody] CmsUserRolesRequest request, CancellationToken ct) =>
        await _roles.SetUserRolesAsync(userId, request, ct);
}

/// <summary>Collections designed in the admin: schema, schema history and deletion.</summary>
[ApiController]
[Route("api/v1/cms/collections")]
[Authorize]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class CmsCollectionsController : ControllerBase
{
    private readonly CmsCollectionService _collections;

    public CmsCollectionsController(CmsCollectionService collections) => _collections = collections;

    [HttpGet]
    public async Task<ActionResult<List<CmsCollectionSummaryDto>>> List(CancellationToken ct) => await _collections.ListAsync(ct);

    [HttpPost]
    public async Task<ActionResult<CmsCollectionDto>> Create([FromBody] CmsCollectionRequest request, CancellationToken ct) =>
        StatusCode(201, await _collections.CreateAsync(request, ct));

    [HttpGet("{slug}")]
    public async Task<ActionResult<CmsCollectionDto>> Get(string slug, CancellationToken ct) => await _collections.GetAsync(slug, ct);

    /// <summary>Changes the schema. Returns the new schema and what changed.</summary>
    [HttpPut("{slug}")]
    public async Task<IActionResult> Update(string slug, [FromBody] CmsCollectionRequest request, CancellationToken ct)
    {
        var (collection, changes) = await _collections.UpdateAsync(slug, request, ct);
        return Ok(new { collection, changes });
    }

    /// <summary>Deletes a collection and its records. <c>confirm</c> must repeat the slug.</summary>
    [HttpDelete("{slug}")]
    public async Task<IActionResult> Delete(string slug, [FromQuery] string? confirm, CancellationToken ct)
    {
        await _collections.DeleteAsync(slug, confirm, ct);
        return NoContent();
    }

    [HttpGet("{slug}/versions")]
    public async Task<ActionResult<List<CmsCollectionVersionDto>>> Versions(string slug, CancellationToken ct) => await _collections.VersionsAsync(slug, ct);
}

/// <summary>Records of a collection: editing, drafts, publishing, versions, locks and bulk actions.</summary>
[ApiController]
[Route("api/v1/cms/collections/{slug}/records")]
[Authorize]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class CmsRecordsController : ControllerBase
{
    private readonly CmsRecordService _records;

    public CmsRecordsController(CmsRecordService records) => _records = records;

    /// <summary>Lists records. <c>filter</c> is a JSON filter, e.g. <c>{"field":"price","op":"lte","value":50}</c>; <c>sort</c> is a field name, with "-" for descending.</summary>
    [HttpGet]
    public async Task<ActionResult<CmsRecordListDto>> List(string slug, [FromQuery] CmsRecordListQuery query, CancellationToken ct) =>
        await _records.ListAsync(slug, query, ct);

    [HttpPost]
    public async Task<ActionResult<CmsRecordDto>> Create(string slug, [FromBody] CmsRecordWriteRequest request, CancellationToken ct) =>
        StatusCode(201, await _records.CreateAsync(slug, request, ct));

    [HttpPost("bulk")]
    public async Task<ActionResult<CmsBulkResultDto>> Bulk(string slug, [FromBody] CmsBulkRequest request, CancellationToken ct) =>
        await _records.BulkAsync(slug, request, ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<CmsRecordDto>> Get(string slug, Guid id, CancellationToken ct) => await _records.GetAsync(slug, id, ct);

    /// <summary>Saves the working copy. Send <c>baseRevision</c> to be warned when someone else saved in between.</summary>
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<CmsRecordDto>> Update(string slug, Guid id, [FromBody] CmsRecordWriteRequest request, CancellationToken ct) =>
        await _records.UpdateAsync(slug, id, request, ct);

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(string slug, Guid id, CancellationToken ct)
    {
        await _records.DeleteAsync(slug, id, ct);
        return NoContent();
    }

    [HttpPost("{id:guid}/publish")]
    public async Task<ActionResult<CmsRecordDto>> Publish(string slug, Guid id, [FromBody] CmsNoteRequest? request, CancellationToken ct) =>
        await _records.PublishAsync(slug, id, request?.Note, ct);

    [HttpPost("{id:guid}/unpublish")]
    public async Task<ActionResult<CmsRecordDto>> Unpublish(string slug, Guid id, CancellationToken ct) => await _records.UnpublishAsync(slug, id, ct);

    [HttpPost("{id:guid}/archive")]
    public async Task<ActionResult<CmsRecordDto>> Archive(string slug, Guid id, CancellationToken ct) => await _records.ArchiveAsync(slug, id, true, ct);

    [HttpPost("{id:guid}/unarchive")]
    public async Task<ActionResult<CmsRecordDto>> Unarchive(string slug, Guid id, CancellationToken ct) => await _records.ArchiveAsync(slug, id, false, ct);

    /// <summary>Schedule, expiry, owner and position.</summary>
    [HttpPatch("{id:guid}/meta")]
    public async Task<ActionResult<CmsRecordDto>> Meta(string slug, Guid id, [FromBody] CmsRecordMetaRequest request, CancellationToken ct) =>
        await _records.UpdateMetaAsync(slug, id, request, ct);

    [HttpPost("{id:guid}/duplicate")]
    public async Task<ActionResult<CmsRecordDto>> Duplicate(string slug, Guid id, CancellationToken ct) =>
        StatusCode(201, await _records.DuplicateAsync(slug, id, ct));

    [HttpGet("{id:guid}/versions")]
    public async Task<ActionResult<List<CmsVersionDto>>> Versions(string slug, Guid id, CancellationToken ct) => await _records.VersionsAsync(slug, id, ct);

    [HttpGet("{id:guid}/versions/{number:int}")]
    public async Task<ActionResult<CmsVersionDto>> Version(string slug, Guid id, int number, CancellationToken ct) =>
        await _records.GetVersionAsync(slug, id, number, ct);

    /// <summary>Restores a version into the working copy (as a draft change; publish to make it live).</summary>
    [HttpPost("{id:guid}/versions/{number:int}/restore")]
    public async Task<ActionResult<CmsRecordDto>> Restore(string slug, Guid id, int number, CancellationToken ct) =>
        await _records.RestoreAsync(slug, id, number, ct);

    /// <summary>Compares two versions: a version number, "current" or "published".</summary>
    [HttpGet("{id:guid}/compare")]
    public async Task<ActionResult<CmsCompareDto>> Compare(string slug, Guid id, [FromQuery] string from, [FromQuery] string to, CancellationToken ct) =>
        await _records.CompareAsync(slug, id, from, to, ct);

    /// <summary>Takes or renews the editing lock. <c>force</c> takes over someone else's lock (needs publish permission).</summary>
    [HttpPost("{id:guid}/lock")]
    public async Task<ActionResult<CmsLockDto>> Lock(string slug, Guid id, [FromQuery] bool force, CancellationToken ct) =>
        await _records.LockAsync(slug, id, force, ct);

    [HttpDelete("{id:guid}/lock")]
    public async Task<IActionResult> Unlock(string slug, Guid id, CancellationToken ct)
    {
        await _records.UnlockAsync(slug, id, ct);
        return NoContent();
    }

    [HttpGet("{id:guid}/activity")]
    public async Task<ActionResult<List<CmsActivityDto>>> Activity(string slug, Guid id, CancellationToken ct) => await _records.ActivityAsync(slug, id, ct);
}

/// <summary>Published records of collections that allow public reading. No sign-in needed.</summary>
[ApiController]
[Route("api/v1/cms/public/{slug}")]
[AllowAnonymous]
[EnableRateLimiting("public")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class CmsPublicController : ControllerBase
{
    private readonly CmsRecordService _records;

    public CmsPublicController(CmsRecordService records) => _records = records;

    [HttpGet]
    public async Task<ActionResult<CmsPublicListDto>> List(string slug, [FromQuery] CmsRecordListQuery query, CancellationToken ct) =>
        await _records.PublicListAsync(slug, query, ct);

    [HttpGet("{idOrSlug}")]
    public async Task<IActionResult> Get(string slug, string idOrSlug, CancellationToken ct)
    {
        var (record, relations) = await _records.PublicGetAsync(slug, idOrSlug, ct);
        return Ok(new { record, relations });
    }
}
