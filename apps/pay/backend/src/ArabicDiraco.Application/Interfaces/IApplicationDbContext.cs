using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Interfaces;

public interface IApplicationDbContext
{
    DbSet<User> Users { get; }
    DbSet<RefreshToken> RefreshTokens { get; }
    DbSet<CreatorProfile> CreatorProfiles { get; }
    DbSet<Category> Categories { get; }
    DbSet<Tag> Tags { get; }
    DbSet<Article> Articles { get; }
    DbSet<ArticleCategory> ArticleCategories { get; }
    DbSet<ArticleTag> ArticleTags { get; }
    DbSet<Podcast> Podcasts { get; }
    DbSet<PodcastEpisode> PodcastEpisodes { get; }
    DbSet<AudioTrack> AudioTracks { get; }
    DbSet<RadioStation> RadioStations { get; }
    DbSet<RadioScheduleItem> RadioScheduleItems { get; }
    DbSet<Book> Books { get; }
    DbSet<BookChapter> BookChapters { get; }
    DbSet<ReadingProgress> ReadingProgresses { get; }
    DbSet<BookBookmark> BookBookmarks { get; }
    DbSet<Playlist> Playlists { get; }
    DbSet<PlaylistItem> PlaylistItems { get; }
    DbSet<Collection> Collections { get; }
    DbSet<CollectionItem> CollectionItems { get; }
    DbSet<MediaUpload> MediaUploads { get; }
    DbSet<Media> Media { get; }
    DbSet<MediaPlayEvent> MediaPlayEvents { get; }
    DbSet<Comment> Comments { get; }
    DbSet<Like> Likes { get; }
    DbSet<Follow> Follows { get; }
    DbSet<Subscription> Subscriptions { get; }
    DbSet<ListeningHistory> ListeningHistories { get; }
    DbSet<SavedItem> SavedItems { get; }
    DbSet<FeaturedContent> FeaturedContents { get; }
    DbSet<ReadingHistory> ReadingHistories { get; }
    DbSet<Notification> Notifications { get; }
    DbSet<ContentReport> ContentReports { get; }
    DbSet<AuditLog> AuditLogs { get; }
    DbSet<AnalyticsEvent> AnalyticsEvents { get; }
    DbSet<MediaProcessingJob> MediaProcessingJobs { get; }
    DbSet<MediaManifest> MediaManifests { get; }
    DbSet<MediaVersion> MediaVersions { get; }
    DbSet<ResumableUpload> ResumableUploads { get; }
    DbSet<ResumableUploadPart> ResumableUploadParts { get; }

    // Step 6: Personalization, Devices & Monetization
    DbSet<UserPreference> UserPreferences { get; }
    DbSet<UserInterest> UserInterests { get; }
    DbSet<UserNotificationPreference> UserNotificationPreferences { get; }
    DbSet<RecommendationEvent> RecommendationEvents { get; }
    DbSet<PlaybackSession> PlaybackSessions { get; }
    DbSet<UserDevice> UserDevices { get; }
    DbSet<CreatorSubscription> CreatorSubscriptions { get; }
    DbSet<ContentEntitlement> ContentEntitlements { get; }
    DbSet<Payment> Payments { get; }
    DbSet<FinancialTransaction> FinancialTransactions { get; }
    DbSet<CreatorEarning> CreatorEarnings { get; }
    DbSet<CreatorPayout> CreatorPayouts { get; }
    DbSet<Promotion> Promotions { get; }
    DbSet<DailyContentStats> DailyContentStats { get; }
    DbSet<DailyCreatorStats> DailyCreatorStats { get; }
    DbSet<WebhookEventRecord> WebhookEventRecords { get; }

    // Step 7: Reliability & Operations
    DbSet<OutboxMessage> OutboxMessages { get; }
    DbSet<OutboxDelivery> OutboxDeliveries { get; }
    DbSet<AbuseEvent> AbuseEvents { get; }

