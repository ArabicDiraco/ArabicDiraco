using System.Text.Json.Nodes;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>Arabic Diraco banking (sandbox): customers, the customer sub-ledger, payments, cards and compliance.</summary>
public sealed class BankingPlatformModule : ICmsModule
{
    public const string ModuleKey = "banking";

    public CmsModuleDefinition Definition { get; } = new()
    {
        Key = ModuleKey,
        Name = "Banking (sandbox)",
        Description = "Personal and business banking on a double-entry customer sub-ledger: accounts, transfers, exchange, cards, KYC/KYB, screening, monitoring and reconciliation. Sandbox providers and simulated money only.",
        Version = "0.1.0",
        CanDisable = false,
        Dependencies = new Dictionary<string, string> { ["core"] = "1.0.0", ["security"] = "1.0.0", ["ledger"] = "1.0.0" },
        Resources = new[]
        {
            new CmsResourceDefinition
            {
                Key = BankingResources.Customers, Label = "Banking customers", Group = "Banking",
                Actions = new[] { CmsActions.Read, CmsActions.Manage }
            },
            new CmsResourceDefinition
            {
                Key = BankingResources.Compliance, Label = "Banking compliance cases", Group = "Banking",
                Actions = new[] { CmsActions.Read, CmsActions.Update, CmsActions.Publish }
            },
            new CmsResourceDefinition
            {
                Key = BankingResources.Payments, Label = "Banking payments", Group = "Banking",
                Actions = new[] { CmsActions.Read, CmsActions.Update, CmsActions.Publish }
            },
            new CmsResourceDefinition
            {
                Key = BankingResources.Cards, Label = "Banking cards", Group = "Banking",
                Actions = new[] { CmsActions.Read, CmsActions.Update }
            },
            new CmsResourceDefinition
            {
                Key = BankingResources.Ledger, Label = "Banking sub-ledger", Group = "Banking",
                Actions = new[] { CmsActions.Read, CmsActions.Manage }
            },
            new CmsResourceDefinition
            {
                Key = BankingResources.Security, Label = "Crypto withdrawal security", Group = "Banking",
                Actions = new[] { CmsActions.Read, CmsActions.Update, CmsActions.Publish, CmsActions.Manage }
            },
            new CmsResourceDefinition
            {
                Key = BankingResources.Billing, Label = "Account plans and monthly fees", Group = "Banking",
                Actions = new[] { CmsActions.Read, CmsActions.Update, CmsActions.Publish, CmsActions.Manage }
            }
        },
        // The operations and compliance console lives in the admin app; each entry shows only to people who may read it.
        Navigation = new[]
        {
            new CmsNavItem { Label = "Banking overview", Path = "/banking", Icon = "landmark", Group = "banking", Resource = BankingResources.Customers,
                Keywords = "bank sandbox neobank summary customer funds" },
            new CmsNavItem { Label = "Bank customers", Path = "/banking/customers", Icon = "users", Group = "banking", Resource = BankingResources.Customers,
                Keywords = "kyc kyb accounts freeze risk personal business" },
            new CmsNavItem { Label = "Compliance cases", Path = "/banking/cases", Icon = "shield", Group = "banking", Resource = BankingResources.Compliance,
                Keywords = "aml sanctions screening monitoring suspicious sar kyc review" },
            new CmsNavItem { Label = "Bank transfers", Path = "/banking/transfers", Icon = "activity", Group = "banking", Resource = BankingResources.Payments,
                Keywords = "payments rail fx external internal reversal" },
            new CmsNavItem { Label = "Bank ledger", Path = "/banking/ledger", Icon = "scale", Group = "banking", Resource = BankingResources.Ledger,
                Keywords = "reconciliation postings system accounts sandbox funding" },
            new CmsNavItem { Label = "Crypto security", Path = "/banking/security", Icon = "shield", Group = "banking", Resource = BankingResources.Security,
                Keywords = "fraud whitelist withdrawal risk review scam hold alert investigation" },
            new CmsNavItem { Label = "Plans & billing", Path = "/banking/billing", Icon = "receipt", Group = "banking", Resource = BankingResources.Billing,
                Keywords = "subscription monthly fee pricing plan invoice waive retry overdue package" }
        }
    };
}

/// <summary>Reverses a banking transaction with a compensating transaction, once a second person approves.</summary>
public sealed class BankingReverseApprovalOperation : ICmsApprovalOperation
{
    public string Key => "banking.reverse";
    public string Label => "Reverse a banking transaction";
    public string Impact => CmsImpact.High;

    public Task<CmsApprovalPlan> PrepareAsync(IServiceProvider services, JsonObject input, CancellationToken ct) =>
        services.GetRequiredService<BankingOpsService>().PlanReverseAsync(CmsApprovalOperations.RequiredGuid(input, "transaction"), ct);

    public async Task<object?> ExecuteAsync(IServiceProvider services, CmsApprovalRequest request, JsonObject input, CancellationToken ct) =>
        await services.GetRequiredService<BankingOpsService>().ReverseAsync(CmsApprovalOperations.RequiredGuid(input, "transaction"),
            CmsApprovalOperations.RequiredString(input, "reason", 300), ct);
}

public static class BankingRegistration
{
    /// <summary>
    /// Registers banking with the sandbox providers. Refuses any mode but <c>sandbox</c>: a production mode needs licensed
    /// partners, contracts and the founder's approval, and its adapters don't exist yet (APPROVAL_REQUIRED.md).
    /// The host binds <see cref="BankingOptions"/> from the <c>Banking</c> configuration section.
    /// </summary>
    public static IServiceCollection AddBanking(this IServiceCollection services, string? configuredMode)
    {
        var mode = configuredMode ?? BankingOptions.SandboxMode;
        if (!string.Equals(mode, BankingOptions.SandboxMode, StringComparison.Ordinal))
            throw new InvalidOperationException(
                $"Banking:Mode is '{mode}'. Only 'sandbox' is available: real providers, real money and real customers need the founder's approval and licensed partners first.");
        services.AddSingleton<ICmsModule, BankingPlatformModule>();
        services.AddSingleton<ICmsApprovalOperation, BankingReverseApprovalOperation>();
        services.AddSingleton<ICmsApprovalOperation, BankingSecurityReleaseApprovalOperation>();
        services.TryAddSingleton(new BankSecurityClock(TimeProvider.System));
        services.AddSingleton<IKycProvider, SandboxKycProvider>();
        services.AddSingleton<IScreeningProvider, SandboxScreeningProvider>();
        services.AddSingleton<IFxRateProvider, SandboxFxRateProvider>();
        services.AddSingleton<IPaymentRailProvider, SandboxPaymentRailProvider>();
        services.AddSingleton<ICardIssuingProvider, SandboxCardIssuingProvider>();
        services.AddScoped<BankLedger>();
        services.AddScoped<BankTransferEngine>();
        services.AddScoped<BankingService>();
        services.AddScoped<BankingOpsService>();
        services.AddScoped<WirelessSecurityService>();
        services.AddScoped<BankLedgerMirror>();
        services.AddScoped<BankSecurityService>();
        services.AddScoped<BankSecurityOpsService>();
        // Arabic Diraco POS: each payment provider is its own adapter; only the sandbox test acquirer exists so far.
        services.AddSingleton<IPosPaymentProvider, SandboxPosProvider>();
        services.AddScoped<PosService>();
        services.AddScoped<BillingService>();
        services.AddScoped<BillingOpsService>();
        return services;
    }
}
