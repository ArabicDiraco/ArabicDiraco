using System.Security.Cryptography;
using System.Text;
using ArabicDiraco.Application.Diro;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace ArabicDiraco.Infrastructure.Diro;

public static class DiroRegistration
{
    /// <summary>
    /// Registers the DIRO payment platform: the engine, its services and the providers (Mollie, Stripe, and the Wero
    /// direct adapter, which stays off). <paramref name="requireEncryptionKey"/> is true outside development and tests:
    /// then <c>Diro:EncryptionKey</c> must be set, because it protects webhook secrets and admin second factors at rest.
    /// </summary>
    public static IServiceCollection AddDiro(this IServiceCollection services, IConfiguration config, bool requireEncryptionKey)
    {
        services.AddOptions<DiroOptions>()
            .Bind(config.GetSection(DiroOptions.SectionName))
            .Validate(o => o.Problem() is null, "Diro settings can't be used: check CheckoutBaseUrl, the provider keys (test keys unless Diro:LiveApproved) and EncryptionKey.")
            .Validate(o => !requireEncryptionKey || !string.IsNullOrWhiteSpace(o.EncryptionKey), "Diro:EncryptionKey (32 bytes, base64) is required outside development.")
            .ValidateOnStart();

        services.AddSingleton<IDiroSecretBox>(sp =>
        {
            var key = config[$"{DiroOptions.SectionName}:EncryptionKey"];
            if (!string.IsNullOrWhiteSpace(key)) return new DiroSecretBox(Convert.FromBase64String(key));
            sp.GetService<ILoggerFactory>()?.CreateLogger("Diro").LogWarning("Diro:EncryptionKey isn't set: using a development key. Never run like this in production.");
            return new DiroSecretBox(SHA256.HashData(Encoding.UTF8.GetBytes("diro-development-only-key")));
        });

        services.AddHttpClient<MollieProvider>(c => c.Timeout = TimeSpan.FromSeconds(20));
        services.AddHttpClient<StripeProvider>(c => c.Timeout = TimeSpan.FromSeconds(30));
        services.AddTransient<IDiroPaymentProvider>(sp => sp.GetRequiredService<MollieProvider>());
        services.AddTransient<IDiroPaymentProvider>(sp => sp.GetRequiredService<StripeProvider>());
        services.AddTransient<IDiroPaymentProvider, WeroDirectProvider>();

        services.AddHttpClient(DiroWebhookSender.ClientName, c => c.Timeout = TimeSpan.FromSeconds(10))
            .ConfigurePrimaryHttpMessageHandler(DiroWebhookSender.Handler);
        services.AddSingleton<DiroWebhookSender>();

        services.AddScoped<DiroEngine>();
        services.AddScoped<DiroKeyService>();
        services.AddScoped<DiroWebhookService>();
        services.AddScoped<DiroRequestService>();
        services.AddScoped<DiroReportService>();
        services.AddScoped<DiroAdminService>();
        return services;
    }
}
