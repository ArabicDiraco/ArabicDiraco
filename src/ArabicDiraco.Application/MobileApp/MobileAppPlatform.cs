using ArabicDiraco.Application.Cms;

namespace ArabicDiraco.Application.MobileApp;

/// <summary>Permission resource of the iPhone app's settings. Only administrators have it by default.</summary>
public static class MobileAppResources
{
    public const string App = "mobile.app";
}

public sealed class MobileAppPlatformModule : ICmsModule
{
    public CmsModuleDefinition Definition { get; } = new()
    {
        Key = "mobile-app",
        Name = "iPhone app",
        Description = "What the Arabic Diraco iPhone app shows: tabs, news sections, tiles, switches, messages and the oldest version allowed.",
        Version = "1.0.0",
        CanDisable = false,
        Dependencies = new Dictionary<string, string> { ["core"] = "1.0.0", ["security"] = "1.0.0" },
        Resources = new[]
        {
            new CmsResourceDefinition
            {
                Key = MobileAppResources.App, Label = "iPhone app", Group = "Websites",
                Actions = new[] { CmsActions.Read, CmsActions.Update }
            }
        },
        Navigation = new[]
        {
            new CmsNavItem
            {
                Label = "iPhone app", Path = "/mobile-app", Icon = "smartphone", Group = "websites",
                Resource = MobileAppResources.App, Action = CmsActions.Read,
                Keywords = "ios iphone mobile app tabs sections tiles notice maintenance update version"
            }
        }
    };
}