    // Step 8: Developer Platform & API Ecosystem
    DbSet<DeveloperAccount> DeveloperAccounts { get; }
    DbSet<DeveloperApplication> DeveloperApplications { get; }
    DbSet<ApiKey> ApiKeys { get; }
    DbSet<OAuthAuthorizationCode> OAuthAuthorizationCodes { get; }
    DbSet<OAuthToken> OAuthTokens { get; }
    DbSet<WebhookEndpoint> WebhookEndpoints { get; }
    DbSet<WebhookDelivery> WebhookDeliveries { get; }
    DbSet<ApiUsageEvent> ApiUsageEvents { get; }
    DbSet<PartnerApplication> PartnerApplications { get; }
    DbSet<DeveloperAuditLog> DeveloperAuditLogs { get; }
    DbSet<IdempotencyRecord> IdempotencyRecords { get; }

    // Websites managed by the CMS (e.g. the DIRACO corporate site)
    DbSet<Site> Sites { get; }
    DbSet<SitePage> SitePages { get; }
    DbSet<SiteEntry> SiteEntries { get; }

    // Website operating system: collections, records, versions, locks, roles, modules, migrations
    DbSet<CmsCollection> CmsCollections { get; }
    DbSet<CmsCollectionVersion> CmsCollectionVersions { get; }
    DbSet<CmsRecord> CmsRecords { get; }
    DbSet<CmsVersion> CmsVersions { get; }
    DbSet<CmsLock> CmsLocks { get; }
    DbSet<CmsRole> CmsRoles { get; }
    DbSet<CmsUserRole> CmsUserRoles { get; }
    DbSet<CmsModuleState> CmsModuleStates { get; }
    DbSet<CmsSchemaMigration> CmsSchemaMigrations { get; }
    DbSet<CmsAccessGrant> CmsAccessGrants { get; }
    DbSet<CmsApprovalRequest> CmsApprovalRequests { get; }
    DbSet<CmsApprovalVote> CmsApprovalVotes { get; }
    DbSet<CmsGovernanceRule> CmsGovernanceRules { get; }
    DbSet<Product> Products { get; }
    DbSet<ProductDomain> ProductDomains { get; }
    DbSet<LegalEntity> LegalEntities { get; }
    DbSet<CorporateProfile> CorporateProfiles { get; }
    DbSet<CorporateParty> CorporateParties { get; }
    DbSet<CorporateOwnership> CorporateOwnerships { get; }
    DbSet<CorporateAppointment> CorporateAppointments { get; }
    DbSet<BoardResolution> BoardResolutions { get; }
    DbSet<GovernanceCalendarItem> GovernanceCalendarItems { get; }
    DbSet<BrokerageInstrument> BrokerageInstruments { get; }
    DbSet<BrokeragePriceBar> BrokeragePriceBars { get; }
    DbSet<BrokeragePriceTick> BrokeragePriceTicks { get; }
    DbSet<BrokerageAccount> BrokerageAccounts { get; }
    DbSet<BrokerageLedgerEntry> BrokerageLedgerEntries { get; }
    DbSet<BrokerageLedgerLine> BrokerageLedgerLines { get; }
    DbSet<BrokerageOrder> BrokerageOrders { get; }
    DbSet<BrokerageOrderEvent> BrokerageOrderEvents { get; }
    DbSet<BrokerageExecution> BrokerageExecutions { get; }
    DbSet<BrokerageSimulatedFill> BrokerageSimulatedFills { get; }
    DbSet<BrokerageSimulatedCashMovement> BrokerageSimulatedCashMovements { get; }
    DbSet<BrokerageSettings> BrokerageSettings { get; }
    DbSet<BrokerageReconciliationRun> BrokerageReconciliationRuns { get; }
    DbSet<BrokerageReconciliationBreak> BrokerageReconciliationBreaks { get; }
    DbSet<SharedNavigation> SharedNavigations { get; }
    DbSet<RegulatoryRequirement> RegulatoryRequirements { get; }
    DbSet<LedgerCurrency> LedgerCurrencies { get; }
    DbSet<LedgerAccount> LedgerAccounts { get; }
    DbSet<LedgerPeriod> LedgerPeriods { get; }
    DbSet<LedgerJournalEntry> LedgerJournalEntries { get; }
    DbSet<LedgerJournalLine> LedgerJournalLines { get; }
    DbSet<BankCustomer> BankCustomers { get; }
    DbSet<BankCustomerMember> BankCustomerMembers { get; }
    DbSet<BankAccount> BankAccounts { get; }
    DbSet<BankTransaction> BankTransactions { get; }
    DbSet<BankPosting> BankPostings { get; }
    DbSet<BankHold> BankHolds { get; }
    DbSet<BankBeneficiary> BankBeneficiaries { get; }
    DbSet<BankFxQuote> BankFxQuotes { get; }
    DbSet<BankTransfer> BankTransfers { get; }
    DbSet<BankTransferEvent> BankTransferEvents { get; }
    DbSet<BankCard> BankCards { get; }
    DbSet<BankPaymentLink> BankPaymentLinks { get; }
    DbSet<BankLinkPayment> BankLinkPayments { get; }
    DbSet<BankLedgerExport> BankLedgerExports { get; }
    DbSet<BankProviderEvent> BankProviderEvents { get; }
    DbSet<BankCheckout> BankCheckouts { get; }
    DbSet<DiroPayment> DiroPayments { get; }
    DbSet<DiroPaymentTransition> DiroPaymentTransitions { get; }
    DbSet<DiroRefund> DiroRefunds { get; }
    DbSet<DiroDispute> DiroDisputes { get; }
    DbSet<DiroPaymentRequest> DiroPaymentRequests { get; }
    DbSet<DiroApiKey> DiroApiKeys { get; }
    DbSet<DiroWebhookEndpoint> DiroWebhookEndpoints { get; }
    DbSet<DiroWebhookEvent> DiroWebhookEvents { get; }
    DbSet<DiroWebhookDelivery> DiroWebhookDeliveries { get; }
    DbSet<DiroLedgerEntry> DiroLedgerEntries { get; }
    DbSet<DiroSettlement> DiroSettlements { get; }
    DbSet<DiroProviderSetting> DiroProviderSettings { get; }
    DbSet<DiroProviderEvent> DiroProviderEvents { get; }
    DbSet<DiroAdminMfa> DiroAdminMfas { get; }
    DbSet<BankComplianceCase> BankComplianceCases { get; }
    DbSet<BankNotification> BankNotifications { get; }
    DbSet<AuditChainEntry> AuditChainEntries { get; }
    DbSet<TechnologyProject> TechnologyProjects { get; }
    DbSet<TechnologyDecision> TechnologyDecisions { get; }
    DbSet<SbomSnapshot> SbomSnapshots { get; }
    DbSet<SbomComponent> SbomComponents { get; }
    DbSet<DiracoPayReceipt> DiracoPayReceipts { get; }
    DbSet<DiracoPayIdentity> DiracoPayIdentities { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);

    /// <summary>Forgets every pending change and tracked entity, so a failed unit of work can be retried from a clean state.</summary>
    void DiscardChanges();

    /// <summary>Runs <paramref name="work"/> in one database transaction (committed when it returns). Without a relational database it just runs it.</summary>
    Task<T> InTransactionAsync<T>(Func<Task<T>> work, CancellationToken ct);

    /// <summary>Locks banking accounts until the current transaction ends (SELECT … FOR UPDATE, in id order). A no-op without PostgreSQL.</summary>
    Task LockBankAccountsAsync(IReadOnlyCollection<Guid> ids, CancellationToken ct);

    /// <summary>Whether a failure is a write conflict worth retrying: a concurrency token, a unique key, a deadlock or a serialization failure.</summary>
    bool IsWriteConflict(Exception exception);
}

