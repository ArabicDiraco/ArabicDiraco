using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Infrastructure.Persistence;

/// <summary>Tables of account plans and monthly fees.</summary>
public partial class ArabicDiracoDbContext
{
    private static void ConfigureBilling(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<BillingPlan>(b =>
        {
            b.HasIndex(p => p.Key).IsUnique();
            b.Property(p => p.Key).HasMaxLength(40).IsRequired();
            b.Property(p => p.Name).HasMaxLength(60).IsRequired();
            b.Property(p => p.Audience).HasMaxLength(16).IsRequired();
            b.Property(p => p.AccountType).HasMaxLength(30).IsRequired();
            b.Property(p => p.Currency).HasMaxLength(3).IsRequired();
            b.Property(p => p.FeaturesJson).HasMaxLength(4000).IsRequired();
            b.Property(p => p.DisclosuresJson).HasMaxLength(8000).IsRequired();
            b.Property(p => p.Conditions).HasMaxLength(500);
            b.Property(p => p.Status).HasMaxLength(16).IsRequired();
            b.Property(p => p.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<BillingPricingHistory>(b =>
        {
            b.HasIndex(h => new { h.PlanId, h.PricingVersion });
            b.HasOne<BillingPlan>().WithMany().HasForeignKey(h => h.PlanId).OnDelete(DeleteBehavior.Restrict);
            b.Property(h => h.FeaturesJson).HasMaxLength(4000).IsRequired();
            b.Property(h => h.DisclosuresJson).HasMaxLength(8000).IsRequired();
            b.Property(h => h.Reason).HasMaxLength(300).IsRequired();
        });

        modelBuilder.Entity<BillingPolicy>(b =>
        {
            b.HasIndex(p => p.Key).IsUnique();
            b.Property(p => p.Key).HasMaxLength(20).IsRequired();
            b.Property(p => p.RetryDaysJson).HasMaxLength(200).IsRequired();
            b.Property(p => p.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<BillingSubscription>(b =>
        {
            b.HasIndex(s => new { s.CustomerId, s.Status });
            b.HasIndex(s => new { s.Status, s.NextBillingDate });
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(s => s.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<BillingPlan>().WithMany().HasForeignKey(s => s.PlanId).OnDelete(DeleteBehavior.Restrict);
            b.Property(s => s.PlanKey).HasMaxLength(40).IsRequired();
            b.Property(s => s.Currency).HasMaxLength(3).IsRequired();
            b.Property(s => s.Status).HasMaxLength(24).IsRequired();
            b.Property(s => s.ConsentTermsJson).HasMaxLength(16000).IsRequired();
            b.Property(s => s.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<BillingInvoice>(b =>
        {
            b.HasIndex(i => i.IdempotencyKey).IsUnique();
            b.HasIndex(i => i.Reference).IsUnique();
            b.HasIndex(i => new { i.CustomerId, i.BillingDate });
            b.HasIndex(i => new { i.Status, i.NextAttemptAtUtc });
            b.HasOne<BillingSubscription>().WithMany().HasForeignKey(i => i.SubscriptionId).OnDelete(DeleteBehavior.Restrict);
            b.Property(i => i.Reference).HasMaxLength(20).IsRequired();
            b.Property(i => i.Period).HasMaxLength(7).IsRequired();
            b.Property(i => i.PlanKey).HasMaxLength(40).IsRequired();
            b.Property(i => i.PlanName).HasMaxLength(60).IsRequired();
            b.Property(i => i.Currency).HasMaxLength(3).IsRequired();
            b.Property(i => i.Status).HasMaxLength(16).IsRequired();
            b.Property(i => i.WaiverReason).HasMaxLength(300);
            b.Property(i => i.IdempotencyKey).HasMaxLength(100).IsRequired();
            b.Property(i => i.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<BillingPaymentAttempt>(b =>
        {
            b.HasIndex(a => a.InvoiceId);
            b.HasOne<BillingInvoice>().WithMany().HasForeignKey(a => a.InvoiceId).OnDelete(DeleteBehavior.Restrict);
            b.Property(a => a.Trigger).HasMaxLength(16).IsRequired();
            b.Property(a => a.Outcome).HasMaxLength(16).IsRequired();
            b.Property(a => a.Reason).HasMaxLength(60);
        });

        modelBuilder.Entity<BillingNotification>(b =>
        {
            b.HasIndex(n => n.Key).IsUnique();
            b.Property(n => n.Key).HasMaxLength(120).IsRequired();
            b.Property(n => n.Kind).HasMaxLength(20).IsRequired();
        });

        modelBuilder.Entity<BillingWaiver>(b =>
        {
            b.HasIndex(w => new { w.CustomerId, w.Status });
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(w => w.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(w => w.Kind).HasMaxLength(16).IsRequired();
            b.Property(w => w.Reason).HasMaxLength(300).IsRequired();
            b.Property(w => w.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<BillingEvent>(b =>
        {
            b.HasIndex(e => new { e.CustomerId, e.AtUtc });
            b.Property(e => e.Type).HasMaxLength(60).IsRequired();
            b.Property(e => e.SubjectType).HasMaxLength(30).IsRequired();
            b.Property(e => e.ActorType).HasMaxLength(16).IsRequired();
            b.Property(e => e.DataJson).HasMaxLength(8000).IsRequired();
        });
    }
}
