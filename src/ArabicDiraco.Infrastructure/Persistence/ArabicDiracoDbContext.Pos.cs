using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Infrastructure.Persistence;

/// <summary>Tables of Arabic Diraco POS (catalogue, shifts, orders, payments, refunds, payouts).</summary>
public partial class ArabicDiracoDbContext
{
    private static void ConfigurePos(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<PosLocation>(b =>
        {
            b.HasIndex(l => l.CustomerId);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(l => l.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(l => l.Name).HasMaxLength(80).IsRequired();
            b.Property(l => l.Address).HasMaxLength(200).IsRequired();
            b.Property(l => l.Emirate).HasMaxLength(20).IsRequired();
            b.Property(l => l.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<PosStaff>(b =>
        {
            b.HasIndex(s => s.CustomerId);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(s => s.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(s => s.Name).HasMaxLength(80).IsRequired();
            b.Property(s => s.Role).HasMaxLength(16).IsRequired();
            b.Property(s => s.PinHash).HasMaxLength(200).IsRequired();
            b.Property(s => s.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<PosDevice>(b =>
        {
            b.HasIndex(d => d.CustomerId);
            b.HasOne<PosLocation>().WithMany().HasForeignKey(d => d.LocationId).OnDelete(DeleteBehavior.Restrict);
            b.Property(d => d.Name).HasMaxLength(80).IsRequired();
            b.Property(d => d.Kind).HasMaxLength(24).IsRequired();
            b.Property(d => d.Provider).HasMaxLength(32).IsRequired();
            b.Property(d => d.ProviderTerminalId).HasMaxLength(100);
            b.Property(d => d.Integrity).HasMaxLength(16).IsRequired();
            b.Property(d => d.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<PosProduct>(b =>
        {
            b.HasIndex(p => new { p.CustomerId, p.Sku }).IsUnique();
            b.HasIndex(p => new { p.CustomerId, p.Barcode });
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(p => p.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(p => p.Sku).HasMaxLength(40).IsRequired();
            b.Property(p => p.Barcode).HasMaxLength(40);
            b.Property(p => p.Name).HasMaxLength(120).IsRequired();
            b.Property(p => p.Category).HasMaxLength(60).IsRequired();
            b.Property(p => p.VatRate).HasMaxLength(16).IsRequired();
            b.Property(p => p.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<PosStock>(b =>
        {
            b.HasIndex(s => new { s.ProductId, s.LocationId }).IsUnique();
            b.HasOne<PosProduct>().WithMany().HasForeignKey(s => s.ProductId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<PosLocation>().WithMany().HasForeignKey(s => s.LocationId).OnDelete(DeleteBehavior.Restrict);
            b.Property(s => s.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<PosStockMovement>(b =>
        {
            b.HasIndex(m => new { m.ProductId, m.LocationId, m.AtUtc });
            b.HasIndex(m => m.OrderId);
            b.Property(m => m.Reason).HasMaxLength(16).IsRequired();
            b.Property(m => m.Note).HasMaxLength(200);
        });

        modelBuilder.Entity<PosCustomer>(b =>
        {
            b.HasIndex(c => c.CustomerId);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(c => c.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(c => c.Name).HasMaxLength(120).IsRequired();
            b.Property(c => c.Phone).HasMaxLength(20);
            b.Property(c => c.Email).HasMaxLength(200);
            b.Property(c => c.Notes).HasMaxLength(500);
        });

        modelBuilder.Entity<PosShift>(b =>
        {
            b.HasIndex(s => new { s.CustomerId, s.Status });
            b.HasIndex(s => new { s.DeviceId, s.Status });
            b.HasOne<PosDevice>().WithMany().HasForeignKey(s => s.DeviceId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<PosStaff>().WithMany().HasForeignKey(s => s.StaffId).OnDelete(DeleteBehavior.Restrict);
            b.Property(s => s.Status).HasMaxLength(16).IsRequired();
            b.Property(s => s.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<PosCashMovement>(b =>
        {
            b.HasIndex(c => c.ShiftId);
            b.HasOne<PosShift>().WithMany().HasForeignKey(c => c.ShiftId).OnDelete(DeleteBehavior.Restrict);
            b.Property(c => c.Type).HasMaxLength(16).IsRequired();
            b.Property(c => c.Note).HasMaxLength(200);
        });

        modelBuilder.Entity<PosOrder>(b =>
        {
            b.HasIndex(o => o.Reference).IsUnique();
            b.HasIndex(o => new { o.CustomerId, o.IdempotencyKey }).IsUnique();
            b.HasIndex(o => new { o.CustomerId, o.PaidAtUtc });
            b.HasIndex(o => o.ShiftId);
            b.HasOne<PosShift>().WithMany().HasForeignKey(o => o.ShiftId).OnDelete(DeleteBehavior.Restrict);
            b.HasMany(o => o.Lines).WithOne().HasForeignKey(l => l.OrderId).OnDelete(DeleteBehavior.Restrict);
            b.Property(o => o.Reference).HasMaxLength(20).IsRequired();
            b.Property(o => o.Status).HasMaxLength(20).IsRequired();
            b.Property(o => o.Currency).HasMaxLength(3).IsRequired();
            b.Property(o => o.IdempotencyKey).HasMaxLength(100).IsRequired();
            b.Property(o => o.RequestHash).HasMaxLength(64).IsRequired();
            b.Property(o => o.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<PosOrderLine>(b =>
        {
            b.Property(l => l.Name).HasMaxLength(120).IsRequired();
            b.Property(l => l.Sku).HasMaxLength(40);
            b.Property(l => l.VatRate).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<PosPayment>(b =>
        {
            b.HasIndex(p => p.Reference).IsUnique();
            b.HasIndex(p => new { p.CustomerId, p.IdempotencyKey }).IsUnique();
            b.HasIndex(p => new { p.Provider, p.ProviderSessionId });
            b.HasIndex(p => new { p.CustomerId, p.Status });
            b.HasIndex(p => p.OrderId);
            b.HasOne<PosOrder>().WithMany().HasForeignKey(p => p.OrderId).OnDelete(DeleteBehavior.Restrict);
            b.Property(p => p.Reference).HasMaxLength(20).IsRequired();
            b.Property(p => p.Method).HasMaxLength(8).IsRequired();
            b.Property(p => p.Provider).HasMaxLength(32).IsRequired();
            b.Property(p => p.Mode).HasMaxLength(8).IsRequired();
            b.Property(p => p.Status).HasMaxLength(16).IsRequired();
            b.Property(p => p.ProviderSessionId).HasMaxLength(100);
            b.Property(p => p.ProviderReference).HasMaxLength(100);
            b.Property(p => p.CardBrand).HasMaxLength(20);
            b.Property(p => p.CardLast4).HasMaxLength(4);
            b.Property(p => p.Wallet).HasMaxLength(16);
            b.Property(p => p.AuthCode).HasMaxLength(12);
            b.Property(p => p.DeclineReason).HasMaxLength(200);
            b.Property(p => p.IdempotencyKey).HasMaxLength(100).IsRequired();
            b.Property(p => p.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<PosRefund>(b =>
        {
            b.HasIndex(r => r.Reference).IsUnique();
            b.HasIndex(r => new { r.CustomerId, r.IdempotencyKey }).IsUnique();
            b.HasIndex(r => r.ProviderReference);
            b.HasIndex(r => r.OrderId);
            b.HasOne<PosPayment>().WithMany().HasForeignKey(r => r.PaymentId).OnDelete(DeleteBehavior.Restrict);
            b.Property(r => r.Reference).HasMaxLength(20).IsRequired();
            b.Property(r => r.Reason).HasMaxLength(200).IsRequired();
            b.Property(r => r.Status).HasMaxLength(16).IsRequired();
            b.Property(r => r.ProviderReference).HasMaxLength(100);
            b.Property(r => r.LinesJson).HasMaxLength(20_000).IsRequired();
            b.Property(r => r.IdempotencyKey).HasMaxLength(100).IsRequired();
        });

        modelBuilder.Entity<PosSettlement>(b =>
        {
            b.HasIndex(s => new { s.Provider, s.ProviderPayoutId }).IsUnique();
            b.HasIndex(s => new { s.CustomerId, s.SettledAtUtc });
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(s => s.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(s => s.Provider).HasMaxLength(32).IsRequired();
            b.Property(s => s.Mode).HasMaxLength(8).IsRequired();
            b.Property(s => s.ProviderPayoutId).HasMaxLength(100).IsRequired();
            b.Property(s => s.Currency).HasMaxLength(3).IsRequired();
        });

        modelBuilder.Entity<PosSettlementLine>(b =>
        {
            b.HasIndex(l => l.SettlementId);
            b.HasIndex(l => l.PaymentId).IsUnique().HasFilter("\"PaymentId\" IS NOT NULL");
            b.HasIndex(l => l.RefundId).IsUnique().HasFilter("\"RefundId\" IS NOT NULL");
            b.HasOne<PosSettlement>().WithMany().HasForeignKey(l => l.SettlementId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<PosProviderEvent>(b =>
        {
            b.HasIndex(e => new { e.Provider, e.EventId }).IsUnique();
            b.Property(e => e.Provider).HasMaxLength(32).IsRequired();
            b.Property(e => e.EventId).HasMaxLength(100).IsRequired();
            b.Property(e => e.Type).HasMaxLength(40).IsRequired();
            b.Property(e => e.Outcome).HasMaxLength(16).IsRequired();
            b.Property(e => e.Detail).HasMaxLength(500);
        });

        modelBuilder.Entity<PosEvent>(b =>
        {
            b.HasIndex(e => new { e.CustomerId, e.AtUtc });
            b.Property(e => e.Type).HasMaxLength(60).IsRequired();
            b.Property(e => e.SubjectType).HasMaxLength(30).IsRequired();
            b.Property(e => e.DataJson).HasMaxLength(8000).IsRequired();
        });
    }
}
