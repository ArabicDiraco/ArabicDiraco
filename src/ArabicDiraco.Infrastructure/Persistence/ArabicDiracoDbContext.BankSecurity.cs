using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Infrastructure.Persistence;

/// <summary>Tables of the crypto withdrawal security rules (whitelist, holds, questionnaire, risk, alerts).</summary>
public partial class ArabicDiracoDbContext
{
    private static void ConfigureBankSecurity(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<BankSecurityPolicy>(b =>
        {
            b.HasIndex(p => p.Key).IsUnique();
            b.Property(p => p.Key).HasMaxLength(40).IsRequired();
            b.Property(p => p.WeightsJson).HasMaxLength(4000).IsRequired();
            b.Property(p => p.BlockedAddresses).HasMaxLength(200_000).IsRequired();
            b.Property(p => p.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<BankSecurityProfile>(b =>
        {
            b.HasIndex(p => p.CustomerId).IsUnique();
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(p => p.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(p => p.MfaSecretCipher).HasMaxLength(400);
            b.Property(p => p.LockReason).HasMaxLength(200);
            b.Property(p => p.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<BankRegisteredDevice>(b =>
        {
            b.HasIndex(d => new { d.CustomerId, d.DeviceHash }).IsUnique();
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(d => d.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(d => d.DeviceHash).HasMaxLength(64).IsRequired();
            b.Property(d => d.Name).HasMaxLength(80).IsRequired();
            b.Property(d => d.Platform).HasMaxLength(20).IsRequired();
            b.Property(d => d.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<BankWithdrawalAddress>(b =>
        {
            b.HasIndex(a => new { a.CustomerId, a.Network, a.Address });
            b.HasIndex(a => new { a.Status, a.ActivatesAtUtc });
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(a => a.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(a => a.Network).HasMaxLength(16).IsRequired();
            b.Property(a => a.Address).HasMaxLength(100).IsRequired();
            b.Property(a => a.Label).HasMaxLength(60).IsRequired();
            b.Property(a => a.Status).HasMaxLength(20).IsRequired();
            b.Property(a => a.Screening).HasMaxLength(16).IsRequired();
            b.Property(a => a.StatusReason).HasMaxLength(500);
            b.Property(a => a.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<BankWithdrawalAddressApproval>(b =>
        {
            b.HasIndex(a => a.AddressId);
            b.HasOne<BankWithdrawalAddress>().WithMany().HasForeignKey(a => a.AddressId).OnDelete(DeleteBehavior.Restrict);
            b.Property(a => a.Action).HasMaxLength(30).IsRequired();
            b.Property(a => a.FromStatus).HasMaxLength(20).IsRequired();
            b.Property(a => a.ToStatus).HasMaxLength(20).IsRequired();
            b.Property(a => a.ActorType).HasMaxLength(20).IsRequired();
            b.Property(a => a.Reason).HasMaxLength(500);
        });

        modelBuilder.Entity<BankSecurityHold>(b =>
        {
            b.HasIndex(h => new { h.CustomerId, h.Status });
            b.HasIndex(h => h.WithdrawalId);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(h => h.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(h => h.Scope).HasMaxLength(16).IsRequired();
            b.Property(h => h.Reason).HasMaxLength(40).IsRequired();
            b.Property(h => h.Status).HasMaxLength(16).IsRequired();
            b.Property(h => h.ReleaseNote).HasMaxLength(500);
        });

        modelBuilder.Entity<BankRecipientQuestionnaire>(b =>
        {
            b.HasIndex(q => q.AddressId);
            b.HasIndex(q => q.WithdrawalId);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(q => q.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(q => q.AnswersJson).HasMaxLength(8000).IsRequired();
            b.Property(q => q.Flags).HasMaxLength(500).IsRequired();
        });

        modelBuilder.Entity<BankCryptoWithdrawal>(b =>
        {
            b.HasIndex(w => w.Reference).IsUnique();
            b.HasIndex(w => new { w.CustomerId, w.IdempotencyKey }).IsUnique();
            b.HasIndex(w => new { w.CustomerId, w.CreatedAtUtc });
            b.HasIndex(w => w.Status);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(w => w.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<BankAccount>().WithMany().HasForeignKey(w => w.AccountId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<BankWithdrawalAddress>().WithMany().HasForeignKey(w => w.AddressId).OnDelete(DeleteBehavior.Restrict);
            b.Property(w => w.Reference).HasMaxLength(20).IsRequired();
            b.Property(w => w.Network).HasMaxLength(16).IsRequired();
            b.Property(w => w.Address).HasMaxLength(100).IsRequired();
            b.Property(w => w.Currency).HasMaxLength(10).IsRequired();
            b.Property(w => w.Status).HasMaxLength(24).IsRequired();
            b.Property(w => w.StatusReason).HasMaxLength(500);
            b.Property(w => w.IdempotencyKey).HasMaxLength(100).IsRequired();
            b.Property(w => w.RequestHash).HasMaxLength(64).IsRequired();
            b.Property(w => w.RiskLevel).HasMaxLength(16);
            b.Property(w => w.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<BankTransactionRiskAssessment>(b =>
        {
            b.HasIndex(a => a.WithdrawalId);
            b.HasOne<BankCryptoWithdrawal>().WithMany().HasForeignKey(a => a.WithdrawalId).OnDelete(DeleteBehavior.Restrict);
            b.Property(a => a.Level).HasMaxLength(16).IsRequired();
            b.Property(a => a.FactorsJson).HasMaxLength(8000).IsRequired();
            b.Property(a => a.Stage).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<BankFraudAlert>(b =>
        {
            b.HasIndex(a => new { a.Status, a.Severity });
            b.HasIndex(a => a.CustomerId);
            b.HasIndex(a => a.WithdrawalId);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(a => a.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(a => a.Severity).HasMaxLength(16).IsRequired();
            b.Property(a => a.Type).HasMaxLength(40).IsRequired();
            b.Property(a => a.Summary).HasMaxLength(500).IsRequired();
            b.Property(a => a.Status).HasMaxLength(16).IsRequired();
            b.Property(a => a.Resolution).HasMaxLength(1000);
        });

        modelBuilder.Entity<BankSecurityEvent>(b =>
        {
            b.HasIndex(e => new { e.CustomerId, e.AtUtc });
            b.HasIndex(e => e.ExternalId).IsUnique();
            b.Property(e => e.Type).HasMaxLength(60).IsRequired();
            b.Property(e => e.ActorType).HasMaxLength(20).IsRequired();
            b.Property(e => e.SubjectType).HasMaxLength(40).IsRequired();
            b.Property(e => e.DataJson).HasMaxLength(4000).IsRequired();
            b.Property(e => e.ExternalId).HasMaxLength(100);
        });

        modelBuilder.Entity<BankAdminInvestigation>(b =>
        {
            b.HasIndex(i => new { i.CustomerId, i.Status });
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(i => i.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(i => i.Status).HasMaxLength(16).IsRequired();
            b.Property(i => i.Notes).HasMaxLength(8000).IsRequired();
            b.Property(i => i.Outcome).HasMaxLength(1000);
        });

        modelBuilder.Entity<BankWithdrawalLimit>(b =>
        {
            b.HasIndex(l => new { l.CustomerId, l.Currency, l.Network }).IsUnique();
            b.Property(l => l.Currency).HasMaxLength(10).IsRequired();
            b.Property(l => l.Network).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<BankAuthenticationChallenge>(b =>
        {
            b.HasIndex(c => new { c.CustomerId, c.UserId, c.Purpose, c.Status });
            b.Property(c => c.Purpose).HasMaxLength(30).IsRequired();
            b.Property(c => c.Status).HasMaxLength(16).IsRequired();
        });
    }
}
