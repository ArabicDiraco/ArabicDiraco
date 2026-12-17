using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Common;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Infrastructure.Persistence;

public partial class ArabicDiracoDbContext : DbContext, IApplicationDbContext
{
    public ArabicDiracoDbContext(DbContextOptions<ArabicDiracoDbContext> options) : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<CreatorProfile> CreatorProfiles => Set<CreatorProfile>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Tag> Tags => Set<Tag>();
    public DbSet<Article> Articles => Set<Article>();
    public DbSet<ArticleCategory> ArticleCategories => Set<ArticleCategory>();
    public DbSet<ArticleTag> ArticleTags => Set<ArticleTag>();
    public DbSet<Podcast> Podcasts => Set<Podcast>();
    public DbSet<PodcastEpisode> PodcastEpisodes => Set<PodcastEpisode>();
    public DbSet<AudioTrack> AudioTracks => Set<AudioTrack>();
    public DbSet<RadioStation> RadioStations => Set<RadioStation>();
    public DbSet<RadioScheduleItem> RadioScheduleItems => Set<RadioScheduleItem>();
    public DbSet<Book> Books => Set<Book>();
    public DbSet<BookChapter> BookChapters => Set<BookChapter>();
    public DbSet<ReadingProgress> ReadingProgresses => Set<ReadingProgress>();
    public DbSet<BookBookmark> BookBookmarks => Set<BookBookmark>();
    public DbSet<Playlist> Playlists => Set<Playlist>();
    public DbSet<PlaylistItem> PlaylistItems => Set<PlaylistItem>();
    public DbSet<Collection> Collections => Set<Collection>();
    public DbSet<CollectionItem> CollectionItems => Set<CollectionItem>();
    public DbSet<MediaUpload> MediaUploads => Set<MediaUpload>();
    public DbSet<Media> Media => Set<Media>();
    public DbSet<MediaPlayEvent> MediaPlayEvents => Set<MediaPlayEvent>();
    public DbSet<Comment> Comments => Set<Comment>();
    public DbSet<Like> Likes => Set<Like>();
    public DbSet<Follow> Follows => Set<Follow>();
    public DbSet<Subscription> Subscriptions => Set<Subscription>();
    public DbSet<ListeningHistory> ListeningHistories => Set<ListeningHistory>();
    public DbSet<SavedItem> SavedItems => Set<SavedItem>();
    public DbSet<FeaturedContent> FeaturedContents => Set<FeaturedContent>();
    public DbSet<ReadingHistory> ReadingHistories => Set<ReadingHistory>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<ContentReport> ContentReports => Set<ContentReport>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<AnalyticsEvent> AnalyticsEvents => Set<AnalyticsEvent>();
    public DbSet<MediaProcessingJob> MediaProcessingJobs => Set<MediaProcessingJob>();
    public DbSet<MediaManifest> MediaManifests => Set<MediaManifest>();
    public DbSet<MediaVersion> MediaVersions => Set<MediaVersion>();
    public DbSet<ResumableUpload> ResumableUploads => Set<ResumableUpload>();
    public DbSet<ResumableUploadPart> ResumableUploadParts => Set<ResumableUploadPart>();

    // Step 6: Personalization, Devices & Monetization
    public DbSet<UserPreference> UserPreferences => Set<UserPreference>();
    public DbSet<UserInterest> UserInterests => Set<UserInterest>();
    public DbSet<UserNotificationPreference> UserNotificationPreferences => Set<UserNotificationPreference>();
    public DbSet<RecommendationEvent> RecommendationEvents => Set<RecommendationEvent>();
    public DbSet<PlaybackSession> PlaybackSessions => Set<PlaybackSession>();
    public DbSet<UserDevice> UserDevices => Set<UserDevice>();
    public DbSet<CreatorSubscription> CreatorSubscriptions => Set<CreatorSubscription>();
    public DbSet<ContentEntitlement> ContentEntitlements => Set<ContentEntitlement>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<FinancialTransaction> FinancialTransactions => Set<FinancialTransaction>();
    public DbSet<CreatorEarning> CreatorEarnings => Set<CreatorEarning>();
    public DbSet<CreatorPayout> CreatorPayouts => Set<CreatorPayout>();
    public DbSet<Promotion> Promotions => Set<Promotion>();
    public DbSet<DailyContentStats> DailyContentStats => Set<DailyContentStats>();
    public DbSet<DailyCreatorStats> DailyCreatorStats => Set<DailyCreatorStats>();
    public DbSet<WebhookEventRecord> WebhookEventRecords => Set<WebhookEventRecord>();

    // Step 7: Operations & Reliability
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();
    public DbSet<OutboxDelivery> OutboxDeliveries => Set<OutboxDelivery>();
    public DbSet<AbuseEvent> AbuseEvents => Set<AbuseEvent>();

    // Step 8: Developer Platform & API Ecosystem
    public DbSet<DeveloperAccount> DeveloperAccounts => Set<DeveloperAccount>();
    public DbSet<DeveloperApplication> DeveloperApplications => Set<DeveloperApplication>();
    public DbSet<ApiKey> ApiKeys => Set<ApiKey>();
    public DbSet<OAuthAuthorizationCode> OAuthAuthorizationCodes => Set<OAuthAuthorizationCode>();
    public DbSet<OAuthToken> OAuthTokens => Set<OAuthToken>();
    public DbSet<WebhookEndpoint> WebhookEndpoints => Set<WebhookEndpoint>();
    public DbSet<WebhookDelivery> WebhookDeliveries => Set<WebhookDelivery>();
    public DbSet<ApiUsageEvent> ApiUsageEvents => Set<ApiUsageEvent>();
    public DbSet<PartnerApplication> PartnerApplications => Set<PartnerApplication>();
    public DbSet<DeveloperAuditLog> DeveloperAuditLogs => Set<DeveloperAuditLog>();
    public DbSet<IdempotencyRecord> IdempotencyRecords => Set<IdempotencyRecord>();

    // Websites managed by the CMS (e.g. the DIRACO corporate site)
    public DbSet<Site> Sites => Set<Site>();
    public DbSet<SitePage> SitePages => Set<SitePage>();
    public DbSet<SiteEntry> SiteEntries => Set<SiteEntry>();

    public DbSet<CmsCollection> CmsCollections => Set<CmsCollection>();
    public DbSet<CmsCollectionVersion> CmsCollectionVersions => Set<CmsCollectionVersion>();
    public DbSet<CmsRecord> CmsRecords => Set<CmsRecord>();
    public DbSet<CmsVersion> CmsVersions => Set<CmsVersion>();
    public DbSet<CmsLock> CmsLocks => Set<CmsLock>();
    public DbSet<CmsRole> CmsRoles => Set<CmsRole>();
    public DbSet<CmsUserRole> CmsUserRoles => Set<CmsUserRole>();
    public DbSet<CmsModuleState> CmsModuleStates => Set<CmsModuleState>();
    public DbSet<CmsSchemaMigration> CmsSchemaMigrations => Set<CmsSchemaMigration>();
    public DbSet<CmsAccessGrant> CmsAccessGrants => Set<CmsAccessGrant>();
    public DbSet<CmsApprovalRequest> CmsApprovalRequests => Set<CmsApprovalRequest>();
    public DbSet<CmsApprovalVote> CmsApprovalVotes => Set<CmsApprovalVote>();
    public DbSet<CmsGovernanceRule> CmsGovernanceRules => Set<CmsGovernanceRule>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<ProductDomain> ProductDomains => Set<ProductDomain>();
    public DbSet<LegalEntity> LegalEntities => Set<LegalEntity>();
    public DbSet<CorporateProfile> CorporateProfiles => Set<CorporateProfile>();
    public DbSet<CorporateParty> CorporateParties => Set<CorporateParty>();
    public DbSet<CorporateOwnership> CorporateOwnerships => Set<CorporateOwnership>();
    public DbSet<CorporateAppointment> CorporateAppointments => Set<CorporateAppointment>();
    public DbSet<BoardResolution> BoardResolutions => Set<BoardResolution>();
    public DbSet<GovernanceCalendarItem> GovernanceCalendarItems => Set<GovernanceCalendarItem>();
    public DbSet<BrokerageInstrument> BrokerageInstruments => Set<BrokerageInstrument>();
    public DbSet<BrokeragePriceBar> BrokeragePriceBars => Set<BrokeragePriceBar>();
    public DbSet<BrokeragePriceTick> BrokeragePriceTicks => Set<BrokeragePriceTick>();
    public DbSet<BrokerageAccount> BrokerageAccounts => Set<BrokerageAccount>();
    public DbSet<BrokerageLedgerEntry> BrokerageLedgerEntries => Set<BrokerageLedgerEntry>();
    public DbSet<BrokerageLedgerLine> BrokerageLedgerLines => Set<BrokerageLedgerLine>();
    public DbSet<BrokerageOrder> BrokerageOrders => Set<BrokerageOrder>();
    public DbSet<BrokerageOrderEvent> BrokerageOrderEvents => Set<BrokerageOrderEvent>();
    public DbSet<BrokerageExecution> BrokerageExecutions => Set<BrokerageExecution>();
    public DbSet<BrokerageSimulatedFill> BrokerageSimulatedFills => Set<BrokerageSimulatedFill>();
    public DbSet<BrokerageSimulatedCashMovement> BrokerageSimulatedCashMovements => Set<BrokerageSimulatedCashMovement>();
    public DbSet<BrokerageSettings> BrokerageSettings => Set<BrokerageSettings>();
    public DbSet<BrokerageReconciliationRun> BrokerageReconciliationRuns => Set<BrokerageReconciliationRun>();
    public DbSet<BrokerageReconciliationBreak> BrokerageReconciliationBreaks => Set<BrokerageReconciliationBreak>();
    public DbSet<SharedNavigation> SharedNavigations => Set<SharedNavigation>();
    public DbSet<CentralIdentityLink> CentralIdentityLinks => Set<CentralIdentityLink>();
    public DbSet<RegulatoryRequirement> RegulatoryRequirements => Set<RegulatoryRequirement>();
    public DbSet<LedgerCurrency> LedgerCurrencies => Set<LedgerCurrency>();
    public DbSet<LedgerAccount> LedgerAccounts => Set<LedgerAccount>();
    public DbSet<LedgerPeriod> LedgerPeriods => Set<LedgerPeriod>();
    public DbSet<LedgerJournalEntry> LedgerJournalEntries => Set<LedgerJournalEntry>();
    public DbSet<LedgerJournalLine> LedgerJournalLines => Set<LedgerJournalLine>();
    public DbSet<BankCustomer> BankCustomers => Set<BankCustomer>();
    public DbSet<BankCustomerMember> BankCustomerMembers => Set<BankCustomerMember>();
    public DbSet<BankAccount> BankAccounts => Set<BankAccount>();
    public DbSet<BankTransaction> BankTransactions => Set<BankTransaction>();
    public DbSet<BankPosting> BankPostings => Set<BankPosting>();
    public DbSet<BankHold> BankHolds => Set<BankHold>();
    public DbSet<BankBeneficiary> BankBeneficiaries => Set<BankBeneficiary>();
    public DbSet<BankFxQuote> BankFxQuotes => Set<BankFxQuote>();
    public DbSet<BankTransfer> BankTransfers => Set<BankTransfer>();
    public DbSet<BankTransferEvent> BankTransferEvents => Set<BankTransferEvent>();
    public DbSet<BankSecurityPolicy> BankSecurityPolicies => Set<BankSecurityPolicy>();
    public DbSet<BankSecurityProfile> BankSecurityProfiles => Set<BankSecurityProfile>();
    public DbSet<BankRegisteredDevice> BankRegisteredDevices => Set<BankRegisteredDevice>();
    public DbSet<BankWithdrawalAddress> BankWithdrawalAddresses => Set<BankWithdrawalAddress>();
    public DbSet<BankWithdrawalAddressApproval> BankWithdrawalAddressApprovals => Set<BankWithdrawalAddressApproval>();
    public DbSet<BankSecurityHold> BankSecurityHolds => Set<BankSecurityHold>();
    public DbSet<BankRecipientQuestionnaire> BankRecipientQuestionnaires => Set<BankRecipientQuestionnaire>();
    public DbSet<BankCryptoWithdrawal> BankCryptoWithdrawals => Set<BankCryptoWithdrawal>();
    public DbSet<BankTransactionRiskAssessment> BankTransactionRiskAssessments => Set<BankTransactionRiskAssessment>();
    public DbSet<BankFraudAlert> BankFraudAlerts => Set<BankFraudAlert>();
    public DbSet<BankSecurityEvent> BankSecurityEvents => Set<BankSecurityEvent>();
    public DbSet<PosLocation> PosLocations => Set<PosLocation>();
    public DbSet<PosStaff> PosStaff => Set<PosStaff>();
    public DbSet<PosDevice> PosDevices => Set<PosDevice>();
    public DbSet<PosProduct> PosProducts => Set<PosProduct>();
    public DbSet<PosStock> PosStock => Set<PosStock>();
    public DbSet<PosStockMovement> PosStockMovements => Set<PosStockMovement>();
    public DbSet<PosCustomer> PosCustomers => Set<PosCustomer>();
    public DbSet<PosShift> PosShifts => Set<PosShift>();
    public DbSet<PosCashMovement> PosCashMovements => Set<PosCashMovement>();
    public DbSet<PosOrder> PosOrders => Set<PosOrder>();
    public DbSet<PosOrderLine> PosOrderLines => Set<PosOrderLine>();
    public DbSet<PosPayment> PosPayments => Set<PosPayment>();
    public DbSet<PosRefund> PosRefunds => Set<PosRefund>();
    public DbSet<PosSettlement> PosSettlements => Set<PosSettlement>();
    public DbSet<PosSettlementLine> PosSettlementLines => Set<PosSettlementLine>();
    public DbSet<PosProviderEvent> PosProviderEvents => Set<PosProviderEvent>();
    public DbSet<PosEvent> PosEvents => Set<PosEvent>();
    public DbSet<BillingPlan> BillingPlans => Set<BillingPlan>();
    public DbSet<BillingPricingHistory> BillingPricingHistory => Set<BillingPricingHistory>();
    public DbSet<BillingPolicy> BillingPolicies => Set<BillingPolicy>();
    public DbSet<BillingSubscription> BillingSubscriptions => Set<BillingSubscription>();
    public DbSet<BillingInvoice> BillingInvoices => Set<BillingInvoice>();
    public DbSet<BillingPaymentAttempt> BillingPaymentAttempts => Set<BillingPaymentAttempt>();
    public DbSet<BillingNotification> BillingNotifications => Set<BillingNotification>();
    public DbSet<BillingWaiver> BillingWaivers => Set<BillingWaiver>();
    public DbSet<BillingEvent> BillingEvents => Set<BillingEvent>();
    public DbSet<BankAdminInvestigation> BankAdminInvestigations => Set<BankAdminInvestigation>();
    public DbSet<BankWithdrawalLimit> BankWithdrawalLimits => Set<BankWithdrawalLimit>();
    public DbSet<BankAuthenticationChallenge> BankAuthenticationChallenges => Set<BankAuthenticationChallenge>();
    public DbSet<BankCard> BankCards => Set<BankCard>();
    public DbSet<BankPaymentLink> BankPaymentLinks => Set<BankPaymentLink>();
    public DbSet<BankLinkPayment> BankLinkPayments => Set<BankLinkPayment>();
    public DbSet<BankLedgerExport> BankLedgerExports => Set<BankLedgerExport>();
    public DbSet<BankProviderEvent> BankProviderEvents => Set<BankProviderEvent>();
    public DbSet<BankCheckout> BankCheckouts => Set<BankCheckout>();
    public DbSet<DiroPayment> DiroPayments => Set<DiroPayment>();
    public DbSet<DiroPaymentTransition> DiroPaymentTransitions => Set<DiroPaymentTransition>();
    public DbSet<DiroRefund> DiroRefunds => Set<DiroRefund>();
    public DbSet<DiroDispute> DiroDisputes => Set<DiroDispute>();
    public DbSet<DiroPaymentRequest> DiroPaymentRequests => Set<DiroPaymentRequest>();
    public DbSet<DiroApiKey> DiroApiKeys => Set<DiroApiKey>();
    public DbSet<DiroWebhookEndpoint> DiroWebhookEndpoints => Set<DiroWebhookEndpoint>();
    public DbSet<DiroWebhookEvent> DiroWebhookEvents => Set<DiroWebhookEvent>();
    public DbSet<DiroWebhookDelivery> DiroWebhookDeliveries => Set<DiroWebhookDelivery>();
    public DbSet<DiroLedgerEntry> DiroLedgerEntries => Set<DiroLedgerEntry>();
    public DbSet<DiroSettlement> DiroSettlements => Set<DiroSettlement>();
    public DbSet<DiroProviderSetting> DiroProviderSettings => Set<DiroProviderSetting>();
    public DbSet<DiroProviderEvent> DiroProviderEvents => Set<DiroProviderEvent>();
    public DbSet<DiroAdminMfa> DiroAdminMfas => Set<DiroAdminMfa>();
    public DbSet<BankComplianceCase> BankComplianceCases => Set<BankComplianceCase>();
    public DbSet<BankNotification> BankNotifications => Set<BankNotification>();

