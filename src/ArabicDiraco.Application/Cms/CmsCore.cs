using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using ArabicDiraco.Domain.Enums;

namespace ArabicDiraco.Application.Cms;

/// <summary>An expected failure of a CMS operation, returned to the caller as <c>{ success: false, error: { code, message, details } }</c>.</summary>
public sealed class CmsException : Exception
{
    public int Status { get; }
    public string Code { get; }
    public object? Details { get; }

    public CmsException(int status, string code, string message, object? details = null) : base(message)
    {
        Status = status;
        Code = code;
        Details = details;
    }

    public static CmsException NotFound(string what) => new(404, "NOT_FOUND", $"{what} was not found.");
    public static CmsException Forbidden(string message = "You do not have permission to do this.") => new(403, "FORBIDDEN", message);
    public static CmsException Unauthenticated() => new(401, "UNAUTHENTICATED", "Sign in to continue.");
    public static CmsException Invalid(string message, object? details = null) => new(400, "VALIDATION_ERROR", message, details);
    public static CmsException Conflict(string code, string message, object? details = null) => new(409, code, message, details);
}

/// <summary>Who is making the current request, and where.</summary>
public interface ICmsRequestContext
{
    Guid? UserId { get; }
    string? Email { get; }
    UserRole? Role { get; }
    bool IsAuthenticated { get; }
    string? IpAddress { get; }
    string? UserAgent { get; }
    /// <summary>Development, Staging, Production (or Testing).</summary>
    string Environment { get; }
}

public static class CmsJson
{
    public static readonly JsonSerializerOptions Options = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        PropertyNameCaseInsensitive = true
    };

    public static string Serialize<T>(T value) => JsonSerializer.Serialize(value, Options);

    public static T Deserialize<T>(string? json, T fallback)
    {
        if (string.IsNullOrWhiteSpace(json)) return fallback;
        try { return JsonSerializer.Deserialize<T>(json, Options) ?? fallback; }
        catch (JsonException) { return fallback; }
    }

    public static JsonObject ParseObject(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return new JsonObject();
        try { return JsonNode.Parse(json) as JsonObject ?? new JsonObject(); }
        catch (JsonException) { return new JsonObject(); }
    }

    public static string ToJson(JsonNode? node) => node?.ToJsonString(Options) ?? "null";

    public static JsonNode? Clone(JsonNode? node) => node?.DeepClone();

    /// <summary>Structural equality of two JSON values (numbers compared by value).</summary>
    public static bool Equal(JsonNode? a, JsonNode? b)
    {
        if (TryNumber(a, out var x) && TryNumber(b, out var y)) return x.Equals(y);
        if (a is null || b is null) return a is null && b is null;
        return JsonNode.DeepEquals(JsonNode.Parse(a.ToJsonString()), JsonNode.Parse(b.ToJsonString()));
    }

    /// <summary>Reads a JSON number, whichever way the value was created.</summary>
    public static bool TryNumber(JsonNode? node, out double number)
    {
        number = 0;
        return node is JsonValue v && v.GetValueKind() == JsonValueKind.Number &&
               double.TryParse(v.ToJsonString(), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out number);
    }

    public static bool TryBool(JsonNode? node, out bool value)
    {
        value = false;
        if (node is not JsonValue v) return false;
        var kind = v.GetValueKind();
        if (kind is not (JsonValueKind.True or JsonValueKind.False)) return false;
        value = kind == JsonValueKind.True;
        return true;
    }

    /// <summary>Reads a value at a path such as ["address", "city"].</summary>
    public static JsonNode? At(JsonObject data, IReadOnlyList<string> path)
    {
        JsonNode? current = data;
        foreach (var segment in path)
        {
            if (current is JsonObject obj && obj.TryGetPropertyValue(segment, out var next)) current = next;
            else return null;
        }
        return current;
    }

    public static bool IsEmpty(JsonNode? node) => node switch
    {
        null => true,
        JsonValue v when v.TryGetValue<string>(out var s) => string.IsNullOrWhiteSpace(s),
        JsonArray a => a.Count == 0,
        _ => false
    };

    public static string? AsString(JsonNode? node) => node is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;
}

public static partial class CmsText
{
    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex NonSlug();

    /// <summary>"Gold Plan 2026" → "gold-plan-2026". Text without Latin letters or digits gives an empty slug.</summary>
    public static string Slugify(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return string.Empty;
        var normalized = text.Trim().ToLowerInvariant().Normalize(System.Text.NormalizationForm.FormD);
        var ascii = new System.Text.StringBuilder();
        foreach (var c in normalized)
            if (System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c) != System.Globalization.UnicodeCategory.NonSpacingMark)
                ascii.Append(c);
        var slug = NonSlug().Replace(ascii.ToString(), "-").Trim('-');
        return slug.Length > 200 ? slug[..200].Trim('-') : slug;
    }

    public static string Truncate(string? text, int max) =>
        string.IsNullOrEmpty(text) ? string.Empty : text.Length <= max ? text : text[..max];
}