    public void DiscardChanges() => ChangeTracker.Clear();

    public async Task<T> InTransactionAsync<T>(Func<Task<T>> work, CancellationToken ct)
    {
        if (!Database.IsRelational() || Database.CurrentTransaction is not null) return await work();
        await using var transaction = await Database.BeginTransactionAsync(ct);
        var result = await work();
        await transaction.CommitAsync(ct);
        return result;
    }

    public async Task LockBankAccountsAsync(IReadOnlyCollection<Guid> ids, CancellationToken ct)
    {
        if (ids.Count == 0 || !Database.IsNpgsql() || Database.CurrentTransaction is null) return;
        var ordered = ids.Distinct().OrderBy(id => id).ToArray();
        await Database.ExecuteSqlRawAsync(
            "SELECT 1 FROM \"BankAccounts\" WHERE \"Id\" = ANY({0}) ORDER BY \"Id\" FOR UPDATE", new object[] { ordered }, ct);
    }

    public async Task LockKeyAsync(string key, CancellationToken ct)
    {
        if (!Database.IsNpgsql() || Database.CurrentTransaction is null) return;
        await Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(hashtextextended({0}, 7))", new object[] { key }, ct);
    }

    public bool IsWriteConflict(Exception exception)
    {
        for (var e = exception; e is not null; e = e.InnerException)
        {
            if (e is DbUpdateException) return true;
            if (e is Npgsql.PostgresException pg && pg.SqlState is "40P01" or "40001" or "23505") return true;
        }
        return false;
    }
    public DbSet<AuditChainEntry> AuditChainEntries => Set<AuditChainEntry>();
    public DbSet<TechnologyProject> TechnologyProjects => Set<TechnologyProject>();
    public DbSet<TechnologyDecision> TechnologyDecisions => Set<TechnologyDecision>();
    public DbSet<SbomSnapshot> SbomSnapshots => Set<SbomSnapshot>();
    public DbSet<SbomComponent> SbomComponents => Set<SbomComponent>();
    public DbSet<DiracoPayReceipt> DiracoPayReceipts => Set<DiracoPayReceipt>();
    public DbSet<DiracoPayIdentity> DiracoPayIdentities => Set<DiracoPayIdentity>();
    public DbSet<WaveFailure> WaveFailures => Set<WaveFailure>();
    public DbSet<WirelessSecurityHold> WirelessSecurityHolds => Set<WirelessSecurityHold>();
    public DbSet<WirelessSecurityHoldEvent> WirelessSecurityHoldEvents => Set<WirelessSecurityHoldEvent>();
    public DbSet<WaveAuditEvent> WaveAuditEvents => Set<WaveAuditEvent>();
    public DbSet<LiveChatKey> LiveChatKeys => Set<LiveChatKey>();
    public DbSet<LiveChatConversation> LiveChatConversations => Set<LiveChatConversation>();
    public DbSet<LiveChatMessage> LiveChatMessages => Set<LiveChatMessage>();
    public DbSet<SiteTextSettings> SiteTextSettings => Set<SiteTextSettings>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)

    {
        base.OnModelCreating(modelBuilder);

        // Global soft-delete query filters
        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            if (typeof(ISoftDeletable).IsAssignableFrom(entityType.ClrType))
            {
                var parameter = Expression.Parameter(entityType.ClrType, "p");
                var property = Expression.Property(parameter, nameof(ISoftDeletable.IsDeleted));
                var falseConstant = Expression.Constant(false);
                var filter = Expression.Lambda(Expression.Equal(property, falseConstant), parameter);
                modelBuilder.Entity(entityType.ClrType).HasQueryFilter(filter);
            }
        }

        // User & Auth
        modelBuilder.Entity<User>(b =>
        {
            b.HasIndex(u => u.Email).IsUnique();
            b.HasIndex(u => u.Username).IsUnique();
            b.Property(u => u.Email).HasMaxLength(256).IsRequired();
            b.Property(u => u.Username).HasMaxLength(50).IsRequired();
            b.Property(u => u.DisplayName).HasMaxLength(100).IsRequired();
            b.HasOne(u => u.CreatorProfile).WithOne(cp => cp.User).HasForeignKey<CreatorProfile>(cp => cp.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<RefreshToken>(b =>
        {
            b.HasIndex(r => r.Token).IsUnique();
            b.Property(r => r.Token).HasMaxLength(256).IsRequired();
            b.Property(r => r.Origin).HasMaxLength(40);
            b.HasOne(r => r.User).WithMany(u => u.RefreshTokens).HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CreatorProfile>(b =>
        {
            b.HasIndex(cp => cp.Handle).IsUnique();
            b.Property(cp => cp.Handle).HasMaxLength(50).IsRequired();
            b.Property(cp => cp.DisplayName).HasMaxLength(100);
            b.HasOne(cp => cp.AvatarMedia).WithMany().HasForeignKey(cp => cp.AvatarMediaId).OnDelete(DeleteBehavior.SetNull);
            b.HasOne(cp => cp.BannerMedia).WithMany().HasForeignKey(cp => cp.BannerMediaId).OnDelete(DeleteBehavior.SetNull);
        });

        // Categories & Tags
        modelBuilder.Entity<Category>(b =>
        {
            b.HasIndex(c => c.Slug).IsUnique();
            b.Property(c => c.Name).HasMaxLength(100).IsRequired();
            b.Property(c => c.Slug).HasMaxLength(100).IsRequired();
            b.HasOne(c => c.ParentCategory).WithMany(c => c.SubCategories).HasForeignKey(c => c.ParentCategoryId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Tag>(b =>
        {
            b.HasIndex(t => t.Slug).IsUnique();
            b.Property(t => t.Name).HasMaxLength(100).IsRequired();
            b.Property(t => t.Slug).HasMaxLength(100).IsRequired();
        });

        // Articles
        modelBuilder.Entity<Article>(b =>
        {
            b.HasIndex(a => a.Slug).IsUnique();
            b.Property(a => a.Title).HasMaxLength(300).IsRequired();
            b.Property(a => a.Slug).HasMaxLength(350).IsRequired();
            b.HasOne(a => a.Author).WithMany(u => u.AuthoredArticles).HasForeignKey(a => a.AuthorId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne(a => a.Reviewer).WithMany().HasForeignKey(a => a.ReviewerId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<ArticleCategory>(b =>
        {
            b.HasKey(ac => new { ac.ArticleId, ac.CategoryId });
            b.HasOne(ac => ac.Article).WithMany(a => a.ArticleCategories).HasForeignKey(ac => ac.ArticleId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(ac => ac.Category).WithMany(c => c.ArticleCategories).HasForeignKey(ac => ac.CategoryId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ArticleTag>(b =>
        {
            b.HasKey(at => new { at.ArticleId, at.TagId });
            b.HasOne(at => at.Article).WithMany(a => a.ArticleTags).HasForeignKey(at => at.ArticleId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(at => at.Tag).WithMany(t => t.ArticleTags).HasForeignKey(at => at.TagId).OnDelete(DeleteBehavior.Cascade);
        });

        // Podcasts
        modelBuilder.Entity<Podcast>(b =>
        {
            b.HasIndex(p => p.Slug).IsUnique();
            b.Property(p => p.Title).HasMaxLength(200).IsRequired();
            b.Property(p => p.Slug).HasMaxLength(250).IsRequired();
            b.HasOne(p => p.Creator).WithMany(u => u.Podcasts).HasForeignKey(p => p.CreatorId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<PodcastEpisode>(b =>
        {
            b.HasIndex(e => e.Slug);
            b.Property(e => e.Title).HasMaxLength(200).IsRequired();
            b.HasOne(e => e.Podcast).WithMany(p => p.Episodes).HasForeignKey(e => e.PodcastId).OnDelete(DeleteBehavior.Cascade);
        });

        // Audio Tracks
        modelBuilder.Entity<AudioTrack>(b =>
        {
            b.HasIndex(t => t.Slug);
            b.Property(t => t.Title).HasMaxLength(200).IsRequired();
            b.HasOne(t => t.Creator).WithMany(u => u.AudioTracks).HasForeignKey(t => t.CreatorId).OnDelete(DeleteBehavior.Restrict);
        });

        // Radio
        modelBuilder.Entity<RadioStation>(b =>
        {
            b.HasIndex(s => s.Slug).IsUnique();
            b.Property(s => s.Name).HasMaxLength(150).IsRequired();
            b.Property(s => s.StreamUrl).HasMaxLength(1000).IsRequired();
        });

        modelBuilder.Entity<RadioScheduleItem>(b =>
        {
            b.HasOne(s => s.Station).WithMany(st => st.ScheduleItems).HasForeignKey(s => s.StationId).OnDelete(DeleteBehavior.Cascade);
        });

        // Books
        modelBuilder.Entity<Book>(b =>
        {
            b.HasIndex(b => b.Slug).IsUnique();
            b.Property(b => b.Title).HasMaxLength(300).IsRequired();
            b.Property(b => b.AuthorNames).HasMaxLength(200).IsRequired();
        });

        modelBuilder.Entity<BookChapter>(b =>
        {
            b.HasOne(c => c.Book).WithMany(b => b.Chapters).HasForeignKey(c => c.BookId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ReadingProgress>(b =>
        {
            b.HasIndex(rp => new { rp.UserId, rp.BookId }).IsUnique();
            b.HasOne(rp => rp.User).WithMany(u => u.ReadingProgresses).HasForeignKey(rp => rp.UserId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(rp => rp.Book).WithMany(b => b.ReadingProgresses).HasForeignKey(rp => rp.BookId).OnDelete(DeleteBehavior.Cascade);
            b.Property(rp => rp.Percentage).HasPrecision(5, 2);
        });

        modelBuilder.Entity<BookBookmark>(b =>
        {
            b.HasOne(bm => bm.User).WithMany(u => u.BookBookmarks).HasForeignKey(bm => bm.UserId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(bm => bm.Book).WithMany().HasForeignKey(bm => bm.BookId).OnDelete(DeleteBehavior.Cascade);
        });

        // Playlists
        modelBuilder.Entity<Playlist>(b =>
        {
            b.Property(p => p.Title).HasMaxLength(150).IsRequired();
            b.HasOne(p => p.User).WithMany(u => u.Playlists).HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PlaylistItem>(b =>
        {
            b.HasOne(pi => pi.Playlist).WithMany(p => p.Items).HasForeignKey(pi => pi.PlaylistId).OnDelete(DeleteBehavior.Cascade);
        });

        // Collections
        modelBuilder.Entity<Collection>(b =>
        {
            b.Property(c => c.Title).HasMaxLength(150).IsRequired();
            b.HasOne(c => c.User).WithMany(u => u.Collections).HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CollectionItem>(b =>
        {
            b.HasOne(ci => ci.Collection).WithMany(c => c.Items).HasForeignKey(ci => ci.CollectionId).OnDelete(DeleteBehavior.Cascade);
        });

        // Social
        modelBuilder.Entity<Comment>(b =>
        {
            b.Property(c => c.Content).HasMaxLength(2000).IsRequired();
            b.HasOne(c => c.User).WithMany(u => u.Comments).HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(c => c.ParentComment).WithMany(c => c.Replies).HasForeignKey(c => c.ParentCommentId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Like>(b =>
        {
            b.HasIndex(l => new { l.UserId, l.ContentType, l.ContentId }).IsUnique();
            b.HasOne(l => l.User).WithMany(u => u.Likes).HasForeignKey(l => l.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Follow>(b =>
        {
            b.HasIndex(f => new { f.FollowerId, f.FolloweeId }).IsUnique();
            b.HasOne(f => f.Follower).WithMany(u => u.Following).HasForeignKey(f => f.FollowerId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(f => f.Followee).WithMany(u => u.Followers).HasForeignKey(f => f.FolloweeId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Subscription>(b =>
        {
            b.HasIndex(s => new { s.UserId, s.TargetType, s.TargetId }).IsUnique();
            b.HasOne(s => s.User).WithMany(u => u.Subscriptions).HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ListeningHistory>(b =>
        {
            b.HasIndex(lh => new { lh.UserId, lh.ContentType, lh.ContentId });
            b.HasOne(lh => lh.User).WithMany(u => u.ListeningHistories).HasForeignKey(lh => lh.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SavedItem>(b =>
        {
            b.HasIndex(s => new { s.UserId, s.ContentType, s.ContentId }).IsUnique();
            b.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<FeaturedContent>(b =>
        {
            b.HasIndex(f => new { f.ContentType, f.ContentId });
            b.HasIndex(f => new { f.StartAtUtc, f.EndAtUtc });
            b.HasOne(f => f.CreatedBy).WithMany().HasForeignKey(f => f.CreatedById).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<ReadingHistory>(b =>
        {
            b.HasIndex(rh => new { rh.UserId, rh.BookId }).IsUnique();
            b.HasOne(rh => rh.User).WithMany().HasForeignKey(rh => rh.UserId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(rh => rh.Book).WithMany().HasForeignKey(rh => rh.BookId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(rh => rh.Chapter).WithMany().HasForeignKey(rh => rh.ChapterId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<Notification>(b =>
        {
            b.HasIndex(n => new { n.UserId, n.IsRead });
            b.Property(n => n.Title).HasMaxLength(200).IsRequired();
            b.Property(n => n.Message).HasMaxLength(1000).IsRequired();
            b.HasOne(n => n.User).WithMany(u => u.Notifications).HasForeignKey(n => n.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ContentReport>(b =>
        {
            b.Property(cr => cr.Description).HasMaxLength(1500).IsRequired();
            b.HasOne(cr => cr.Reporter).WithMany().HasForeignKey(cr => cr.ReporterId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne(cr => cr.AssignedModerator).WithMany().HasForeignKey(cr => cr.AssignedModeratorId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<AuditLog>(b =>
        {
            b.HasIndex(al => al.TimestampUtc);
            b.Property(al => al.Action).HasMaxLength(100).IsRequired();
            b.Property(al => al.EntityName).HasMaxLength(100).IsRequired();
            b.Property(al => al.ActorType).HasMaxLength(16);
            b.Property(al => al.ActorId).HasMaxLength(100);
            b.Property(al => al.Outcome).HasMaxLength(16);
        });

        modelBuilder.Entity<AnalyticsEvent>(b =>
        {
            b.HasIndex(ae => new { ae.ContentType, ae.ContentId, ae.TimestampUtc });
        });

        // Media & Play Events
        modelBuilder.Entity<Media>(b =>
        {
            b.HasIndex(m => m.OwnerId);
            b.HasIndex(m => m.MediaType);
            b.HasIndex(m => m.Status);
            b.HasIndex(m => m.CreatedAtUtc);
            b.Property(m => m.FileName).HasMaxLength(256).IsRequired();
            b.Property(m => m.OriginalFileName).HasMaxLength(256).IsRequired();
            b.Property(m => m.StorageKey).HasMaxLength(500).IsRequired();
            b.Property(m => m.ContentType).HasMaxLength(100).IsRequired();
            b.HasOne(m => m.Owner).WithMany().HasForeignKey(m => m.OwnerId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<MediaPlayEvent>(b =>
        {
            b.HasIndex(e => new { e.MediaId, e.StartedAtUtc });
            b.HasOne(e => e.Media).WithMany().HasForeignKey(e => e.MediaId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId).OnDelete(DeleteBehavior.SetNull);
        });

        // Step 5: Media Processing, Streaming & Resumable Uploads
        modelBuilder.Entity<MediaProcessingJob>(b =>
        {
            b.HasIndex(j => j.MediaId);
            b.HasIndex(j => j.Status);
            b.HasIndex(j => j.JobType);
            b.HasIndex(j => j.CreatedAtUtc);
            b.Property(j => j.ErrorCode).HasMaxLength(100);
            b.Property(j => j.ErrorMessage).HasMaxLength(2000);
            b.Property(j => j.LockedBy).HasMaxLength(100);
            b.HasOne(j => j.Media).WithMany(m => m.ProcessingJobs).HasForeignKey(j => j.MediaId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MediaManifest>(b =>
        {
            b.HasIndex(m => m.MediaId).IsUnique();
            b.Property(m => m.ManifestUrl).HasMaxLength(500).IsRequired();
            b.HasOne(m => m.Media).WithOne(m => m.Manifest).HasForeignKey<MediaManifest>(m => m.MediaId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MediaVersion>(b =>
        {
            b.HasIndex(v => new { v.MediaId, v.VersionNumber }).IsUnique();
            b.Property(v => v.StorageKey).HasMaxLength(500).IsRequired();
            b.HasOne(v => v.Media).WithMany(m => m.Versions).HasForeignKey(v => v.MediaId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ResumableUpload>(b =>
        {
            b.HasIndex(r => r.UserId);
            b.HasIndex(r => r.Status);
            b.Property(r => r.FileName).HasMaxLength(256).IsRequired();
            b.Property(r => r.ContentType).HasMaxLength(100).IsRequired();
            b.Property(r => r.StorageKey).HasMaxLength(500).IsRequired();
            b.Property(r => r.Status).HasMaxLength(50).IsRequired();
            b.HasOne(r => r.User).WithMany().HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ResumableUploadPart>(b =>
        {
            b.HasIndex(p => new { p.UploadId, p.PartNumber }).IsUnique();
            b.Property(p => p.StorageKey).HasMaxLength(500).IsRequired();
            b.Property(p => p.ETag).HasMaxLength(100);
            b.HasOne(p => p.Upload).WithMany(r => r.Parts).HasForeignKey(p => p.UploadId).OnDelete(DeleteBehavior.Cascade);
        });

        // Step 6: Personalization & Preferences
        modelBuilder.Entity<UserPreference>(b =>
        {
            b.HasIndex(p => p.UserId).IsUnique();
            b.Property(p => p.Language).HasMaxLength(20).IsRequired();
            b.Property(p => p.Country).HasMaxLength(10).IsRequired();
            b.Property(p => p.ThemePreference).HasMaxLength(20).IsRequired();
            b.HasOne(p => p.User).WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<UserInterest>(b =>
        {
            b.HasIndex(i => new { i.UserId, i.CategoryId }).IsUnique();
            b.HasOne(i => i.User).WithMany().HasForeignKey(i => i.UserId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(i => i.Category).WithMany().HasForeignKey(i => i.CategoryId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<UserNotificationPreference>(b =>
        {
            b.HasIndex(p => p.UserId).IsUnique();
            b.HasOne(p => p.User).WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<RecommendationEvent>(b =>
        {
            b.HasIndex(r => new { r.UserId, r.ContentType, r.ContentId, r.EventType });
            b.HasIndex(r => r.CreatedAtUtc);
            b.HasOne(r => r.User).WithMany().HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<PlaybackSession>(b =>
        {
            b.HasIndex(s => new { s.UserId, s.MediaId });
            b.HasIndex(s => s.LastSeenAtUtc);
            b.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(s => s.Media).WithMany().HasForeignKey(s => s.MediaId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<UserDevice>(b =>
        {
            b.HasIndex(d => new { d.UserId, d.DeviceId }).IsUnique();
            b.Property(d => d.DeviceId).HasMaxLength(200).IsRequired();
            b.Property(d => d.Platform).HasMaxLength(100);
            b.Property(d => d.AppVersion).HasMaxLength(50);
            b.HasOne(d => d.User).WithMany().HasForeignKey(d => d.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        // Step 6: Monetization & Financial Ledger
        modelBuilder.Entity<CreatorSubscription>(b =>
        {
            b.HasIndex(s => new { s.UserId, s.CreatorId });
            b.Property(s => s.Price).HasPrecision(18, 2);
            b.Property(s => s.Currency).HasMaxLength(10).IsRequired();
            b.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(s => s.Creator).WithMany().HasForeignKey(s => s.CreatorId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<ContentEntitlement>(b =>
        {
            b.HasIndex(e => new { e.UserId, e.ContentType, e.ContentId });
            b.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Payment>(b =>
        {
            b.HasIndex(p => p.IdempotencyKey);
            b.HasIndex(p => p.UserId);
            b.Property(p => p.Amount).HasPrecision(18, 2);
            b.Property(p => p.Currency).HasMaxLength(10).IsRequired();
            b.Property(p => p.Provider).HasMaxLength(50).IsRequired();
            b.Property(p => p.IdempotencyKey).HasMaxLength(200);
            b.HasOne(p => p.User).WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(p => p.Creator).WithMany().HasForeignKey(p => p.CreatorId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<FinancialTransaction>(b =>
        {
            b.HasKey(t => t.Id);
            b.HasIndex(t => t.ReferenceId);
            b.HasIndex(t => t.CreatedAtUtc);
            b.Property(t => t.Amount).HasPrecision(18, 2);
            b.Property(t => t.Currency).HasMaxLength(10).IsRequired();
        });

        modelBuilder.Entity<CreatorEarning>(b =>
        {
            b.HasIndex(e => e.CreatorId);
            b.Property(e => e.GrossAmount).HasPrecision(18, 2);
            b.Property(e => e.PlatformFee).HasPrecision(18, 2);
            b.Property(e => e.NetAmount).HasPrecision(18, 2);
            b.Property(e => e.Currency).HasMaxLength(10).IsRequired();
            b.HasOne(e => e.Creator).WithMany().HasForeignKey(e => e.CreatorId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CreatorPayout>(b =>
        {
            b.HasIndex(p => p.CreatorId);
            b.Property(p => p.Amount).HasPrecision(18, 2);
            b.Property(p => p.Currency).HasMaxLength(10).IsRequired();
            b.HasOne(p => p.Creator).WithMany().HasForeignKey(p => p.CreatorId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Promotion>(b =>
        {
            b.HasIndex(p => p.Code).IsUnique();
            b.Property(p => p.DiscountPercentage).HasPrecision(5, 2);
            b.Property(p => p.Code).HasMaxLength(50).IsRequired();
        });

        modelBuilder.Entity<DailyContentStats>(b =>
        {
            b.HasIndex(s => new { s.ContentId, s.ContentType, s.Date }).IsUnique();
        });

        modelBuilder.Entity<DailyCreatorStats>(b =>
        {
            b.HasIndex(s => new { s.CreatorId, s.Date }).IsUnique();
            b.Property(s => s.GrossRevenue).HasPrecision(18, 2);
            b.Property(s => s.NetRevenue).HasPrecision(18, 2);
            b.HasOne(s => s.Creator).WithMany().HasForeignKey(s => s.CreatorId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<WebhookEventRecord>(b =>
        {
            b.HasIndex(w => new { w.Provider, w.EventId }).IsUnique();
            b.Property(w => w.Provider).HasMaxLength(50).IsRequired();
            b.Property(w => w.EventId).HasMaxLength(200).IsRequired();
        });

        // Step 7: Reliability & Operations Entity Mappings & Indexes
        modelBuilder.Entity<OutboxMessage>(b =>
        {
            b.HasIndex(o => new { o.ProcessedAtUtc, o.Priority, o.CreatedAtUtc });
            b.Property(o => o.Type).HasMaxLength(100).IsRequired();
            b.Property(o => o.EventId).HasMaxLength(64).IsRequired();
            b.Property(o => o.Source).HasMaxLength(64).IsRequired();
            b.Property(o => o.CorrelationId).HasMaxLength(100);
            b.Property(o => o.IdempotencyKey).HasMaxLength(200);
            b.Property(o => o.Status).HasMaxLength(16).IsRequired();
            b.Property(o => o.LockedBy).HasMaxLength(100);
            b.Property(o => o.LockVersion).IsConcurrencyToken();
            b.HasIndex(o => o.EventId).IsUnique();
            b.HasIndex(o => new { o.Type, o.IdempotencyKey }).IsUnique().HasFilter("\"IdempotencyKey\" IS NOT NULL");
            b.HasIndex(o => new { o.Status, o.NextRetryAtUtc });
            b.HasIndex(o => new { o.Type, o.OccurredAtUtc });
            b.HasIndex(o => o.CorrelationId);
        });

        modelBuilder.Entity<OutboxDelivery>(b =>
        {
            b.Property(d => d.Consumer).HasMaxLength(100).IsRequired();
            b.Property(d => d.Status).HasMaxLength(16).IsRequired();
            b.Property(d => d.LastError).HasMaxLength(1000);
            b.HasIndex(d => new { d.OutboxMessageId, d.Consumer }).IsUnique();
            b.HasIndex(d => new { d.Status, d.Consumer });
            b.HasOne(d => d.OutboxMessage).WithMany(m => m.Deliveries).HasForeignKey(d => d.OutboxMessageId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<AbuseEvent>(b =>
        {
            b.HasIndex(a => new { a.UserId, a.CreatedAtUtc });
            b.HasIndex(a => a.IsReviewed);
            b.Property(a => a.Severity).HasMaxLength(20);
        });

        // Hardening Indexes for Production Queries
        modelBuilder.Entity<Article>(b =>
        {
            b.HasIndex(a => new { a.Status, a.PublishedAtUtc });
            b.HasIndex(a => new { a.AuthorId, a.PublishedAtUtc });
        });

        modelBuilder.Entity<Podcast>(b =>
        {
            b.HasIndex(p => new { p.CreatorId, p.SubscriberCount });
        });

        modelBuilder.Entity<AudioTrack>(b =>
        {
            b.HasIndex(t => new { t.CreatorId, t.PlayCount });
        });

        modelBuilder.Entity<ListeningHistory>(b =>
        {
            b.HasIndex(h => new { h.UserId, h.PlayedAtUtc });
        });

        modelBuilder.Entity<AnalyticsEvent>(b =>
        {
            b.HasIndex(e => new { e.ContentType, e.ContentId, e.TimestampUtc });
        });

        modelBuilder.Entity<AuditLog>(b =>
        {
            b.HasIndex(l => new { l.TimestampUtc, l.UserId, l.Action });
        });

        // Step 8: Developer Platform Configurations
        modelBuilder.Entity<DeveloperAccount>(b =>
        {
            b.HasIndex(a => a.UserId);
            b.HasIndex(a => a.Status);
        });

        modelBuilder.Entity<DeveloperApplication>(b =>
        {
            b.HasIndex(a => a.ClientId).IsUnique();
            b.HasIndex(a => a.DeveloperAccountId);
            b.HasIndex(a => a.Status);
            b.HasIndex(a => a.Environment);
        });

        modelBuilder.Entity<ApiKey>(b =>
        {
            b.HasIndex(k => k.SecretHash).IsUnique();
            b.HasIndex(k => k.KeyPrefix);
            b.HasIndex(k => new { k.ApplicationId, k.Status });
            b.HasIndex(k => k.Environment);
        });

        modelBuilder.Entity<OAuthAuthorizationCode>(b =>
        {
            b.HasIndex(c => c.CodeHash).IsUnique();
            b.HasIndex(c => new { c.ApplicationId, c.ExpiresAtUtc });
        });

        modelBuilder.Entity<OAuthToken>(b =>
        {
            b.HasIndex(t => t.AccessTokenHash);
            b.HasIndex(t => t.RefreshTokenHash);
            b.HasIndex(t => new { t.ApplicationId, t.IsRevoked });
        });

        modelBuilder.Entity<WebhookEndpoint>(b =>
        {
            b.HasIndex(w => new { w.ApplicationId, w.Status });
        });

        modelBuilder.Entity<WebhookDelivery>(b =>
        {
            b.HasIndex(d => new { d.WebhookEndpointId, d.Status });
            b.HasIndex(d => d.NextRetryAtUtc);
            b.HasIndex(d => d.EventId);
        });

        modelBuilder.Entity<ApiUsageEvent>(b =>
        {
            b.HasIndex(u => new { u.ApplicationId, u.TimestampUtc });
            b.HasIndex(u => u.TimestampUtc);
        });

        modelBuilder.Entity<PartnerApplication>(b =>
        {
            b.HasIndex(p => new { p.ApplicationId, p.Status });
        });

        modelBuilder.Entity<DeveloperAuditLog>(b =>
        {
            b.HasIndex(l => new { l.DeveloperAccountId, l.CreatedAtUtc });
        });

        modelBuilder.Entity<IdempotencyRecord>(b =>
        {
            b.HasIndex(i => i.Key).IsUnique();
            b.HasIndex(i => i.ExpiresAtUtc);
        });

        // Websites managed by the CMS
        modelBuilder.Entity<Site>(b =>
        {
            b.HasIndex(s => s.Key).IsUnique();
            b.Property(s => s.Key).HasMaxLength(64).IsRequired();
            b.Property(s => s.Name).HasMaxLength(200).IsRequired();
        });

        modelBuilder.Entity<SitePage>(b =>
        {
            b.HasIndex(p => new { p.SiteId, p.Slug }).IsUnique();
            b.Property(p => p.Slug).HasMaxLength(300).IsRequired();
            b.Property(p => p.Title).HasMaxLength(300).IsRequired();
            b.HasOne(p => p.Site).WithMany().HasForeignKey(p => p.SiteId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SiteEntry>(b =>
        {
            b.HasIndex(e => new { e.SiteId, e.Collection, e.Slug }).IsUnique();
            b.HasIndex(e => new { e.SiteId, e.Collection, e.SortOrder });
            b.Property(e => e.Collection).HasMaxLength(64).IsRequired();
            b.Property(e => e.Slug).HasMaxLength(300).IsRequired();
            b.Property(e => e.Title).HasMaxLength(300).IsRequired();
            b.HasOne(e => e.Site).WithMany().HasForeignKey(e => e.SiteId).OnDelete(DeleteBehavior.Cascade);
        });

        ConfigureCms(modelBuilder);
        // The in-memory test provider generates key values only; number brokerage ledger entries there in the same order.
        if (Database.ProviderName == "Microsoft.EntityFrameworkCore.InMemory")
            modelBuilder.Entity<BrokerageLedgerEntry>().Property(e => e.Number).HasValueGenerator<InMemoryNumberGenerator>();
    }

    /// <summary>Website operating system tables. JSON is stored as jsonb on PostgreSQL.</summary>
    private static void ConfigureCms(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<CmsCollection>(b =>
        {
            b.HasIndex(c => c.Slug).IsUnique();
            b.Property(c => c.Slug).HasMaxLength(64).IsRequired();
            b.Property(c => c.Name).HasMaxLength(120).IsRequired();
            b.Property(c => c.PluralName).HasMaxLength(120).IsRequired();
            b.Property(c => c.Description).HasMaxLength(1000);
            b.Property(c => c.Icon).HasMaxLength(64);
            b.Property(c => c.Group).HasMaxLength(64);
            b.Property(c => c.FieldsJson).HasColumnType("jsonb").IsRequired();
            b.Property(c => c.SettingsJson).HasColumnType("jsonb").IsRequired();
        });

        modelBuilder.Entity<CmsCollectionVersion>(b =>
        {
            b.HasIndex(v => new { v.CollectionId, v.Version }).IsUnique();
            b.Property(v => v.FieldsJson).HasColumnType("jsonb").IsRequired();
            b.Property(v => v.SettingsJson).HasColumnType("jsonb").IsRequired();
            b.Property(v => v.ChangesJson).HasColumnType("jsonb").IsRequired();
            b.Property(v => v.Note).HasMaxLength(500);
            b.Property(v => v.AuthorEmail).HasMaxLength(256);
        });

        modelBuilder.Entity<CmsRecord>(b =>
        {
            b.HasIndex(r => new { r.CollectionId, r.Status, r.UpdatedAtUtc });
            b.HasIndex(r => new { r.CollectionId, r.Slug });
            b.HasIndex(r => r.ScheduledPublishAtUtc);
            b.Property(r => r.Title).HasMaxLength(300).IsRequired();
            b.Property(r => r.Slug).HasMaxLength(300);
            b.Property(r => r.DataJson).HasColumnType("jsonb").IsRequired();
            b.Property(r => r.PublishedJson).HasColumnType("jsonb");
            b.Property(r => r.TranslationsJson).HasColumnType("jsonb").IsRequired();
        });

        modelBuilder.Entity<CmsVersion>(b =>
        {
            b.HasIndex(v => new { v.ResourceType, v.ResourceId, v.Number }).IsUnique();
            b.Property(v => v.ResourceType).HasMaxLength(64).IsRequired();
            b.Property(v => v.DataJson).HasColumnType("jsonb").IsRequired();
            b.Property(v => v.Kind).HasMaxLength(32).IsRequired();
            b.Property(v => v.Note).HasMaxLength(500);
            b.Property(v => v.AuthorEmail).HasMaxLength(256);
        });

        modelBuilder.Entity<CmsLock>(b =>
        {
            b.HasIndex(l => new { l.ResourceType, l.ResourceId });
            b.Property(l => l.ResourceType).HasMaxLength(64).IsRequired();
            b.Property(l => l.UserEmail).HasMaxLength(256);
        });

        modelBuilder.Entity<CmsRole>(b =>
        {
            b.HasIndex(r => r.Key).IsUnique();
            b.Property(r => r.Key).HasMaxLength(64).IsRequired();
            b.Property(r => r.Name).HasMaxLength(120).IsRequired();
            b.Property(r => r.Description).HasMaxLength(500);
            b.Property(r => r.PermissionsJson).HasColumnType("jsonb").IsRequired();
        });

        modelBuilder.Entity<CmsUserRole>(b =>
        {
            b.HasIndex(r => new { r.UserId, r.RoleId });
            b.HasIndex(r => r.RoleId);
            b.Property(r => r.Reason).HasMaxLength(500);
        });

        modelBuilder.Entity<CmsAccessGrant>(b =>
        {
            b.HasIndex(g => new { g.UserId, g.ExpiresAtUtc });
            b.HasIndex(g => g.GrantedById);
            b.Property(g => g.PermissionsJson).HasColumnType("jsonb").IsRequired();
            b.Property(g => g.Reason).HasMaxLength(500).IsRequired();
        });

        modelBuilder.Entity<CmsApprovalRequest>(b =>
        {
            b.HasIndex(a => new { a.Status, a.CreatedAtUtc });
            b.HasIndex(a => a.RequestedById);
            b.Property(a => a.Operation).HasMaxLength(100).IsRequired();
            b.Property(a => a.Resource).HasMaxLength(200).IsRequired();
            b.Property(a => a.Action).HasMaxLength(32).IsRequired();
            b.Property(a => a.InputJson).HasColumnType("jsonb").IsRequired();
            b.Property(a => a.Title).HasMaxLength(300).IsRequired();
            b.Property(a => a.Summary).HasMaxLength(2000);
            b.Property(a => a.Kind).HasMaxLength(16).IsRequired();
            b.Property(a => a.Reason).HasMaxLength(1000);
            b.Property(a => a.RequestedByEmail).HasMaxLength(256);
            b.Property(a => a.RequestedByActorType).HasMaxLength(16).IsRequired();
            b.Property(a => a.RequestedByActorId).HasMaxLength(100);
            b.Property(a => a.Status).HasMaxLength(16).IsRequired();
            b.Property(a => a.DecidedByEmail).HasMaxLength(256);
            b.Property(a => a.DecisionNote).HasMaxLength(1000);
            b.Property(a => a.Error).HasMaxLength(2000);
            b.Property(a => a.Impact).HasMaxLength(16).IsRequired().HasDefaultValue("medium");
            b.Property(a => a.RequiredApprovals).HasDefaultValue(1);
            b.Property(a => a.Revision).IsConcurrencyToken();
        });

        modelBuilder.Entity<CmsApprovalVote>(b =>
        {
            b.HasIndex(v => new { v.ApprovalId, v.UserId }).IsUnique();
            b.Property(v => v.UserEmail).HasMaxLength(256);
            b.Property(v => v.Decision).HasMaxLength(16).IsRequired();
            b.Property(v => v.Note).HasMaxLength(1000);
        });

        modelBuilder.Entity<CmsGovernanceRule>(b =>
        {
            b.HasIndex(r => r.Impact).IsUnique();
            b.Property(r => r.Impact).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<AuditChainEntry>(b =>
        {
            b.HasKey(e => e.Sequence);
            b.Property(e => e.Sequence).ValueGeneratedNever();
            b.HasIndex(e => e.AuditLogId).IsUnique();
            b.Property(e => e.PreviousHash).HasMaxLength(64).IsRequired();
            b.Property(e => e.Hash).HasMaxLength(64).IsRequired();
            b.Property(e => e.KeyId).HasMaxLength(32).IsRequired();
        });

        modelBuilder.Entity<CmsModuleState>(b =>
        {
            b.HasIndex(m => m.Key).IsUnique();
            b.Property(m => m.Key).HasMaxLength(64).IsRequired();
            b.Property(m => m.Version).HasMaxLength(32).IsRequired();
            b.Property(m => m.ConfigJson).HasColumnType("jsonb").IsRequired();
        });

        modelBuilder.Entity<Product>(b =>
        {
            b.HasIndex(p => p.Key).IsUnique();
            b.Property(p => p.Key).HasMaxLength(32).IsRequired();
            b.Property(p => p.Name).HasMaxLength(80).IsRequired();
            b.Property(p => p.Description).HasMaxLength(500);
            b.Property(p => p.Status).HasMaxLength(16).IsRequired();
            b.Property(p => p.MaintenanceMessage).HasMaxLength(500);
            b.Property(p => p.ModulesJson).HasColumnType("jsonb").IsRequired();
            b.Property(p => p.SettingsJson).HasColumnType("jsonb").IsRequired();
            b.HasMany(p => p.Domains).WithOne(d => d.Product).HasForeignKey(d => d.ProductId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ProductDomain>(b =>
        {
            b.HasIndex(d => d.Host).IsUnique();
            b.HasIndex(d => new { d.ProductId, d.IsPrimary });
            b.Property(d => d.Host).HasMaxLength(253).IsRequired();
            b.Property(d => d.Kind).HasMaxLength(16).IsRequired();
            b.Property(d => d.Status).HasMaxLength(16).IsRequired();
            b.Property(d => d.CheckStatus).HasMaxLength(16).IsRequired();
            b.Property(d => d.CheckError).HasMaxLength(500);
            b.Property(d => d.SslStatus).HasMaxLength(16).IsRequired();
            b.Property(d => d.SslIssuer).HasMaxLength(300);
        });

        // Legal entities and the regulatory register. Products.LegalEntityId has no modelled foreign key on purpose:
        // the constraint is added by migration 20261210_05, so older migrations that create Products still run.
        modelBuilder.Entity<Product>(b => b.HasIndex(p => p.LegalEntityId));

        // The menu bar and footer shared by all DIRACO websites (one row).
        modelBuilder.Entity<CentralIdentityLink>(b =>
        {
            b.HasIndex(l => new { l.Issuer, l.Subject }).IsUnique();
            b.HasIndex(l => l.UserId).IsUnique();
            b.Property(l => l.Issuer).HasMaxLength(200).IsRequired();
            b.Property(l => l.Subject).HasMaxLength(128).IsRequired();
            b.Property(l => l.LinkedBy).HasMaxLength(32).IsRequired();
            b.Property(l => l.AppKey).HasMaxLength(40).IsRequired();
            b.HasOne(l => l.User).WithMany().HasForeignKey(l => l.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SharedNavigation>(b =>
        {
            b.HasIndex(n => n.Key).IsUnique();
            b.Property(n => n.Key).HasMaxLength(32).IsRequired();
            b.Property(n => n.DocumentJson).HasColumnType("jsonb").IsRequired();
            b.Property(n => n.Revision).IsConcurrencyToken();
        });

        modelBuilder.Entity<LegalEntity>(b =>
        {
            b.HasIndex(e => e.Key).IsUnique();
            b.Property(e => e.Key).HasMaxLength(32).IsRequired();
            b.Property(e => e.Name).HasMaxLength(80).IsRequired();
            b.Property(e => e.LegalName).HasMaxLength(200).IsRequired();
            b.Property(e => e.CountryCode).HasMaxLength(2).IsFixedLength().IsRequired();
            b.Property(e => e.RegistrationNumber).HasMaxLength(64);
            b.Property(e => e.TaxNumber).HasMaxLength(64);
            b.Property(e => e.Address).HasMaxLength(500);
            b.Property(e => e.FunctionalCurrency).HasMaxLength(3).IsFixedLength().IsRequired();
            b.Property(e => e.TimeZone).HasMaxLength(64).IsRequired();
            b.Property(e => e.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<CorporateProfile>(b =>
        {
            b.HasIndex(p => p.LegalEntityId).IsUnique();
            b.HasOne<LegalEntity>().WithMany().HasForeignKey(p => p.LegalEntityId).OnDelete(DeleteBehavior.Restrict);
            b.Property(p => p.LegalForm).HasMaxLength(40);
            b.Property(p => p.ShareCapitalCurrency).HasMaxLength(3).IsFixedLength();
            b.Property(p => p.Purpose).HasMaxLength(2000);
            b.Property(p => p.StructureVersion).IsConcurrencyToken();
        });

        modelBuilder.Entity<CorporateParty>(b =>
        {
            b.HasIndex(p => p.Name);
            b.Property(p => p.Kind).HasMaxLength(16).IsRequired();
            b.Property(p => p.Name).HasMaxLength(200).IsRequired();
            b.Property(p => p.CountryCode).HasMaxLength(2).IsFixedLength();
            b.Property(p => p.RegistrationNumber).HasMaxLength(64);
            b.Property(p => p.Notes).HasMaxLength(1000);
            b.Property(p => p.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<CorporateOwnership>(b =>
        {
            b.HasIndex(o => new { o.HeldEntityId, o.EffectiveTo });
            b.HasIndex(o => o.OwnerEntityId);
            b.HasIndex(o => o.OwnerPartyId);
            b.HasOne<LegalEntity>().WithMany().HasForeignKey(o => o.HeldEntityId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<LegalEntity>().WithMany().HasForeignKey(o => o.OwnerEntityId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<CorporateParty>().WithMany().HasForeignKey(o => o.OwnerPartyId).OnDelete(DeleteBehavior.Restrict);
            b.Property(o => o.SharesPercent).HasPrecision(7, 4);
            b.Property(o => o.VotingPercent).HasPrecision(7, 4);
            b.Property(o => o.ShareClass).HasMaxLength(40);
            b.Property(o => o.EvidenceReference).HasMaxLength(200);
            b.ToTable(t =>
            {
                t.HasCheckConstraint("CK_CorporateOwnerships_OneOwner", "(\"OwnerEntityId\" IS NULL) <> (\"OwnerPartyId\" IS NULL)");
                t.HasCheckConstraint("CK_CorporateOwnerships_Shares", "\"SharesPercent\" > 0 AND \"SharesPercent\" <= 100");
                t.HasCheckConstraint("CK_CorporateOwnerships_Votes", "\"VotingPercent\" IS NULL OR (\"VotingPercent\" >= 0 AND \"VotingPercent\" <= 100)");
                t.HasCheckConstraint("CK_CorporateOwnerships_NotSelf", "\"OwnerEntityId\" IS NULL OR \"OwnerEntityId\" <> \"HeldEntityId\"");
                t.HasCheckConstraint("CK_CorporateOwnerships_Dates", "\"EffectiveTo\" IS NULL OR \"EffectiveTo\" >= \"EffectiveFrom\"");
            });
        });

        modelBuilder.Entity<CorporateAppointment>(b =>
        {
            b.HasIndex(a => new { a.LegalEntityId, a.EndsOn });
            b.HasIndex(a => a.PartyId);
            b.HasOne<LegalEntity>().WithMany().HasForeignKey(a => a.LegalEntityId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<LegalEntity>().WithMany().HasForeignKey(a => a.HolderEntityId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<CorporateParty>().WithMany().HasForeignKey(a => a.PartyId).OnDelete(DeleteBehavior.Restrict);
            b.Property(a => a.Role).HasMaxLength(32).IsRequired();
            b.Property(a => a.Title).HasMaxLength(100);
            b.Property(a => a.Responsibilities).HasMaxLength(2000);
            b.Property(a => a.SigningAuthority).HasMaxLength(8).IsRequired();
            b.Property(a => a.EvidenceReference).HasMaxLength(200);
            b.ToTable(t =>
            {
                t.HasCheckConstraint("CK_CorporateAppointments_OneHolder", "(\"PartyId\" IS NULL) <> (\"HolderEntityId\" IS NULL)");
                t.HasCheckConstraint("CK_CorporateAppointments_Dates", "\"EndsOn\" IS NULL OR \"EndsOn\" >= \"StartsOn\"");
            });
        });

        modelBuilder.Entity<BoardResolution>(b =>
        {
            b.HasIndex(r => new { r.LegalEntityId, r.Number }).IsUnique().HasFilter("\"Number\" IS NOT NULL");
            b.HasIndex(r => new { r.LegalEntityId, r.Status });
            b.HasOne<LegalEntity>().WithMany().HasForeignKey(r => r.LegalEntityId).OnDelete(DeleteBehavior.Restrict);
            b.Property(r => r.Body).HasMaxLength(16).IsRequired();
            b.Property(r => r.Title).HasMaxLength(200).IsRequired();
            b.Property(r => r.Text).HasMaxLength(20000).IsRequired();
            b.Property(r => r.Status).HasMaxLength(16).IsRequired();
        });

        // DIRACO Brokerage (simulation): instruments, prices, accounts, client ledger, orders, executions, reconciliation.
        modelBuilder.Entity<BrokerageInstrument>(b =>
        {
            b.HasIndex(i => new { i.Exchange, i.Symbol }).IsUnique();
            b.HasIndex(i => i.Symbol);
            b.Property(i => i.Symbol).HasMaxLength(16).IsRequired();
            b.Property(i => i.Name).HasMaxLength(200).IsRequired();
            b.Property(i => i.Kind).HasMaxLength(16).IsRequired();
            b.Property(i => i.Exchange).HasMaxLength(8).IsRequired();
            b.Property(i => i.Currency).HasMaxLength(3).IsFixedLength().IsRequired();
            b.Property(i => i.Isin).HasMaxLength(12);
            b.Property(i => i.Sector).HasMaxLength(60);
            b.Property(i => i.PriceTick).HasPrecision(20, 8);
            b.Property(i => i.Status).HasMaxLength(16).IsRequired();
            b.Property(i => i.SimulationBehaviour).HasMaxLength(16).IsRequired();
        });
        modelBuilder.Entity<BrokeragePriceBar>(b =>
        {
            b.HasIndex(x => new { x.InstrumentId, x.Source, x.Day }).IsUnique();
            b.HasOne<BrokerageInstrument>().WithMany().HasForeignKey(x => x.InstrumentId).OnDelete(DeleteBehavior.Restrict);
            foreach (var p in new[] { nameof(BrokeragePriceBar.Open), nameof(BrokeragePriceBar.High), nameof(BrokeragePriceBar.Low), nameof(BrokeragePriceBar.Close) })
                b.Property<decimal>(p).HasPrecision(20, 8);
            b.Property(x => x.Source).HasMaxLength(24).IsRequired();
        });
        modelBuilder.Entity<BrokeragePriceTick>(b =>
        {
            b.HasIndex(x => new { x.InstrumentId, x.AtUtc });
            b.HasOne<BrokerageInstrument>().WithMany().HasForeignKey(x => x.InstrumentId).OnDelete(DeleteBehavior.Restrict);
            b.Property(x => x.Price).HasPrecision(20, 8);
            b.Property(x => x.Source).HasMaxLength(24).IsRequired();
        });
        modelBuilder.Entity<BrokerageAccount>(b =>
        {
            b.HasIndex(a => a.Number).IsUnique();
            b.HasIndex(a => new { a.OwnerUserId, a.Mode }).IsUnique();
            b.Property(a => a.Number).HasMaxLength(20).IsRequired();
            b.Property(a => a.Mode).HasMaxLength(16).IsRequired();
            b.Property(a => a.BaseCurrency).HasMaxLength(3).IsFixedLength().IsRequired();
            b.Property(a => a.Status).HasMaxLength(16).IsRequired();
            b.Property(a => a.StatusReason).HasMaxLength(500);
            // Every change to the account's cash or securities bumps the version, so two writers can't both spend the same cash.
            b.Property(a => a.Version).IsConcurrencyToken();
        });
        modelBuilder.Entity<BrokerageLedgerEntry>(b =>
        {
            b.HasIndex(e => e.Number).IsUnique();
            b.HasIndex(e => e.IdempotencyKey).IsUnique();
            b.HasIndex(e => e.AccountId);
            b.HasIndex(e => e.OrderId);
            b.Property(e => e.Number).ValueGeneratedOnAdd().UseIdentityByDefaultColumn();
            b.Property(e => e.Type).HasMaxLength(16).IsRequired();
            b.Property(e => e.Description).HasMaxLength(300).IsRequired();
            b.Property(e => e.IdempotencyKey).HasMaxLength(120).IsRequired();
            b.Property(e => e.Mode).HasMaxLength(16).IsRequired();
            b.HasMany(e => e.Lines).WithOne(l => l.Entry).HasForeignKey(l => l.EntryId).OnDelete(DeleteBehavior.Restrict);
        });
        modelBuilder.Entity<BrokerageLedgerLine>(b =>
        {
            b.HasIndex(l => new { l.AccountId, l.Book, l.Currency });
            b.HasIndex(l => new { l.AccountId, l.InstrumentId });
            b.HasIndex(l => new { l.EntryId, l.LineNumber }).IsUnique();
            b.Property(l => l.HouseAccount).HasMaxLength(24);
            b.Property(l => l.Book).HasMaxLength(12).IsRequired();
            b.Property(l => l.Currency).HasMaxLength(3).IsFixedLength().IsRequired();
            b.Property(l => l.Quantity).HasPrecision(28, 8);
        });
        modelBuilder.Entity<BrokerageOrder>(b =>
        {
            b.HasIndex(o => new { o.AccountId, o.ClientOrderId }).IsUnique();
            b.HasIndex(o => new { o.Status, o.InstrumentId });
            b.HasIndex(o => new { o.AccountId, o.CreatedAtUtc });
            b.HasOne<BrokerageAccount>().WithMany().HasForeignKey(o => o.AccountId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<BrokerageInstrument>().WithMany().HasForeignKey(o => o.InstrumentId).OnDelete(DeleteBehavior.Restrict);
            b.Property(o => o.ClientOrderId).HasMaxLength(64).IsRequired();
            b.Property(o => o.Side).HasMaxLength(8).IsRequired();
            b.Property(o => o.Type).HasMaxLength(16).IsRequired();
            b.Property(o => o.TimeInForce).HasMaxLength(8).IsRequired();
            b.Property(o => o.Quantity).HasPrecision(28, 8);
            b.Property(o => o.FilledQuantity).HasPrecision(28, 8);
            b.Property(o => o.LimitPrice).HasPrecision(20, 8);
            b.Property(o => o.StopPrice).HasPrecision(20, 8);
            b.Property(o => o.Status).HasMaxLength(20).IsRequired();
            b.Property(o => o.RejectReason).HasMaxLength(300);
            b.Property(o => o.Adapter).HasMaxLength(24).IsRequired();
            b.Property(o => o.BrokerOrderId).HasMaxLength(64);
            b.Property(o => o.PlacedBy).HasMaxLength(12).IsRequired();
            b.Property(o => o.Version).IsConcurrencyToken();
        });
        modelBuilder.Entity<BrokerageOrderEvent>(b =>
        {
            b.HasIndex(e => new { e.OrderId, e.Sequence }).IsUnique();
            b.HasOne<BrokerageOrder>().WithMany().HasForeignKey(e => e.OrderId).OnDelete(DeleteBehavior.Restrict);
            b.Property(e => e.FromStatus).HasMaxLength(20);
            b.Property(e => e.ToStatus).HasMaxLength(20).IsRequired();
            b.Property(e => e.Kind).HasMaxLength(16).IsRequired();
            b.Property(e => e.Reason).HasMaxLength(300);
            b.Property(e => e.DataJson).HasMaxLength(4000);
        });
        modelBuilder.Entity<BrokerageExecution>(b =>
        {
            b.HasIndex(e => e.ExecId).IsUnique();
            b.HasIndex(e => e.OrderId);
            b.HasIndex(e => new { e.AccountId, e.ExecutedAtUtc });
            b.HasOne<BrokerageOrder>().WithMany().HasForeignKey(e => e.OrderId).OnDelete(DeleteBehavior.Restrict);
            b.Property(e => e.ExecId).HasMaxLength(64).IsRequired();
            b.Property(e => e.Side).HasMaxLength(8).IsRequired();
            b.Property(e => e.Quantity).HasPrecision(28, 8);
            b.Property(e => e.Price).HasPrecision(20, 8);
            b.Property(e => e.Currency).HasMaxLength(3).IsFixedLength().IsRequired();
            b.Property(e => e.Venue).HasMaxLength(16).IsRequired();
            b.Property(e => e.PriceSource).HasMaxLength(24).IsRequired();
        });
        modelBuilder.Entity<BrokerageSimulatedFill>(b =>
        {
            b.HasIndex(f => f.ExecId).IsUnique();
            b.HasIndex(f => f.AccountNumber);
            b.Property(f => f.ExecId).HasMaxLength(64).IsRequired();
            b.Property(f => f.BrokerOrderId).HasMaxLength(64).IsRequired();
            b.Property(f => f.AccountNumber).HasMaxLength(20).IsRequired();
            b.Property(f => f.Symbol).HasMaxLength(16).IsRequired();
            b.Property(f => f.Side).HasMaxLength(8).IsRequired();
            b.Property(f => f.Quantity).HasPrecision(28, 8);
            b.Property(f => f.Price).HasPrecision(20, 8);
            b.Property(f => f.Currency).HasMaxLength(3).IsFixedLength().IsRequired();
        });
        modelBuilder.Entity<BrokerageSimulatedCashMovement>(b =>
        {
            b.HasIndex(m => m.Reference).IsUnique();
            b.HasIndex(m => m.AccountNumber);
            b.Property(m => m.Reference).HasMaxLength(120).IsRequired();
            b.Property(m => m.AccountNumber).HasMaxLength(20).IsRequired();
            b.Property(m => m.Currency).HasMaxLength(3).IsFixedLength().IsRequired();
        });
        modelBuilder.Entity<BrokerageSettings>(b =>
        {
            b.Property(x => x.Currency).HasMaxLength(3).IsFixedLength().IsRequired();
            b.Property(x => x.Version).IsConcurrencyToken();
        });
        modelBuilder.Entity<BrokerageReconciliationRun>(b =>
        {
            b.HasIndex(r => r.CreatedAtUtc);
            b.Property(r => r.Adapter).HasMaxLength(24).IsRequired();
        });
        modelBuilder.Entity<BrokerageReconciliationBreak>(b =>
        {
            b.HasIndex(x => new { x.Status, x.CreatedAtUtc });
            b.HasIndex(x => x.RunId);
            b.HasOne<BrokerageReconciliationRun>().WithMany().HasForeignKey(x => x.RunId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<BrokerageAccount>().WithMany().HasForeignKey(x => x.AccountId).OnDelete(DeleteBehavior.Restrict);
            b.Property(x => x.Book).HasMaxLength(12).IsRequired();
            b.Property(x => x.Currency).HasMaxLength(3).IsFixedLength().IsRequired();
            b.Property(x => x.LedgerQuantity).HasPrecision(28, 8);
            b.Property(x => x.BrokerQuantity).HasPrecision(28, 8);
            b.Property(x => x.Status).HasMaxLength(12).IsRequired();
            b.Property(x => x.Resolution).HasMaxLength(1000);
        });

        modelBuilder.Entity<GovernanceCalendarItem>(b =>
        {
            b.HasIndex(i => new { i.LegalEntityId, i.DueOn });
            b.HasIndex(i => new { i.Status, i.DueOn });
            b.HasOne<LegalEntity>().WithMany().HasForeignKey(i => i.LegalEntityId).OnDelete(DeleteBehavior.Restrict);
            b.Property(i => i.Title).HasMaxLength(200).IsRequired();
            b.Property(i => i.Kind).HasMaxLength(32).IsRequired();
            b.Property(i => i.Recurrence).HasMaxLength(16).IsRequired();
            b.Property(i => i.Notes).HasMaxLength(1000);
            b.Property(i => i.OwnerEmail).HasMaxLength(256);
            b.Property(i => i.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<RegulatoryRequirement>(b =>
        {
            b.HasIndex(r => new { r.ProductId, r.Jurisdiction });
            b.HasOne(r => r.Product).WithMany().HasForeignKey(r => r.ProductId).OnDelete(DeleteBehavior.Cascade);
            b.Property(r => r.Jurisdiction).HasMaxLength(12).IsRequired();
            b.Property(r => r.Category).HasMaxLength(24).IsRequired();
            b.Property(r => r.Title).HasMaxLength(200).IsRequired();
            b.Property(r => r.Description).HasMaxLength(2000);
            b.Property(r => r.Regulator).HasMaxLength(200);
            b.Property(r => r.Reference).HasMaxLength(200);
            b.Property(r => r.EvidenceReference).HasMaxLength(500);
            b.Property(r => r.Status).HasMaxLength(16).IsRequired();
            b.Property(r => r.ReviewedByEmail).HasMaxLength(256);
            b.Property(r => r.ReviewNote).HasMaxLength(2000);
        });

        // Financial core. Amounts are bigint minor units; rates numeric(28,10). Posted entries are guarded by triggers
        // (migration 20261210_06) as well as by the ledger service.
        modelBuilder.Entity<LedgerCurrency>(b =>
        {
            b.HasIndex(c => c.Code).IsUnique();
            b.Property(c => c.Code).HasMaxLength(3).IsFixedLength().IsRequired();
            b.Property(c => c.Name).HasMaxLength(80).IsRequired();
        });

        modelBuilder.Entity<LedgerAccount>(b =>
        {
            b.HasIndex(a => new { a.LegalEntityId, a.Code }).IsUnique();
            b.HasOne<LegalEntity>().WithMany().HasForeignKey(a => a.LegalEntityId).OnDelete(DeleteBehavior.Restrict);
            b.Property(a => a.Code).HasMaxLength(20).IsRequired();
            b.Property(a => a.Name).HasMaxLength(120).IsRequired();
            b.Property(a => a.Type).HasMaxLength(16).IsRequired();
            b.Property(a => a.Currency).HasMaxLength(3).IsFixedLength();
            b.Property(a => a.Description).HasMaxLength(500);
        });

        modelBuilder.Entity<LedgerPeriod>(b =>
        {
            b.HasIndex(p => new { p.LegalEntityId, p.Year, p.Month }).IsUnique();
            b.HasOne<LegalEntity>().WithMany().HasForeignKey(p => p.LegalEntityId).OnDelete(DeleteBehavior.Restrict);
            b.Property(p => p.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<LedgerJournalEntry>(b =>
        {
            b.HasIndex(e => new { e.LegalEntityId, e.Number }).IsUnique().HasFilter("\"Number\" IS NOT NULL");
            b.HasIndex(e => new { e.LegalEntityId, e.EntryDate });
            b.HasIndex(e => new { e.SourceType, e.SourceId });
            b.HasIndex(e => e.ReversalOfId).IsUnique().HasFilter("\"ReversalOfId\" IS NOT NULL AND \"Status\" = 'posted'");
            b.HasOne<LegalEntity>().WithMany().HasForeignKey(e => e.LegalEntityId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<LedgerPeriod>().WithMany().HasForeignKey(e => e.PeriodId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<LedgerJournalEntry>().WithMany().HasForeignKey(e => e.ReversalOfId).OnDelete(DeleteBehavior.Restrict);
            b.HasMany(e => e.Lines).WithOne(l => l.Entry).HasForeignKey(l => l.EntryId).OnDelete(DeleteBehavior.Cascade);
            b.Property(e => e.Description).HasMaxLength(500).IsRequired();
            b.Property(e => e.Reference).HasMaxLength(100);
            b.Property(e => e.SourceType).HasMaxLength(32).IsRequired();
            b.Property(e => e.SourceId).HasMaxLength(100);
            b.Property(e => e.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<LedgerJournalLine>(b =>
        {
            b.HasIndex(l => new { l.EntryId, l.LineNumber }).IsUnique();
            b.HasIndex(l => l.AccountId);
            b.HasOne<LedgerAccount>().WithMany().HasForeignKey(l => l.AccountId).OnDelete(DeleteBehavior.Restrict);
            b.Property(l => l.Description).HasMaxLength(300);
            b.Property(l => l.Currency).HasMaxLength(3).IsFixedLength().IsRequired();
            b.Property(l => l.ExchangeRate).HasPrecision(28, 10);
            b.Property(l => l.RateSource).HasMaxLength(100);
        });

        // Banking sub-ledger (sandbox). Amounts are bigint minor units, rates numeric(28,10). Postings, transactions and
        // transfer events are append-only (migration 20261211_11 adds the database guards).
        modelBuilder.Entity<BankCustomer>(b =>
        {
            b.HasIndex(c => c.Reference).IsUnique();
            b.HasIndex(c => c.Status);
            b.Property(c => c.Reference).HasMaxLength(16).IsRequired();
            b.Property(c => c.Type).HasMaxLength(16).IsRequired();
            b.Property(c => c.DisplayName).HasMaxLength(120).IsRequired();
            b.Property(c => c.LegalName).HasMaxLength(200).IsRequired();
            b.Property(c => c.Email).HasMaxLength(256).IsRequired();
            b.Property(c => c.Phone).HasMaxLength(32);
            b.Property(c => c.CountryCode).HasMaxLength(2).IsFixedLength().IsRequired();
            b.Property(c => c.RegistrationNumber).HasMaxLength(64);
            b.Property(c => c.Status).HasMaxLength(16).IsRequired();
            b.Property(c => c.VerificationStatus).HasMaxLength(16).IsRequired();
            b.Property(c => c.RiskRating).HasMaxLength(8).IsRequired();
            b.HasOne<LegalEntity>().WithMany().HasForeignKey(c => c.LegalEntityId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<BankCustomerMember>(b =>
        {
            b.HasIndex(m => new { m.CustomerId, m.UserId }).IsUnique().HasFilter("\"Status\" = 'active'");
            b.HasIndex(m => m.UserId);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(m => m.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<User>().WithMany().HasForeignKey(m => m.UserId).OnDelete(DeleteBehavior.Restrict);
            b.Property(m => m.Role).HasMaxLength(16).IsRequired();
            b.Property(m => m.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<BankAccount>(b =>
        {
            b.HasIndex(a => a.Number).IsUnique();
            b.HasIndex(a => a.CustomerId);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(a => a.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(a => a.Kind).HasMaxLength(16).IsRequired();
            b.Property(a => a.SystemKey).HasMaxLength(32);
            b.Property(a => a.Number).HasMaxLength(40).IsRequired();
            b.Property(a => a.Name).HasMaxLength(80).IsRequired();
            b.Property(a => a.Currency).HasMaxLength(10).IsRequired();
            b.Property(a => a.Status).HasMaxLength(16).IsRequired();
            b.Property(a => a.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<BankTransaction>(b =>
        {
            b.HasIndex(t => t.Reference).IsUnique();
            b.HasIndex(t => t.IdempotencyKey).IsUnique();
            b.HasIndex(t => t.TransferId);
            b.HasIndex(t => t.ReversalOfId).IsUnique().HasFilter("\"ReversalOfId\" IS NOT NULL AND \"Kind\" = 'reversal'");
            b.HasIndex(t => t.PostedAtUtc);
            b.HasMany(t => t.Postings).WithOne(p => p.Transaction).HasForeignKey(p => p.TransactionId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<BankTransaction>().WithMany().HasForeignKey(t => t.ReversalOfId).OnDelete(DeleteBehavior.Restrict);
            b.Property(t => t.Reference).HasMaxLength(20).IsRequired();
            b.Property(t => t.Kind).HasMaxLength(20).IsRequired();
            b.Property(t => t.Description).HasMaxLength(300).IsRequired();
            b.Property(t => t.IdempotencyKey).HasMaxLength(160).IsRequired();
        });

        modelBuilder.Entity<BankPosting>(b =>
        {
            b.HasIndex(p => new { p.AccountId, p.Sequence }).IsUnique();
            b.HasIndex(p => p.TransactionId);
            b.HasOne<BankAccount>().WithMany().HasForeignKey(p => p.AccountId).OnDelete(DeleteBehavior.Restrict);
            b.Property(p => p.Currency).HasMaxLength(10).IsRequired();
            b.Property(p => p.Description).HasMaxLength(300);
        });

        modelBuilder.Entity<BankHold>(b =>
        {
            b.HasIndex(h => new { h.AccountId, h.Status });
            b.HasIndex(h => h.TransferId);
            b.HasIndex(h => new { h.CardId, h.Reason });
            b.HasOne<BankAccount>().WithMany().HasForeignKey(h => h.AccountId).OnDelete(DeleteBehavior.Restrict);
            b.Property(h => h.Currency).HasMaxLength(10).IsRequired();
            b.Property(h => h.Reason).HasMaxLength(120).IsRequired();
            b.Property(h => h.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<BankBeneficiary>(b =>
        {
            b.HasIndex(x => x.CustomerId);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(x => x.Name).HasMaxLength(140).IsRequired();
            b.Property(x => x.Type).HasMaxLength(16).IsRequired();
            b.Property(x => x.AccountNumber).HasMaxLength(40);
            b.Property(x => x.Iban).HasMaxLength(34);
            b.Property(x => x.Bic).HasMaxLength(11);
            b.Property(x => x.BankName).HasMaxLength(140);
            b.Property(x => x.CountryCode).HasMaxLength(2).IsFixedLength().IsRequired();
            b.Property(x => x.Currency).HasMaxLength(10).IsRequired();
            b.Property(x => x.Status).HasMaxLength(16).IsRequired();
            b.Property(x => x.ScreeningStatus).HasMaxLength(20).IsRequired();
        });

        modelBuilder.Entity<BankFxQuote>(b =>
        {
            b.HasIndex(q => q.CustomerId);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(q => q.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(q => q.SellCurrency).HasMaxLength(10).IsRequired();
            b.Property(q => q.BuyCurrency).HasMaxLength(10).IsRequired();
            b.Property(q => q.MidRate).HasPrecision(38, 18);
            b.Property(q => q.CustomerRate).HasPrecision(38, 18);
            b.Property(q => q.Provider).HasMaxLength(40).IsRequired();
            b.Property(q => q.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<BankTransfer>(b =>
        {
            b.HasIndex(t => t.Reference).IsUnique();
            b.HasIndex(t => new { t.CustomerId, t.IdempotencyKey }).IsUnique();
            b.HasIndex(t => new { t.CustomerId, t.CreatedAtUtc });
            b.HasIndex(t => t.Status);
            b.HasIndex(t => t.ProviderReference);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(t => t.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<BankAccount>().WithMany().HasForeignKey(t => t.FromAccountId).OnDelete(DeleteBehavior.Restrict);
            b.Property(t => t.Reference).HasMaxLength(20).IsRequired();
            b.Property(t => t.Type).HasMaxLength(16).IsRequired();
            b.Property(t => t.Currency).HasMaxLength(10).IsRequired();
            b.Property(t => t.CreditCurrency).HasMaxLength(10).IsRequired();
            b.Property(t => t.FxRate).HasPrecision(38, 18);
            b.Property(t => t.Description).HasMaxLength(140);
            b.Property(t => t.Status).HasMaxLength(20).IsRequired();
            b.Property(t => t.StatusReason).HasMaxLength(500);
            b.Property(t => t.CryptoNetwork).HasMaxLength(16);
            b.Property(t => t.CryptoAddress).HasMaxLength(100);
            b.Property(t => t.IdempotencyKey).HasMaxLength(100).IsRequired();
            b.Property(t => t.RequestHash).HasMaxLength(64).IsRequired();
            b.Property(t => t.Rail).HasMaxLength(40);
            b.Property(t => t.ProviderReference).HasMaxLength(100);
            b.Property(t => t.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<BankTransferEvent>(b =>
        {
            b.HasIndex(e => e.TransferId);
            b.HasOne<BankTransfer>().WithMany().HasForeignKey(e => e.TransferId).OnDelete(DeleteBehavior.Restrict);
            b.Property(e => e.FromStatus).HasMaxLength(20).IsRequired();
            b.Property(e => e.ToStatus).HasMaxLength(20).IsRequired();
            b.Property(e => e.Reason).HasMaxLength(500);
            b.Property(e => e.ActorType).HasMaxLength(16).IsRequired();
        });

        ConfigureBankSecurity(modelBuilder);
        ConfigurePos(modelBuilder);
        ConfigureBilling(modelBuilder);

        modelBuilder.Entity<BankPaymentLink>(b =>
        {
            b.HasIndex(l => l.Code).IsUnique();
            b.HasIndex(l => new { l.CustomerId, l.CreatedAtUtc });
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(l => l.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<BankAccount>().WithMany().HasForeignKey(l => l.AccountId).OnDelete(DeleteBehavior.Restrict);
            b.Property(l => l.Code).HasMaxLength(16).IsRequired();
            b.Property(l => l.Title).HasMaxLength(80).IsRequired();
            b.Property(l => l.Description).HasMaxLength(300);
            b.Property(l => l.Currency).HasMaxLength(10).IsRequired();
            b.Property(l => l.Status).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<BankLinkPayment>(b =>
        {
            b.HasIndex(p => p.Reference).IsUnique();
            b.HasIndex(p => p.IdempotencyKey).IsUnique();
            b.HasIndex(p => new { p.CustomerId, p.CreatedAtUtc });
            b.HasIndex(p => p.LinkId);
            b.HasOne<BankPaymentLink>().WithMany().HasForeignKey(p => p.LinkId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(p => p.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<BankTransaction>().WithMany().HasForeignKey(p => p.TransactionId).OnDelete(DeleteBehavior.Restrict);
            b.Property(p => p.Reference).HasMaxLength(20).IsRequired();
            b.Property(p => p.Currency).HasMaxLength(10).IsRequired();
            b.Property(p => p.Method).HasMaxLength(10).IsRequired();
            b.Property(p => p.CryptoAsset).HasMaxLength(10);
            b.Property(p => p.CryptoAmount).HasMaxLength(40);
            b.Property(p => p.CryptoNetwork).HasMaxLength(16);
            b.Property(p => p.ProviderReference).HasMaxLength(100);
            b.Property(p => p.PayerName).HasMaxLength(140).IsRequired();
            b.Property(p => p.PayerEmail).HasMaxLength(254);
            b.Property(p => p.IdempotencyKey).HasMaxLength(100).IsRequired();
        });

        modelBuilder.Entity<BankLinkPayment>(b =>
        {
            b.Property(p => p.Provider).HasMaxLength(20).IsRequired().HasDefaultValue("sandbox");
            b.Property(p => p.ProviderStatus).HasMaxLength(40);
            b.Property(p => p.RefundReference).HasMaxLength(20);
            b.Property(p => p.RefundProviderReference).HasMaxLength(100);
            b.HasIndex(p => p.ProviderReference);
        });

        modelBuilder.Entity<BankLedgerExport>(b =>
        {
            b.HasIndex(e => e.TransactionId).IsUnique();
            b.HasIndex(e => new { e.Status, e.NextAttemptAtUtc });
            b.HasOne<BankTransaction>().WithMany().HasForeignKey(e => e.TransactionId).OnDelete(DeleteBehavior.Restrict);
            b.Property(e => e.Status).HasMaxLength(10).IsRequired();
            b.Property(e => e.LastError).HasMaxLength(500);
            b.Property(e => e.RemoteId).HasMaxLength(40);
        });

        // ---------------- DIRO payment platform
        modelBuilder.Entity<DiroPayment>(b =>
        {
            b.HasIndex(p => p.PublicId).IsUnique();
            b.HasIndex(p => new { p.MerchantId, p.Mode, p.IdempotencyKey }).IsUnique();
            b.HasIndex(p => new { p.MerchantId, p.Mode, p.CreatedAtUtc });
            b.HasIndex(p => new { p.CustomerId, p.CreatedAtUtc });
            b.HasIndex(p => new { p.Provider, p.ProviderPaymentId });
            b.HasIndex(p => new { p.Provider, p.ProviderCheckoutId });
            b.HasIndex(p => new { p.Status, p.ExpiresAtUtc });
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(p => p.MerchantId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(p => p.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(p => p.Version).IsConcurrencyToken();
            b.Property(p => p.PublicId).HasMaxLength(40).IsRequired();
            b.Property(p => p.Mode).HasMaxLength(4).IsRequired();
            b.Property(p => p.Provider).HasMaxLength(20).IsRequired();
            b.Property(p => p.Method).HasMaxLength(30);
            b.Property(p => p.ProviderPaymentId).HasMaxLength(100);
            b.Property(p => p.ProviderCheckoutId).HasMaxLength(100);
            b.Property(p => p.Currency).HasMaxLength(3).IsRequired();
            b.Property(p => p.Status).HasMaxLength(20).IsRequired();
            b.Property(p => p.Reference).HasMaxLength(100);
            b.Property(p => p.Description).HasMaxLength(255).IsRequired();
            b.Property(p => p.MetadataJson).HasMaxLength(20_000);
            b.Property(p => p.IdempotencyKey).HasMaxLength(100).IsRequired();
            b.Property(p => p.RequestHash).HasMaxLength(64).IsRequired();
            b.Property(p => p.CheckoutUrl).HasMaxLength(1000);
            b.Property(p => p.ReturnUrl).HasMaxLength(1000);
            b.Property(p => p.ProviderClientSecret).HasMaxLength(200);
            b.Property(p => p.ClientSecretHash).HasMaxLength(64).IsRequired();
            b.Property(p => p.Source).HasMaxLength(20).IsRequired();
            b.Property(p => p.FailureCode).HasMaxLength(60);
            b.Property(p => p.FailureMessage).HasMaxLength(500);
        });
        modelBuilder.Entity<DiroPaymentTransition>(b =>
        {
            b.HasIndex(t => new { t.PaymentId, t.CreatedAtUtc });
            b.HasOne<DiroPayment>().WithMany().HasForeignKey(t => t.PaymentId).OnDelete(DeleteBehavior.Restrict);
            b.Property(t => t.FromStatus).HasMaxLength(20).IsRequired();
            b.Property(t => t.ToStatus).HasMaxLength(20).IsRequired();
            b.Property(t => t.Source).HasMaxLength(20).IsRequired();
            b.Property(t => t.ProviderStatus).HasMaxLength(40);
            b.Property(t => t.Note).HasMaxLength(300);
        });
        modelBuilder.Entity<DiroRefund>(b =>
        {
            b.HasIndex(r => r.PublicId).IsUnique();
            b.HasIndex(r => new { r.PaymentId, r.IdempotencyKey }).IsUnique();
            b.HasOne<DiroPayment>().WithMany().HasForeignKey(r => r.PaymentId).OnDelete(DeleteBehavior.Restrict);
            b.Property(r => r.PublicId).HasMaxLength(40).IsRequired();
            b.Property(r => r.Mode).HasMaxLength(4).IsRequired();
            b.Property(r => r.Currency).HasMaxLength(3).IsRequired();
            b.Property(r => r.Status).HasMaxLength(16).IsRequired();
            b.Property(r => r.Reason).HasMaxLength(200);
            b.Property(r => r.ProviderRefundId).HasMaxLength(100);
            b.Property(r => r.IdempotencyKey).HasMaxLength(120).IsRequired();
            b.Property(r => r.FailureMessage).HasMaxLength(500);
        });
        modelBuilder.Entity<DiroDispute>(b =>
        {
            b.HasIndex(d => new { d.Provider, d.ProviderDisputeId }).IsUnique();
            b.HasIndex(d => d.PaymentId);
            b.HasOne<DiroPayment>().WithMany().HasForeignKey(d => d.PaymentId).OnDelete(DeleteBehavior.Restrict);
            b.Property(d => d.Provider).HasMaxLength(20).IsRequired();
            b.Property(d => d.ProviderDisputeId).HasMaxLength(100).IsRequired();
            b.Property(d => d.Currency).HasMaxLength(3).IsRequired();
            b.Property(d => d.Status).HasMaxLength(40).IsRequired();
            b.Property(d => d.Reason).HasMaxLength(200);
        });
        modelBuilder.Entity<DiroPaymentRequest>(b =>
        {
            b.HasIndex(r => r.PublicId).IsUnique();
            b.HasIndex(r => new { r.RequesterId, r.Mode, r.IdempotencyKey }).IsUnique();
            b.HasIndex(r => new { r.PayerId, r.Status });
            b.HasIndex(r => new { r.Handle, r.Mode }).IsUnique().HasFilter("\"Handle\" IS NOT NULL");
            b.Property(r => r.Handle).HasMaxLength(30);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(r => r.RequesterId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(r => r.PayerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(r => r.PublicId).HasMaxLength(40).IsRequired();
            b.Property(r => r.Kind).HasMaxLength(10).IsRequired();
            b.Property(r => r.Title).HasMaxLength(80);
            b.Property(r => r.Mode).HasMaxLength(4).IsRequired();
            b.Property(r => r.PayerEmail).HasMaxLength(254);
            b.Property(r => r.Currency).HasMaxLength(3).IsRequired();
            b.Property(r => r.Description).HasMaxLength(255).IsRequired();
            b.Property(r => r.Status).HasMaxLength(16).IsRequired();
            b.Property(r => r.IdempotencyKey).HasMaxLength(100).IsRequired();
        });
        modelBuilder.Entity<DiroApiKey>(b =>
        {
            b.HasIndex(k => k.SecretHash).IsUnique();
            b.HasIndex(k => k.MerchantId);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(k => k.MerchantId).OnDelete(DeleteBehavior.Restrict);
            b.Property(k => k.Mode).HasMaxLength(4).IsRequired();
            b.Property(k => k.Kind).HasMaxLength(12).IsRequired();
            b.Property(k => k.Name).HasMaxLength(60).IsRequired();
            b.Property(k => k.Prefix).HasMaxLength(30).IsRequired();
            b.Property(k => k.SecretHash).HasMaxLength(64).IsRequired();
        });
        modelBuilder.Entity<DiroWebhookEndpoint>(b =>
        {
            b.HasIndex(e => new { e.MerchantId, e.Mode, e.Status });
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(e => e.MerchantId).OnDelete(DeleteBehavior.Restrict);
            b.Property(e => e.Mode).HasMaxLength(4).IsRequired();
            b.Property(e => e.Url).HasMaxLength(500).IsRequired();
            b.Property(e => e.Events).HasMaxLength(1000).IsRequired();
            b.Property(e => e.SecretCipher).HasMaxLength(500).IsRequired();
            b.Property(e => e.SecretPrefix).HasMaxLength(12).IsRequired();
            b.Property(e => e.Status).HasMaxLength(10).IsRequired();
            b.Property(e => e.Description).HasMaxLength(200);
        });
        modelBuilder.Entity<DiroWebhookEvent>(b =>
        {
            b.HasIndex(e => e.PublicId).IsUnique();
            b.HasIndex(e => new { e.MerchantId, e.Mode, e.CreatedAtUtc });
            b.Property(e => e.PublicId).HasMaxLength(40).IsRequired();
            b.Property(e => e.Mode).HasMaxLength(4).IsRequired();
            b.Property(e => e.Type).HasMaxLength(40).IsRequired();
            b.Property(e => e.ObjectId).HasMaxLength(40);
        });
        modelBuilder.Entity<DiroWebhookDelivery>(b =>
        {
            b.HasIndex(d => new { d.Status, d.NextAttemptAtUtc });
            b.HasIndex(d => d.EventId);
            b.HasOne<DiroWebhookEvent>().WithMany().HasForeignKey(d => d.EventId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<DiroWebhookEndpoint>().WithMany().HasForeignKey(d => d.EndpointId).OnDelete(DeleteBehavior.Restrict);
            b.Property(d => d.Status).HasMaxLength(10).IsRequired();
            b.Property(d => d.LastError).HasMaxLength(500);
        });
        modelBuilder.Entity<DiroLedgerEntry>(b =>
        {
            b.HasIndex(e => e.IdempotencyKey).IsUnique();
            b.HasIndex(e => e.TransactionId);
            b.HasIndex(e => new { e.Account, e.Currency });
            b.HasIndex(e => e.PaymentId);
            b.Property(e => e.Account).HasMaxLength(100).IsRequired();
            b.Property(e => e.Currency).HasMaxLength(3).IsRequired();
            b.Property(e => e.Kind).HasMaxLength(20).IsRequired();
            b.Property(e => e.Mode).HasMaxLength(4).IsRequired();
            b.Property(e => e.Description).HasMaxLength(300).IsRequired();
            b.Property(e => e.IdempotencyKey).HasMaxLength(200).IsRequired();
        });
        modelBuilder.Entity<DiroSettlement>(b =>
        {
            b.HasIndex(s => new { s.Provider, s.ProviderSettlementId, s.MerchantId }).IsUnique();
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(s => s.MerchantId).OnDelete(DeleteBehavior.Restrict);
            b.Property(s => s.Mode).HasMaxLength(4).IsRequired();
            b.Property(s => s.Provider).HasMaxLength(20).IsRequired();
            b.Property(s => s.ProviderSettlementId).HasMaxLength(100).IsRequired();
            b.Property(s => s.Currency).HasMaxLength(3).IsRequired();
        });
        modelBuilder.Entity<DiroProviderSetting>(b =>
        {
            b.HasIndex(s => new { s.Provider, s.Mode, s.Method }).IsUnique();
            b.Property(s => s.Provider).HasMaxLength(20).IsRequired();
            b.Property(s => s.Mode).HasMaxLength(4).IsRequired();
            b.Property(s => s.Method).HasMaxLength(30);
        });
        modelBuilder.Entity<DiroProviderEvent>(b =>
        {
            b.HasIndex(e => new { e.Provider, e.EventId }).IsUnique();
            b.HasIndex(e => e.CreatedAtUtc);
            b.Property(e => e.Provider).HasMaxLength(20).IsRequired();
            b.Property(e => e.EventId).HasMaxLength(100).IsRequired();
            b.Property(e => e.Type).HasMaxLength(80).IsRequired();
            b.Property(e => e.ObjectId).HasMaxLength(100);
            b.Property(e => e.Outcome).HasMaxLength(20).IsRequired();
            b.Property(e => e.Detail).HasMaxLength(500);
        });
        modelBuilder.Entity<DiroAdminMfa>(b =>
        {
            b.HasIndex(m => m.UserId).IsUnique();
            b.Property(m => m.SecretCipher).HasMaxLength(500).IsRequired();
        });

        modelBuilder.Entity<BankCheckout>(b =>
        {
            b.HasIndex(c => c.IdempotencyKey).IsUnique();
            b.HasIndex(c => c.Reference).IsUnique();
            b.HasIndex(c => new { c.Provider, c.ProviderCheckoutId });
            b.HasIndex(c => new { c.LinkId, c.Status });
            b.HasOne<BankPaymentLink>().WithMany().HasForeignKey(c => c.LinkId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(c => c.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(c => c.Provider).HasMaxLength(20).IsRequired();
            b.Property(c => c.Method).HasMaxLength(10).IsRequired();
            b.Property(c => c.Reference).HasMaxLength(20).IsRequired();
            b.Property(c => c.ProviderCheckoutId).HasMaxLength(100);
            b.Property(c => c.ProviderPaymentId).HasMaxLength(100);
            b.Property(c => c.CheckoutUrl).HasMaxLength(1000);
            b.Property(c => c.Status).HasMaxLength(16).IsRequired();
            b.Property(c => c.Currency).HasMaxLength(10).IsRequired();
            b.Property(c => c.PayerName).HasMaxLength(140).IsRequired();
            b.Property(c => c.PayerEmail).HasMaxLength(254);
            b.Property(c => c.IdempotencyKey).HasMaxLength(100).IsRequired();
        });

        modelBuilder.Entity<BankProviderEvent>(b =>
        {
            b.HasIndex(e => new { e.Provider, e.EventId }).IsUnique();
            b.Property(e => e.Provider).HasMaxLength(20).IsRequired();
            b.Property(e => e.EventId).HasMaxLength(100).IsRequired();
            b.Property(e => e.EventType).HasMaxLength(60).IsRequired();
            b.Property(e => e.ObjectId).HasMaxLength(100);
            b.Property(e => e.ObjectStatus).HasMaxLength(40);
            b.Property(e => e.Outcome).HasMaxLength(20).IsRequired();
        });

        modelBuilder.Entity<BankCard>(b =>
        {
            b.HasIndex(c => c.CustomerId);
            b.HasIndex(c => c.ProviderToken).IsUnique();
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(c => c.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne<BankAccount>().WithMany().HasForeignKey(c => c.AccountId).OnDelete(DeleteBehavior.Restrict);
            b.Property(c => c.HolderName).HasMaxLength(26).IsRequired();
            b.Property(c => c.Form).HasMaxLength(16).IsRequired();
            b.Property(c => c.Brand).HasMaxLength(20).IsRequired();
            b.Property(c => c.Last4).HasMaxLength(4).IsFixedLength().IsRequired();
            b.Property(c => c.ProviderToken).HasMaxLength(100).IsRequired();
            b.Property(c => c.Provider).HasMaxLength(40).IsRequired();
            b.Property(c => c.Status).HasMaxLength(16).IsRequired();
            b.Property(c => c.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<BankComplianceCase>(b =>
        {
            b.HasIndex(c => c.Reference).IsUnique();
            b.HasIndex(c => new { c.Status, c.Type });
            b.HasIndex(c => c.CustomerId);
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(c => c.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(c => c.Reference).HasMaxLength(20).IsRequired();
            b.Property(c => c.Type).HasMaxLength(16).IsRequired();
            b.Property(c => c.Status).HasMaxLength(16).IsRequired();
            b.Property(c => c.Severity).HasMaxLength(10).IsRequired();
            b.Property(c => c.Reason).HasMaxLength(1000).IsRequired();
            b.Property(c => c.Provider).HasMaxLength(40);
            b.Property(c => c.ProviderReference).HasMaxLength(64);
            b.Property(c => c.Outcome).HasMaxLength(16);
            b.Property(c => c.DecisionNote).HasMaxLength(2000);
            b.Property(c => c.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<BankNotification>(b =>
        {
            b.HasIndex(n => new { n.CustomerId, n.CreatedAtUtc });
            b.HasOne<BankCustomer>().WithMany().HasForeignKey(n => n.CustomerId).OnDelete(DeleteBehavior.Restrict);
            b.Property(n => n.Type).HasMaxLength(40).IsRequired();
            b.Property(n => n.Title).HasMaxLength(120).IsRequired();
            b.Property(n => n.Body).HasMaxLength(500).IsRequired();
            b.Property(n => n.Link).HasMaxLength(200);
        });

        modelBuilder.Entity<TechnologyProject>(b =>
        {
            b.HasIndex(p => p.Key).IsUnique();
            b.HasIndex(p => new { p.Classification, p.Stage });
            b.Property(p => p.Key).HasMaxLength(64).IsRequired();
            b.Property(p => p.Name).HasMaxLength(120).IsRequired();
            b.Property(p => p.RepositoryUrl).HasMaxLength(300);
            b.Property(p => p.Language).HasMaxLength(40);
            b.Property(p => p.Category).HasMaxLength(32).IsRequired();
            b.Property(p => p.Purpose).HasMaxLength(1000).IsRequired();
            b.Property(p => p.IntegrationLocation).HasMaxLength(300);
            b.Property(p => p.Method).HasMaxLength(16).IsRequired();
            b.Property(p => p.Classification).HasMaxLength(32).IsRequired();
            b.Property(p => p.Stage).HasMaxLength(32).IsRequired();
            b.Property(p => p.LicenceExpression).HasMaxLength(200);
            b.Property(p => p.LicenceClass).HasMaxLength(32).IsRequired();
            b.Property(p => p.LicenceNotes).HasMaxLength(1000);
            b.Property(p => p.Version).HasMaxLength(64);
            b.Property(p => p.LatestRelease).HasMaxLength(120);
            b.Property(p => p.MaintenanceStatus).HasMaxLength(16).IsRequired();
            b.Property(p => p.SecurityStatus).HasMaxLength(24).IsRequired();
            b.Property(p => p.Dependencies).HasMaxLength(1000);
            b.Property(p => p.UpgradePolicy).HasMaxLength(500);
            b.Property(p => p.Owner).HasMaxLength(120);
            b.Property(p => p.DecisionNotes).HasMaxLength(2000);
            b.Property(p => p.LicenceAcceptedExpression).HasMaxLength(200);
            b.Property(p => p.LicenceAcceptedMethod).HasMaxLength(16);
            b.Property(p => p.LicenceAcceptedByEmail).HasMaxLength(256);
            b.Property(p => p.ApprovedByEmail).HasMaxLength(256);
        });

        modelBuilder.Entity<TechnologyDecision>(b =>
        {
            b.HasIndex(d => new { d.ProjectId, d.CreatedAtUtc });
            b.HasOne<TechnologyProject>().WithMany().HasForeignKey(d => d.ProjectId).OnDelete(DeleteBehavior.Restrict);
            b.Property(d => d.Kind).HasMaxLength(32).IsRequired();
            b.Property(d => d.FromStage).HasMaxLength(32);
            b.Property(d => d.ToStage).HasMaxLength(32);
            b.Property(d => d.FromClassification).HasMaxLength(32);
            b.Property(d => d.ToClassification).HasMaxLength(32);
            b.Property(d => d.Note).HasMaxLength(1000);
            b.Property(d => d.ActorEmail).HasMaxLength(256);
            b.Property(d => d.ActorType).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<SbomSnapshot>(b =>
        {
            b.HasIndex(s => s.CreatedAtUtc);
            b.Property(s => s.Name).HasMaxLength(120).IsRequired();
            b.Property(s => s.Commit).HasMaxLength(64);
            b.Property(s => s.Branch).HasMaxLength(200);
            b.Property(s => s.SpecVersion).HasMaxLength(8).IsRequired();
            b.Property(s => s.ImportedByEmail).HasMaxLength(256);
        });

        modelBuilder.Entity<DiracoPayIdentity>(b =>
        {
            b.HasIndex(i => i.CentralUserId).IsUnique();
            b.HasIndex(i => i.UserId).IsUnique();
            b.Property(i => i.CentralUserId).HasMaxLength(128).IsRequired();
            b.HasOne<User>().WithMany().HasForeignKey(i => i.UserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<WaveFailure>(b =>
        {
            b.HasIndex(f => new { f.CentralUserId, f.AtUtc });
            b.Property(f => f.CentralUserId).HasMaxLength(128).IsRequired();
            b.Property(f => f.Kind).HasMaxLength(32).IsRequired();
            b.Property(f => f.PairingId).HasMaxLength(64);
            b.Property(f => f.Browser).HasMaxLength(120);
            b.Property(f => f.IpAddress).HasMaxLength(64);
        });

        modelBuilder.Entity<WirelessSecurityHold>(b =>
        {
            b.HasIndex(h => h.CaseReference).IsUnique();
            b.HasIndex(h => new { h.CentralUserId, h.EndsAtUtc });
            b.HasIndex(h => h.UserId);
            b.HasIndex(h => h.Email);
            b.Property(h => h.CaseReference).HasMaxLength(20).IsRequired();
            b.Property(h => h.CentralUserId).HasMaxLength(128).IsRequired();
            b.Property(h => h.Email).HasMaxLength(254);
            b.Property(h => h.Reason).HasMaxLength(40).IsRequired();
            b.Property(h => h.ContactChannel).HasMaxLength(10);
            b.Property(h => h.ReleaseNote).HasMaxLength(2000);
            b.Property(h => h.Version).IsConcurrencyToken();
        });

        modelBuilder.Entity<WirelessSecurityHoldEvent>(b =>
        {
            b.HasIndex(e => new { e.HoldId, e.AtUtc });
            b.Property(e => e.Type).HasMaxLength(32).IsRequired();
            b.Property(e => e.Note).HasMaxLength(2000);
            b.HasOne<WirelessSecurityHold>().WithMany().HasForeignKey(e => e.HoldId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<WaveAuditEvent>(b =>
        {
            b.HasIndex(e => new { e.CentralUserId, e.ReceivedAtUtc });
            b.HasIndex(e => e.PairingId);
            b.Property(e => e.Type).HasMaxLength(48).IsRequired();
            b.Property(e => e.CentralUserId).HasMaxLength(128);
            b.Property(e => e.PairingId).HasMaxLength(64);
            b.Property(e => e.DataJson).HasMaxLength(4096).IsRequired();
        });

        modelBuilder.Entity<SiteTextSettings>(b =>
        {
            b.HasKey(t => t.SiteKey);
            b.Property(t => t.SiteKey).HasMaxLength(40);
            b.Property(t => t.DefaultLanguage).HasMaxLength(10).IsRequired();
            b.Property(t => t.LanguagesJson).IsRequired();
            b.Property(t => t.OverridesJson).IsRequired();
            b.Property(t => t.CatalogueJson).IsRequired();
            b.Property(t => t.UpdatedBy).HasMaxLength(254);
        });

        modelBuilder.Entity<LiveChatKey>(b =>
        {
            b.HasKey(k => k.Id);
            b.HasIndex(k => k.Hash).IsUnique();
            b.Property(k => k.Id).HasMaxLength(40);
            b.Property(k => k.Name).HasMaxLength(80).IsRequired();
            b.Property(k => k.Prefix).HasMaxLength(40).IsRequired();
            b.Property(k => k.Hash).HasMaxLength(64).IsRequired();
            b.Property(k => k.CreatedBy).HasMaxLength(120).IsRequired();
        });

        modelBuilder.Entity<LiveChatConversation>(b =>
        {
            b.HasKey(c => c.Id);
            b.HasIndex(c => c.SessionTokenHash).IsUnique();
            b.HasIndex(c => new { c.Status, c.LastMessageAtUtc });
            b.HasIndex(c => c.LastMessageAtUtc);
            b.Property(c => c.Id).HasMaxLength(40);
            b.Property(c => c.Status).HasMaxLength(16).IsRequired();
            b.Property(c => c.Subject).HasMaxLength(200);
            b.Property(c => c.CustomerJson).HasMaxLength(8000).IsRequired();
            b.Property(c => c.SearchText).HasMaxLength(600).IsRequired();
            b.Property(c => c.AssignedAgent).HasMaxLength(120);
            b.Property(c => c.LastMessagePreview).HasMaxLength(100).IsRequired();
            b.Property(c => c.SessionTokenHash).HasMaxLength(64).IsRequired();
            b.Property(c => c.SdkKeyId).HasMaxLength(40).IsRequired();
        });

        modelBuilder.Entity<LiveChatMessage>(b =>
        {
            b.HasKey(m => m.Id);
            b.HasIndex(m => new { m.ConversationId, m.Sequence }).IsUnique();
            b.Property(m => m.Id).HasMaxLength(40);
            b.Property(m => m.ConversationId).HasMaxLength(40).IsRequired();
            b.Property(m => m.SenderRole).HasMaxLength(16).IsRequired();
            b.Property(m => m.SenderName).HasMaxLength(120).IsRequired();
            b.Property(m => m.Body).HasMaxLength(4000).IsRequired();
            b.Property(m => m.ClientMessageId).HasMaxLength(80);
            b.HasOne<LiveChatConversation>().WithMany().HasForeignKey(m => m.ConversationId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<DiracoPayReceipt>(b =>
        {
            b.HasIndex(r => r.Number).IsUnique();
            b.HasIndex(r => r.IdempotencyKey).IsUnique();
            b.HasIndex(r => new { r.CentralUserId, r.CreatedAtUtc });
            b.Property(r => r.Number).HasMaxLength(20).IsRequired();
            b.Property(r => r.CentralUserId).HasMaxLength(128);
            b.Property(r => r.Currency).HasMaxLength(3).IsRequired();
            b.Property(r => r.Reference).HasMaxLength(40).IsRequired();
            b.Property(r => r.PayerName).HasMaxLength(120).IsRequired();
            b.Property(r => r.PayerEmail).HasMaxLength(254).IsRequired();
            b.Property(r => r.Note).HasMaxLength(200);
            b.Property(r => r.Status).HasMaxLength(16).IsRequired();
            b.Property(r => r.IdempotencyKey).HasMaxLength(100).IsRequired();
        });

        modelBuilder.Entity<SbomComponent>(b =>
        {
            b.HasIndex(c => new { c.SnapshotId, c.Outcome });
            b.HasOne<SbomSnapshot>().WithMany().HasForeignKey(c => c.SnapshotId).OnDelete(DeleteBehavior.Cascade);
            b.Property(c => c.Ecosystem).HasMaxLength(32).IsRequired();
            b.Property(c => c.Name).HasMaxLength(300).IsRequired();
            b.Property(c => c.Version).HasMaxLength(120);
            b.Property(c => c.Purl).HasMaxLength(600);
            b.Property(c => c.LicenceExpression).HasMaxLength(500);
            b.Property(c => c.LicenceClass).HasMaxLength(32).IsRequired();
            b.Property(c => c.Method).HasMaxLength(16).IsRequired();
            b.Property(c => c.Outcome).HasMaxLength(16).IsRequired();
        });

        modelBuilder.Entity<CmsSchemaMigration>(b =>
        {
            b.HasKey(m => m.Id);
            b.Property(m => m.Id).HasMaxLength(100);
            b.Property(m => m.Description).HasMaxLength(500).IsRequired();
            b.Property(m => m.Mode).HasMaxLength(16).IsRequired();
        });
    }


    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        // Enforce ledger & audit log immutability: disallow updates or deletions
        var immutableViolations = ChangeTracker.Entries()
            .Where(e => (e.Entity is AuditLog || e.Entity is FinancialTransaction || e.Entity is BankTransaction || e.Entity is BankPosting ||
                         e.Entity is BankTransferEvent || e.Entity is BankWithdrawalAddressApproval || e.Entity is BankRecipientQuestionnaire ||
                         e.Entity is BankTransactionRiskAssessment || e.Entity is BankSecurityEvent ||
                         e.Entity is PosStockMovement || e.Entity is PosCashMovement || e.Entity is PosEvent || e.Entity is PosSettlementLine ||
                         e.Entity is BillingPricingHistory || e.Entity is BillingPaymentAttempt || e.Entity is BillingNotification || e.Entity is BillingEvent) &&
                        (e.State == EntityState.Modified || e.State == EntityState.Deleted))
            .ToList();

        if (immutableViolations.Count > 0)
        {
            throw new InvalidOperationException("Audit logs and financial ledger transactions are strictly immutable and cannot be updated or deleted.");
        }

        StagePublicationEvents();

        var entries = ChangeTracker.Entries<IAuditableEntity>();
        foreach (var entry in entries)
        {
            if (entry.State == EntityState.Added)
            {
                entry.Entity.CreatedAtUtc = DateTime.UtcNow;
            }
            else if (entry.State == EntityState.Modified)
            {
                entry.Entity.UpdatedAtUtc = DateTime.UtcNow;
            }
        }

        return base.SaveChangesAsync(cancellationToken);
    }

    /// <summary>
    /// Articles and podcast episodes are published from several places (editors, review, creators, the publishing
    /// scheduler), so their publication events are added here, to the same save: one event each time an item becomes
    /// published. Saving an item that was already published adds nothing.
    /// </summary>
    private void StagePublicationEvents()
    {
        var now = DateTime.UtcNow;
        foreach (var entry in ChangeTracker.Entries<Article>().Where(BecamePublished).ToList())
        {
            var a = entry.Entity;
            Application.Events.PlatformEvents.Stage(this, "content.article.published", 1,
                new { articleId = a.Id, slug = a.Slug, title = a.Title, publishedAtUtc = a.PublishedAtUtc ?? now });
        }
        foreach (var entry in ChangeTracker.Entries<PodcastEpisode>().Where(BecamePublished).ToList())
        {
            var e = entry.Entity;
            Application.Events.PlatformEvents.Stage(this, "content.episode.published", 1,
                new { episodeId = e.Id, podcastId = e.PodcastId, slug = e.Slug, title = e.Title, publishedAtUtc = e.PublishedAtUtc ?? now });
        }
    }

    private static bool BecamePublished<T>(Microsoft.EntityFrameworkCore.ChangeTracking.EntityEntry<T> entry) where T : BaseEntity
    {
        if (entry.Entity.IsDeleted) return false;
        var status = entry.Property<ArabicDiraco.Domain.Enums.ContentPublishStatus>("Status");
        if (status.CurrentValue != ArabicDiraco.Domain.Enums.ContentPublishStatus.Published) return false;
        return entry.State == EntityState.Added ||
               (entry.State == EntityState.Modified && status.OriginalValue != ArabicDiraco.Domain.Enums.ContentPublishStatus.Published);
    }
}
