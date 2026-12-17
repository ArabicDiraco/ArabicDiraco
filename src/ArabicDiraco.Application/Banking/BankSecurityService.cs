using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Diro;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>
/// Crypto withdrawal security, enforced here and nowhere else (the app only shows it):
/// <list type="bullet">
/// <item>Addresses are whitelisted first: pending → (security code) → security_hold → active once the server's clock passes
/// the policy's waiting time (60 minutes by default). Each address belongs to one network.</item>
/// <item>A withdrawal goes created → questionnaire (first send to an address) → security code + the address typed again →
/// risk score → approved, security_hold, risk_review or rejected. Nothing is booked before approved, and a hold that
/// ends is scored again: a send that became risky is never released by the clock alone.</item>
/// <item>A lock, a recent password, recovery, email or phone change, or (by policy) a new device stops all sends.</item>
/// <item>Every change is a <see cref="BankSecurityEvent"/> (append-only) and an audit entry.</item>
/// </list>
/// Times come from <see cref="BankSecurityClock"/>, never from the request.
/// </summary>
public sealed class BankSecurityService
{
    private const int MaxChallengeAttempts = 5;

    private readonly IApplicationDbContext _db;
    private readonly CmsAccessService _access;
    private readonly BankLedger _ledger;
    private readonly BankingService _banking;
    private readonly BankTransferEngine _engine;
    private readonly IDiroSecretBox _box;
    private readonly BankSecurityClock _clock;
    private readonly BankingOptions _options;

    public BankSecurityService(IApplicationDbContext db, CmsAccessService access, BankLedger ledger, BankingService banking, BankTransferEngine engine,
        IDiroSecretBox box, BankSecurityClock clock, IOptions<BankingOptions> options)
    {
        _db = db;
        _access = access;
        _ledger = ledger;
        _banking = banking;
        _engine = engine;
        _box = box;
        _clock = clock;
        _options = options.Value;
    }

    private DateTime Now => _clock.GetUtcNow().UtcDateTime;

    // ---------------------------------------------------------------- Membership and state

    private sealed record Member(BankCustomer Customer, BankCustomerMember Membership);

    private async Task<Member> MemberAsync(string reference, CancellationToken ct, bool track = false)
    {
        var userId = _access.RequireUserId();
        var customers = track ? _db.BankCustomers : _db.BankCustomers.AsNoTracking();
        var customer = await customers.FirstOrDefaultAsync(c => c.Reference == reference, ct) ?? throw CmsException.NotFound("The customer");
        var member = await _db.BankCustomerMembers.AsNoTracking()
            .FirstOrDefaultAsync(m => m.CustomerId == customer.Id && m.UserId == userId && m.Status == "active", ct)
            ?? throw CmsException.NotFound("The customer");
        return new Member(customer, member);
    }

    private static void Require(Member m, Func<string, bool> allowed, string what)
    {
        if (!allowed(m.Membership.Role)) throw CmsException.Forbidden($"Your role ({m.Membership.Role}) can't {what}.");
    }

    public async Task<BankSecurityPolicy> PolicyAsync(CancellationToken ct)
    {
        var policy = _db.BankSecurityPolicies.Local.FirstOrDefault(p => p.Key == "default")
            ?? await _db.BankSecurityPolicies.FirstOrDefaultAsync(p => p.Key == "default", ct);
        if (policy is not null) return policy;
        policy = new BankSecurityPolicy();
        _db.BankSecurityPolicies.Add(policy);
        return policy;
    }

    private async Task<BankSecurityProfile> ProfileAsync(Guid customerId, CancellationToken ct)
    {
        var profile = _db.BankSecurityProfiles.Local.FirstOrDefault(p => p.CustomerId == customerId)
            ?? await _db.BankSecurityProfiles.FirstOrDefaultAsync(p => p.CustomerId == customerId, ct);
        if (profile is not null) return profile;
        profile = new BankSecurityProfile { CustomerId = customerId };
        _db.BankSecurityProfiles.Add(profile);
        return profile;
    }

    private void Event(Guid? customerId, string type, string subjectType, Guid? subjectId, object? data, string actorType = "customer", Guid? actor = null)
    {
        _db.BankSecurityEvents.Add(new BankSecurityEvent
        {
            CustomerId = customerId, Type = type, ActorType = actorType, ActorUserId = actor ?? _access.Context.UserId,
            SubjectType = subjectType, SubjectId = subjectId, DataJson = JsonSerializer.Serialize(data ?? new { }), AtUtc = Now
        });
        CmsAudit.Add(_db, _access.Context, $"banking.security.{type}", subjectType, subjectId?.ToString() ?? string.Empty, data ?? new { });
    }

    private void AddressChanged(BankWithdrawalAddress a, string action, string to, string? reason, string actorType = "customer")
    {
        _db.BankWithdrawalAddressApprovals.Add(new BankWithdrawalAddressApproval
        {
            AddressId = a.Id, Action = action, FromStatus = a.Status, ToStatus = to, ActorType = actorType, ActorUserId = _access.Context.UserId,
            Reason = reason, AtUtc = Now
        });
        a.Status = to;
        a.StatusReason = reason;
        a.Version = Guid.NewGuid();
    }

    private void Move(BankCryptoWithdrawal w, string to, string? reason, string actorType = "customer")
    {
        if (!BankWithdrawalStates.CanMove(w.Status, to))
            throw CmsException.Conflict("WITHDRAWAL_STATE", $"This withdrawal is {w.Status.Replace('_', ' ')} and can't become {to.Replace('_', ' ')}.");
        Event(w.CustomerId, "withdrawal." + to, "bank-withdrawal", w.Id, new { w.Reference, from = w.Status, to, reason }, actorType);
        w.Status = to;
        w.StatusReason = reason;
        w.Version = Guid.NewGuid();
    }

    /// <summary>Holds that stop every send of the customer right now (server time).</summary>
    private async Task<List<BankSecurityHold>> CustomerHoldsAsync(Guid customerId, CancellationToken ct)
    {
        var now = Now;
        return await _db.BankSecurityHolds.Where(h => h.CustomerId == customerId && h.Scope == "customer" && h.Status == "active" &&
            h.StartsAtUtc <= now && (h.UntilUtc == null || h.UntilUtc > now)).ToListAsync(ct);
    }

    private void Hold(Guid customerId, string reason, DateTime? until, Guid? withdrawalId = null) =>
        _db.BankSecurityHolds.Add(new BankSecurityHold
        {
            CustomerId = customerId, Scope = withdrawalId is null ? "customer" : "withdrawal", WithdrawalId = withdrawalId, Reason = reason,
            StartsAtUtc = Now, UntilUtc = until
        });

    // ---------------------------------------------------------------- Second factor (TOTP)

    public async Task<BankMfaSetupDto> StartMfaAsync(string reference, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var m = await MemberAsync(reference, ct);
        var profile = await ProfileAsync(m.Customer.Id, ct);
        if (profile.MfaConfirmedAtUtc is not null)
            throw CmsException.Conflict("MFA_ACTIVE", "Your security code app is already set up. To move it to a new phone, contact support.");
        var secret = DiroTotp.NewSecret();
        profile.MfaSecretCipher = _box.Protect(secret);
        Event(m.Customer.Id, "mfa.started", "bank-customer", m.Customer.Id, null);
        return new BankMfaSetupDto(secret, DiroTotp.OtpAuthUri("Arabic Diraco", m.Customer.Reference, secret));
    }, ct);

    public async Task ConfirmMfaAsync(string reference, BankSecurityCodeInput input, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var m = await MemberAsync(reference, ct);
        var profile = await ProfileAsync(m.Customer.Id, ct);
        if (profile.MfaSecretCipher is null || profile.MfaConfirmedAtUtc is not null) throw CmsException.Conflict("MFA_STATE", "Start the set-up first.");
        var step = DiroTotp.MatchStep(_box.Unprotect(profile.MfaSecretCipher), input.Code, _clock.GetUtcNow())
            ?? throw new CmsException(403, "MFA_INVALID", "The code isn't right.");
        profile.MfaConfirmedAtUtc = Now;
        profile.MfaLastStep = step;
        Event(m.Customer.Id, "mfa.confirmed", "bank-customer", m.Customer.Id, null);
        return true;
    }, ct);

    /// <summary>A wrong, replayed or expired code: recorded in its own unit of work, since the failed one is rolled back.</summary>
    private sealed class CodeFailure : Exception
    {
        public CodeFailure(Guid challengeId, Guid customerId, string purpose, bool expired, CmsException error) : base(error.Message)
        {
            ChallengeId = challengeId;
            CustomerId = customerId;
            Purpose = purpose;
            Expired = expired;
            Error = error;
        }

        public Guid ChallengeId { get; }
        public Guid CustomerId { get; }
        public string Purpose { get; }
        public bool Expired { get; }
        public CmsException Error { get; }
    }

    /// <summary><see cref="BankLedger.AtomicAsync{T}"/> for work that checks a code: a failed code still counts.</summary>
    private async Task<T> WithCodeAsync<T>(Func<Task<T>> attempt, CancellationToken ct)
    {
        try
        {
            return await _ledger.AtomicAsync(attempt, ct);
        }
        catch (CodeFailure failure)
        {
            await _ledger.AtomicAsync(async () =>
            {
                var challenge = await _db.BankAuthenticationChallenges.FirstAsync(c => c.Id == failure.ChallengeId, ct);
                if (failure.Expired)
                {
                    if (challenge.Status == "open") challenge.Status = "expired";
                    return true;
                }
                challenge.Attempts++;
                if (challenge.Attempts >= MaxChallengeAttempts && challenge.Status == "open") challenge.Status = "failed";
                var profile = await ProfileAsync(failure.CustomerId, ct);
                if (profile.FailedMfaSinceUtc is null || profile.FailedMfaSinceUtc < Now.AddHours(-24)) { profile.FailedMfaSinceUtc = Now; profile.FailedMfaCount = 0; }
                profile.FailedMfaCount++;
                Event(failure.CustomerId, "mfa.failed", "bank-challenge", challenge.Id, new { failure.Purpose, challenge.Attempts });
                return true;
            }, ct);
            throw failure.Error;
        }
    }

    /// <summary>
    /// Checks a one-time challenge and its code: the right person, purpose and subject, open, not expired, at most five
    /// tries, and a code from a 30-second step not used before. Wrong codes count towards the risk score. Call it inside
    /// <see cref="WithCodeAsync{T}"/>.
    /// </summary>
    private async Task VerifyAsync(Member m, Guid? challengeId, string? code, string purpose, Guid? subjectId, CancellationToken ct)
    {
        var challenge = challengeId is { } id ? await _db.BankAuthenticationChallenges.FirstOrDefaultAsync(c => c.Id == id, ct) : null;
        if (challenge is null || challenge.CustomerId != m.Customer.Id || challenge.UserId != m.Membership.UserId || challenge.Purpose != purpose ||
            challenge.SubjectId != subjectId)
            throw new CmsException(403, "CHALLENGE_INVALID", "This confirmation isn't valid. Start again.");
        if (challenge.Status != "open") throw new CmsException(403, "CHALLENGE_USED", "This confirmation was already used. Ask for a new code.");
        if (challenge.ExpiresAtUtc <= Now)
            throw new CodeFailure(challenge.Id, m.Customer.Id, purpose, true, new CmsException(403, "CHALLENGE_EXPIRED", "This confirmation has expired. Ask for a new code."));
        var profile = await ProfileAsync(m.Customer.Id, ct);
        if (profile.MfaSecretCipher is null || profile.MfaConfirmedAtUtc is null)
            throw CmsException.Conflict("MFA_REQUIRED", "Set up your security code app first.");
        var step = DiroTotp.MatchStep(_box.Unprotect(profile.MfaSecretCipher), code, _clock.GetUtcNow());
        if (step is null || step <= profile.MfaLastStep)
            throw new CodeFailure(challenge.Id, m.Customer.Id, purpose, false,
                new CmsException(403, "MFA_INVALID", step is null ? "The code isn't right." : "This code was already used. Wait for the next one."));
        profile.MfaLastStep = step.Value;
        profile.Version = Guid.NewGuid();
        challenge.Status = "used";
        challenge.UsedAtUtc = Now;
    }

    private async Task<BankAuthenticationChallenge> ChallengeAsync(Member m, string purpose, Guid? subjectId, CancellationToken ct)
    {
        var policy = await PolicyAsync(ct);
        var open = await _db.BankAuthenticationChallenges.Where(c => c.CustomerId == m.Customer.Id && c.UserId == m.Membership.UserId &&
            c.Purpose == purpose && c.SubjectId == subjectId && c.Status == "open").ToListAsync(ct);
        foreach (var o in open) o.Status = "expired";
        var c = new BankAuthenticationChallenge
        {
            CustomerId = m.Customer.Id, UserId = m.Membership.UserId, Purpose = purpose, SubjectId = subjectId, IssuedAtUtc = Now,
            ExpiresAtUtc = Now.AddMinutes(Math.Clamp(policy.ChallengeMinutes, 1, 30))
        };
        _db.BankAuthenticationChallenges.Add(c);
        return c;
    }

    /// <summary>A new code request for an address, a withdrawal or an unlock (the earlier one stops working).</summary>
    public async Task<BankChallengeDto> NewChallengeAsync(string reference, string purpose, Guid? subjectId, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var m = await MemberAsync(reference, ct);
        var ok = purpose switch
        {
            BankChallengePurposes.AddressVerify => await _db.BankWithdrawalAddresses.AnyAsync(a => a.Id == subjectId && a.CustomerId == m.Customer.Id && a.Status == BankAddressStatuses.Pending, ct),
            BankChallengePurposes.WithdrawalConfirm => await _db.BankCryptoWithdrawals.AnyAsync(w => w.Id == subjectId && w.CustomerId == m.Customer.Id && w.Status == BankWithdrawalStates.VerificationPending, ct),
            BankChallengePurposes.Unlock => subjectId is null,
            _ => false
        };
        if (!ok) throw CmsException.Conflict("CHALLENGE_NOT_NEEDED", "Nothing is waiting for a code.");
        var c = await ChallengeAsync(m, purpose, subjectId, ct);
        return new BankChallengeDto(c.Id, c.Purpose, c.ExpiresAtUtc);
    }, ct);

    // ---------------------------------------------------------------- Overview, devices, lock

    public async Task<BankSecurityDto> SecurityAsync(string reference, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        await SweepCustomerAsync(m.Customer.Id, ct);
        var policy = await PolicyAsync(ct);
        var profile = await _db.BankSecurityProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.CustomerId == m.Customer.Id, ct);
        var holds = await _db.BankSecurityHolds.AsNoTracking().Where(h => h.CustomerId == m.Customer.Id && h.Status == "active")
            .OrderByDescending(h => h.StartsAtUtc).ToListAsync(ct);
        var devices = await _db.BankRegisteredDevices.AsNoTracking().Where(d => d.CustomerId == m.Customer.Id && d.Status == "active")
            .OrderByDescending(d => d.LastSeenUtc).ToListAsync(ct);
        return new BankSecurityDto(profile?.MfaConfirmedAtUtc is not null, profile?.LockedAtUtc is not null, profile?.LockReason, profile?.UnlockAtUtc,
            holds.Select(ToDto).ToList(), devices.Select(d => ToDto(d, policy)).ToList(), policy.AddressHoldMinutes, Now);
    }

    private BankHoldDto ToDto(BankSecurityHold h) => new(h.Id, h.Scope, h.WithdrawalId, h.Reason, h.StartsAtUtc, h.UntilUtc, h.Status);
    private BankDeviceDto ToDto(BankRegisteredDevice d, BankSecurityPolicy p) =>
        new(d.Id, d.Name, d.Platform, d.FirstSeenUtc, d.LastSeenUtc, d.FirstSeenUtc > Now.AddHours(-p.NewDeviceHours), d.Status);

    private static string DeviceHash(Guid customerId, string deviceId) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"diraco-device:{customerId:N}:{deviceId.Trim()}")));

    /// <summary>Registers the app on this device (or notes that it was seen again). A first sighting alerts the customer.</summary>
    public async Task<BankDeviceDto> RegisterDeviceAsync(string reference, BankDeviceInput input, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var m = await MemberAsync(reference, ct);
        var id = (input.DeviceId ?? string.Empty).Trim();
        if (id.Length is < 16 or > 200) throw CmsException.Invalid("Send the app's device id.", new { deviceId = "16 to 200 characters." });
        var policy = await PolicyAsync(ct);
        var hash = DeviceHash(m.Customer.Id, id);
        var device = await _db.BankRegisteredDevices.FirstOrDefaultAsync(d => d.CustomerId == m.Customer.Id && d.DeviceHash == hash, ct);
        if (device is null)
        {
            device = new BankRegisteredDevice
            {
                CustomerId = m.Customer.Id, UserId = m.Membership.UserId, DeviceHash = hash, Name = CmsText.Truncate((input.Name ?? "Phone").Trim(), 80),
                Platform = CmsText.Truncate((input.Platform ?? "ios").Trim(), 20), FirstSeenUtc = Now, LastSeenUtc = Now
            };
            _db.BankRegisteredDevices.Add(device);
            Event(m.Customer.Id, "device.registered", "bank-device", device.Id, new { device.Name, device.Platform });
            _engine.Notify(m.Customer.Id, m.Membership.UserId, "security.new_device", "New device",
                $"Arabic Diraco was set up on {device.Name}. If this wasn't you, lock your account in Security now.", "/security");
            if (policy.NewDeviceHoldHours > 0) Hold(m.Customer.Id, BankHoldReasons.NewDevice, Now.AddHours(policy.NewDeviceHoldHours));
        }
        else
        {
            if (device.Status != "active") throw CmsException.Forbidden("This device was removed. Contact support.");
            device.LastSeenUtc = Now;
        }
        return ToDto(device, policy);
    }, ct);

    public async Task RevokeDeviceAsync(string reference, Guid deviceId, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var m = await MemberAsync(reference, ct);
        var d = await _db.BankRegisteredDevices.FirstOrDefaultAsync(x => x.Id == deviceId && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The device");
        d.Status = "revoked";
        Event(m.Customer.Id, "device.revoked", "bank-device", d.Id, new { d.Name });
        return true;
    }, ct);

    /// <summary>Anyone on the customer can lock it at once: no code needed to make things safer.</summary>
    public async Task<BankSecurityDto> LockAsync(string reference, BankLockInput input, CancellationToken ct)
    {
        await _ledger.AtomicAsync(async () =>
        {
            var m = await MemberAsync(reference, ct);
            var profile = await ProfileAsync(m.Customer.Id, ct);
            if (profile.LockedAtUtc is not null && profile.UnlockAtUtc is null) return true;
            profile.LockedAtUtc = Now;
            profile.LockReason = CmsText.Truncate((input.Reason ?? "Locked by the customer").Trim(), 200);
            profile.UnlockAtUtc = null;
            profile.Version = Guid.NewGuid();
            foreach (var h in await _db.BankSecurityHolds.Where(h => h.CustomerId == m.Customer.Id && h.Reason == BankHoldReasons.SecurityLock && h.Status == "active").ToListAsync(ct))
                h.Status = "ended";
            Hold(m.Customer.Id, BankHoldReasons.SecurityLock, null);
            Event(m.Customer.Id, "lock.on", "bank-customer", m.Customer.Id, new { profile.LockReason });
            _engine.Notify(m.Customer.Id, null, "security.locked", "Account locked", "No crypto can leave your account until you unlock it.", "/security");
            return true;
        }, ct);
        return await SecurityAsync(reference, ct);
    }

    /// <summary>
    /// Unlocking needs the owner's (or an admin's) security code and then waits the policy's delay (24 hours by default):
    /// someone who took over the account can't switch the protection off quickly.
    /// </summary>
    public async Task<BankSecurityDto> RequestUnlockAsync(string reference, BankSecurityCodeInput input, CancellationToken ct)
    {
        await WithCodeAsync(async () =>
        {
            var m = await MemberAsync(reference, ct);
            Require(m, BankMemberRoles.CanManageMembers, "unlock the account");
            var profile = await ProfileAsync(m.Customer.Id, ct);
            if (profile.LockedAtUtc is null) throw CmsException.Conflict("NOT_LOCKED", "Your account isn't locked.");
            if (profile.UnlockAtUtc is not null) return true;
            await VerifyAsync(m, input.ChallengeId, input.Code, BankChallengePurposes.Unlock, null, ct);
            var policy = await PolicyAsync(ct);
            profile.UnlockAtUtc = Now.AddHours(Math.Max(1, policy.UnlockDelayHours));
            foreach (var h in await _db.BankSecurityHolds.Where(h => h.CustomerId == m.Customer.Id && h.Reason == BankHoldReasons.SecurityLock && h.Status == "active").ToListAsync(ct))
                h.UntilUtc = profile.UnlockAtUtc;
            Event(m.Customer.Id, "lock.unlock_requested", "bank-customer", m.Customer.Id, new { profile.UnlockAtUtc });
            _engine.Notify(m.Customer.Id, null, "security.unlock_scheduled", "Unlock scheduled",
                $"Your account unlocks at {profile.UnlockAtUtc:yyyy-MM-dd HH:mm} UTC. If you didn't ask for this, lock it again now.", "/security");
            return true;
        }, ct);
        return await SecurityAsync(reference, ct);
    }

    // ---------------------------------------------------------------- Withdrawal addresses

    public async Task<List<BankWithdrawalAddressDto>> AddressesAsync(string reference, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        await SweepCustomerAsync(m.Customer.Id, ct);
        var list = await _db.BankWithdrawalAddresses.AsNoTracking().Where(a => a.CustomerId == m.Customer.Id && a.Status != BankAddressStatuses.Removed)
            .OrderByDescending(a => a.RegisteredAtUtc).ToListAsync(ct);
        return list.Select(a => ToDto(a, null)).ToList();
    }

    private static BankWithdrawalAddressDto ToDto(BankWithdrawalAddress a, BankAuthenticationChallenge? c) =>
        new(a.Id, a.Network, a.Address, a.Label, a.Status, a.StatusReason, a.RegisteredAtUtc, a.ActivatesAtUtc, a.ActivatedAtUtc,
            a.FirstUseConfirmedAtUtc is not null, c is null ? null : new BankChallengeDto(c.Id, c.Purpose, c.ExpiresAtUtc));

    private static IEnumerable<string> BlockedList(BankSecurityPolicy p) =>
        p.BlockedAddresses.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

    public async Task<BankWithdrawalAddressDto> AddAddressAsync(string reference, BankAddressInput input, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var m = await MemberAsync(reference, ct);
        Require(m, BankMemberRoles.CanInitiate, "add withdrawal addresses");
        var network = (input.Network ?? string.Empty).Trim().ToLowerInvariant();
        var address = (input.Address ?? string.Empty).Trim();
        var errors = new CmsValidationErrors();
        if (!BankCrypto.Networks.Values.SelectMany(n => n).Contains(network)) errors.AddOnce("network", "Choose ethereum, solana or bitcoin.");
        else if (!BankCrypto.IsValidAddress(network, address))
            errors.AddOnce("address", $"This isn't a {BankCrypto.NetworkName(network)} address. An address of another network can't be used here.");
        if (errors.Count > 0) throw CmsException.Invalid("Check the address.", errors);
        var own = await _db.BankAccounts.AsNoTracking().Where(a => a.CustomerId == m.Customer.Id).Select(a => a.Id).ToListAsync(ct);
        if (own.Any(id => BankCrypto.SandboxAddress(id, network) == address))
            throw CmsException.Invalid("That is your own receive address.", new { address = "Your own address." });
        if (await _db.BankWithdrawalAddresses.AnyAsync(a => a.CustomerId == m.Customer.Id && a.Network == network && a.Address == address &&
                a.Status != BankAddressStatuses.Removed, ct))
            throw CmsException.Conflict("ADDRESS_EXISTS", "This address is already on your list.");
        var policy = await PolicyAsync(ct);
        var a = new BankWithdrawalAddress
        {
            CustomerId = m.Customer.Id, Network = network, Address = address, Label = CmsText.Truncate((input.Label ?? string.Empty).Trim(), 60),
            RegisteredAtUtc = Now, RegisteredByUserId = m.Membership.UserId, Status = BankAddressStatuses.Pending
        };
        _db.BankWithdrawalAddresses.Add(a);
        _db.BankWithdrawalAddressApprovals.Add(new BankWithdrawalAddressApproval
        {
            AddressId = a.Id, Action = "registered", FromStatus = string.Empty, ToStatus = a.Status, ActorUserId = m.Membership.UserId, AtUtc = Now
        });
        Event(m.Customer.Id, "address.registered", "bank-withdrawal-address", a.Id, new { a.Network, a.Address, a.Label });
        BankAuthenticationChallenge? challenge = null;
        if (BlockedList(policy).Contains($"{network}:{address}", StringComparer.OrdinalIgnoreCase))
        {
            a.Screening = "blocked";
            AddressChanged(a, "blocked", BankAddressStatuses.Blocked, "This address is on the scam or sanctions list.", "system");
            _db.BankFraudAlerts.Add(new BankFraudAlert
            {
                CustomerId = m.Customer.Id, AddressId = a.Id, Severity = BankRiskLevels.Critical, Type = "blocked_address",
                Summary = $"Customer tried to whitelist a blocked {network} address."
            });
        }
        else challenge = await ChallengeAsync(m, BankChallengePurposes.AddressVerify, a.Id, ct);
        _engine.Notify(m.Customer.Id, null, "security.address_added", "Withdrawal address added",
            $"A {BankCrypto.NetworkName(network)} address ({Short(address)}) was added to your whitelist. If this wasn't you, lock your account in Security now.", "/security/addresses");
        return ToDto(a, challenge);
    }, ct);

    private static string Short(string address) => address.Length <= 12 ? address : $"{address[..6]}…{address[^4..]}";

    /// <summary>The security code confirms the address; it becomes usable after the waiting time, by the server's clock.</summary>
    public async Task<BankWithdrawalAddressDto> VerifyAddressAsync(string reference, Guid id, BankSecurityCodeInput input, CancellationToken ct) => await WithCodeAsync(async () =>
    {
        var m = await MemberAsync(reference, ct);
        Require(m, BankMemberRoles.CanInitiate, "add withdrawal addresses");
        var a = await _db.BankWithdrawalAddresses.FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The address");
        if (a.Status != BankAddressStatuses.Pending) throw CmsException.Conflict("ADDRESS_STATE", "This address isn't waiting for a code.");
        await VerifyAsync(m, input.ChallengeId, input.Code, BankChallengePurposes.AddressVerify, a.Id, ct);
        var policy = await PolicyAsync(ct);
        a.VerifiedAtUtc = Now;
        a.ActivatesAtUtc = Now.AddMinutes(Math.Max(0, policy.AddressHoldMinutes));
        AddressChanged(a, "verified", BankAddressStatuses.SecurityHold, $"Usable from {a.ActivatesAtUtc:yyyy-MM-dd HH:mm} UTC.");
        return ToDto(a, null);
    }, ct);

    /// <summary>Removing makes things safer, so it needs no code; it is recorded. A changed address is a new address.</summary>
    public async Task RemoveAddressAsync(string reference, Guid id, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var m = await MemberAsync(reference, ct);
        var a = await _db.BankWithdrawalAddresses.FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The address");
        if (a.Status == BankAddressStatuses.Blocked) throw CmsException.Forbidden("A blocked address stays on record.");
        if (a.Status == BankAddressStatuses.Removed) return true;
        AddressChanged(a, "removed", BankAddressStatuses.Removed, "Removed by the customer.");
        Event(m.Customer.Id, "address.removed", "bank-withdrawal-address", a.Id, new { a.Network, a.Address });
        foreach (var w in await _db.BankCryptoWithdrawals.Where(w => w.AddressId == a.Id && w.TransferId == null).ToListAsync(ct))
            if (BankWithdrawalStates.CanCancel(w.Status)) Move(w, BankWithdrawalStates.Cancelled, "The address was removed.");
        return true;
    }, ct);

    // ---------------------------------------------------------------- Withdrawals

    public async Task<BankWithdrawalDto> CreateWithdrawalAsync(string reference, BankWithdrawalInput input, string? deviceId, CancellationToken ct)
    {
        var key = (input.IdempotencyKey ?? string.Empty).Trim();
        if (key.Length is < 8 or > 100) throw CmsException.Invalid("Send an idempotency key (8 to 100 characters) with every withdrawal.", new { idempotencyKey = "Required." });
        var hash = BankIdentifiers.RequestHash(input.AccountId, input.AddressId, input.Amount?.Trim());
        var m0 = await MemberAsync(reference, ct);
        await SweepCustomerAsync(m0.Customer.Id, ct);
        var (id, challenge) = await _ledger.AtomicAsync(async () =>
        {
            var m = await MemberAsync(reference, ct);
            var existing = await _db.BankCryptoWithdrawals.AsNoTracking().FirstOrDefaultAsync(w => w.CustomerId == m.Customer.Id && w.IdempotencyKey == key, ct);
            if (existing is not null)
            {
                if (existing.RequestHash != hash) throw CmsException.Conflict("IDEMPOTENCY_KEY_REUSED", "This idempotency key was already used for a different withdrawal.");
                return (existing.Id, (BankAuthenticationChallenge?)null);
            }
            Require(m, BankMemberRoles.CanInitiate, "send crypto");
            if (m.Customer.Status != BankCustomerStatuses.Active) throw CmsException.Conflict("CUSTOMER_NOT_ACTIVE", "Your banking isn't active.");
            var profile = await ProfileAsync(m.Customer.Id, ct);
            if (profile.LockedAtUtc is not null) throw new CmsException(423, "SECURITY_LOCK", "Your account is locked: no crypto can leave until it is unlocked.");
            if (profile.MfaConfirmedAtUtc is null) throw CmsException.Conflict("MFA_REQUIRED", "Set up your security code app before sending crypto.");
            var holds = await CustomerHoldsAsync(m.Customer.Id, ct);
            if (holds.Count > 0)
            {
                var until = holds.Any(h => h.UntilUtc is null) ? (DateTime?)null : holds.Max(h => h.UntilUtc);
                throw new CmsException(423, "SECURITY_HOLD", until is null
                    ? "Sending crypto is on hold for your safety."
                    : $"Sending crypto is on hold for your safety until {until:yyyy-MM-dd HH:mm} UTC.", new { holds = holds.Select(h => h.Reason), until });
            }
            var errors = new CmsValidationErrors();
            var account = input.AccountId is { } aid ? await _db.BankAccounts.AsNoTracking().FirstOrDefaultAsync(a => a.Id == aid && a.CustomerId == m.Customer.Id, ct) : null;
            if (account is null || !BankCrypto.IsCrypto(account.Currency)) errors.AddOnce("accountId", "Choose one of your crypto accounts.");
            var address = input.AddressId is { } adid ? await _db.BankWithdrawalAddresses.AsNoTracking().FirstOrDefaultAsync(a => a.Id == adid && a.CustomerId == m.Customer.Id, ct) : null;
            if (address is null) errors.AddOnce("addressId", "Choose an address from your whitelist.");
            if (errors.Count > 0) throw CmsException.Invalid("Check the withdrawal.", errors);
            switch (address!.Status)
            {
                case BankAddressStatuses.Pending:
                    throw CmsException.Conflict("ADDRESS_NOT_VERIFIED", "Confirm this address with your security code first.");
                case BankAddressStatuses.SecurityHold:
                    throw new CmsException(423, "ADDRESS_ON_HOLD", $"This address can be used from {address.ActivatesAtUtc:yyyy-MM-dd HH:mm} UTC.", new { address.ActivatesAtUtc });
                case BankAddressStatuses.Active:
                    break;
                default:
                    throw CmsException.Forbidden("This address can't be used.");
            }
            if (!BankCrypto.Networks[account!.Currency].Contains(address.Network))
                throw CmsException.Invalid("Wrong network.", new { addressId = $"{account.Currency} can't be sent on {BankCrypto.NetworkName(address.Network)}." });
            var amount = BankMoney.Parse(input.Amount, account.Currency, out var amountError);
            if (amount is null || amount <= 0) throw CmsException.Invalid("Check the amount.", new { amount = amountError ?? "Enter an amount above zero." });
            await CheckLimitsAsync(m.Customer.Id, account.Currency, address.Network, amount.Value, ct);
            // Checked again when the money is set aside; asked here so nobody answers questions for a send that can't happen.
            var fee = BankMoney.ToMinor(_options.CryptoNetworkFees.GetValueOrDefault(account.Currency), account.Currency);
            var balance = await _ledger.BalanceAsync(account, ct);
            if (balance.AvailableMinor < amount.Value + fee)
                throw CmsException.Conflict("INSUFFICIENT_FUNDS", "The available balance doesn't cover this withdrawal and its network fee.",
                    new { available = BankMoney.Format(balance.AvailableMinor, account.Currency), fee = BankMoney.Format(fee, account.Currency), currency = account.Currency });
            var device = deviceId is { Length: >= 16 }
                ? await _db.BankRegisteredDevices.AsNoTracking().FirstOrDefaultAsync(d => d.CustomerId == m.Customer.Id && d.DeviceHash == DeviceHash(m.Customer.Id, deviceId) && d.Status == "active", ct)
                : null;
            var w = new BankCryptoWithdrawal
            {
                Reference = BankIdentifiers.Reference("WD", 10), CustomerId = m.Customer.Id, AccountId = account.Id, AddressId = address.Id,
                Network = address.Network, Address = address.Address, Currency = account.Currency, AmountMinor = amount.Value,
                IdempotencyKey = key, RequestHash = hash, CreatedByUserId = m.Membership.UserId, DeviceId = device?.Id, OnCall = input.OnCall
            };
            _db.BankCryptoWithdrawals.Add(w);
            Event(m.Customer.Id, "withdrawal.created", "bank-withdrawal", w.Id,
                new { w.Reference, amount = BankMoney.Format(w.AmountMinor, w.Currency), w.Currency, w.Network, w.Address, w.OnCall });
            var answered = await _db.BankRecipientQuestionnaires.AnyAsync(q => q.AddressId == address.Id, ct);
            BankAuthenticationChallenge? c = null;
            if (!answered) Move(w, BankWithdrawalStates.QuestionnairePending, "Answer a few questions about the recipient.");
            else
            {
                Move(w, BankWithdrawalStates.VerificationPending, null);
                c = await ChallengeAsync(m, BankChallengePurposes.WithdrawalConfirm, w.Id, ct);
            }
            _engine.Notify(m.Customer.Id, null, "security.withdrawal_scheduled", "Withdrawal started",
                $"{BankMoney.Format(w.AmountMinor, w.Currency)} {w.Currency} to {Short(w.Address)} on {BankCrypto.NetworkName(w.Network)}.", "/security/withdrawals");
            return (w.Id, c);
        }, ct);
        return await WithdrawalAsync(reference, id, ct, challenge);
    }

    private async Task CheckLimitsAsync(Guid customerId, string currency, string network, long amount, CancellationToken ct)
    {
        var limits = await _db.BankWithdrawalLimits.AsNoTracking().Where(l => (l.CustomerId == customerId || l.CustomerId == null) && l.Currency == currency &&
            (l.Network == string.Empty || l.Network == network)).ToListAsync(ct);
        var limit = limits.OrderByDescending(l => l.CustomerId is not null).ThenByDescending(l => l.Network.Length).FirstOrDefault() ?? DefaultLimit(currency);
        if (amount > limit.PerTransactionMinor)
            throw CmsException.Invalid("Above your limit.", new { amount = $"At most {BankMoney.Format(limit.PerTransactionMinor, currency)} {currency} per withdrawal." });
        var now = Now;
        var live = _db.BankCryptoWithdrawals.AsNoTracking().Where(w => w.CustomerId == customerId && w.Currency == currency &&
            w.Status != BankWithdrawalStates.Cancelled && w.Status != BankWithdrawalStates.Rejected);
        var day = await live.Where(w => w.CreatedAtUtc >= now.AddHours(-24)).SumAsync(w => (long?)w.AmountMinor, ct) ?? 0;
        if (day + amount > limit.DailyMinor)
            throw CmsException.Invalid("Above your daily limit.", new { amount = $"At most {BankMoney.Format(limit.DailyMinor, currency)} {currency} in 24 hours." });
        var month = await live.Where(w => w.CreatedAtUtc >= now.AddDays(-30)).SumAsync(w => (long?)w.AmountMinor, ct) ?? 0;
        if (month + amount > limit.MonthlyMinor)
            throw CmsException.Invalid("Above your monthly limit.", new { amount = $"At most {BankMoney.Format(limit.MonthlyMinor, currency)} {currency} in 30 days." });
    }

    private static BankWithdrawalLimit DefaultLimit(string currency) => currency switch
    {
        "BTC" => new() { Currency = currency, PerTransactionMinor = BankMoney.ToMinor(0.5m, "BTC"), DailyMinor = BankMoney.ToMinor(1m, "BTC"), MonthlyMinor = BankMoney.ToMinor(5m, "BTC") },
        "ETH" => new() { Currency = currency, PerTransactionMinor = BankMoney.ToMinor(5m, "ETH"), DailyMinor = BankMoney.ToMinor(10m, "ETH"), MonthlyMinor = BankMoney.ToMinor(50m, "ETH") },
        _ => new() { Currency = currency, PerTransactionMinor = BankMoney.ToMinor(10_000m, currency), DailyMinor = BankMoney.ToMinor(20_000m, currency), MonthlyMinor = BankMoney.ToMinor(100_000m, currency) },
    };

    public async Task<BankWithdrawalDto> SubmitQuestionnaireAsync(string reference, Guid id, BankQuestionnaireAnswers answers, CancellationToken ct)
    {
        BankQuestionnaireResultDto? result = null;
        var challenge = await _ledger.AtomicAsync(async () =>
        {
            var m = await MemberAsync(reference, ct);
            var w = await _db.BankCryptoWithdrawals.FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The withdrawal");
            if (w.CreatedByUserId != m.Membership.UserId) throw CmsException.Forbidden("The person who started the withdrawal answers the questions.");
            if (w.Status != BankWithdrawalStates.QuestionnairePending) throw CmsException.Conflict("WITHDRAWAL_STATE", "The questions were already answered.");
            var problems = answers.Problems();
            if (problems.Count > 0) throw CmsException.Invalid("Answer every question.", problems);
            var flags = answers.Flags();
            var warning = BankQuestionnaireAnswers.NeedsWarning(flags);
            var q = new BankRecipientQuestionnaire
            {
                CustomerId = m.Customer.Id, AddressId = w.AddressId, WithdrawalId = w.Id, AnswersJson = JsonSerializer.Serialize(answers),
                Flags = string.Join(',', flags), WarningShown = warning, AnsweredByUserId = m.Membership.UserId, AnsweredAtUtc = Now
            };
            _db.BankRecipientQuestionnaires.Add(q);
            w.QuestionnaireId = q.Id;
            Event(m.Customer.Id, "questionnaire.answered", "bank-withdrawal", w.Id, new { w.Reference, flags, warning });
            Move(w, BankWithdrawalStates.VerificationPending, warning ? "Read the warning before you confirm." : null);
            result = new BankQuestionnaireResultDto(flags, warning, warning ? BankFraudWarning.Text : null);
            return await ChallengeAsync(m, BankChallengePurposes.WithdrawalConfirm, w.Id, ct);
        }, ct);
        var dto = await WithdrawalAsync(reference, id, ct, challenge);
        return dto with { Questionnaire = result };
    }

    /// <summary>
    /// The customer confirms with the destination typed again and a security code. The risk score then decides:
    /// low → approved (or held while a hold runs); medium → only with <c>acceptRisk</c> after seeing why; high → risk review;
    /// critical → rejected and escalated.
    /// </summary>
    public async Task<BankWithdrawalDto> ConfirmWithdrawalAsync(string reference, Guid id, BankWithdrawalConfirmInput input, CancellationToken ct)
    {
        var m0 = await MemberAsync(reference, ct);
        await SweepCustomerAsync(m0.Customer.Id, ct);
        await WithCodeAsync(async () =>
        {
            var m = await MemberAsync(reference, ct, track: true);
            var w = await _db.BankCryptoWithdrawals.FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The withdrawal");
            if (w.CreatedByUserId != m.Membership.UserId) throw CmsException.Forbidden("The person who started the withdrawal confirms it.");
            if (w.Status != BankWithdrawalStates.VerificationPending) throw CmsException.Conflict("WITHDRAWAL_STATE", $"This withdrawal is {w.Status.Replace('_', ' ')}.");
            if (!string.Equals((input.ConfirmAddress ?? string.Empty).Trim(), w.Address, StringComparison.Ordinal))
                throw CmsException.Invalid("The address doesn't match.", new { confirmAddress = "Type or paste the whole destination address again; it must match exactly." });
            var profile = await ProfileAsync(m.Customer.Id, ct);
            if (profile.LockedAtUtc is not null) throw new CmsException(423, "SECURITY_LOCK", "Your account is locked: no crypto can leave until it is unlocked.");
            var policy = await PolicyAsync(ct);
            var (score, factors) = await ScoreAsync(w, policy, ct);
            var level = BankRiskLevels.For(score, policy.MediumRiskFrom, policy.HighRiskFrom, policy.CriticalRiskFrom);
            if (level == BankRiskLevels.Medium && !input.AcceptRisk)
                throw new CmsException(409, "RISK_CONFIRMATION_REQUIRED",
                    "Please read why this withdrawal needs extra care, then confirm again if you still want to send it.",
                    new { score, level, factors, warning = BankFraudWarning.Text });
            await VerifyAsync(m, input.ChallengeId, input.Code, BankChallengePurposes.WithdrawalConfirm, w.Id, ct);
            Assess(w, score, level, factors, policy, "confirm");
            var address = await _db.BankWithdrawalAddresses.FirstAsync(a => a.Id == w.AddressId, ct);
            address.FirstUseConfirmedAtUtc ??= Now;
            await DecideAsync(w, m.Customer, level, policy, "customer", ct);
            return true;
        }, ct);
        return await WithdrawalAsync(reference, id, ct);
    }

    private void Assess(BankCryptoWithdrawal w, int score, string level, List<BankRiskFactor> factors, BankSecurityPolicy policy, string stage)
    {
        w.RiskScore = score;
        w.RiskLevel = level;
        _db.BankTransactionRiskAssessments.Add(new BankTransactionRiskAssessment
        {
            CustomerId = w.CustomerId, WithdrawalId = w.Id, Score = score, Level = level, FactorsJson = JsonSerializer.Serialize(factors),
            PolicyVersion = policy.Version, Stage = stage, AtUtc = Now
        });
    }

    /// <summary>What the score means for a withdrawal that passed the customer's checks.</summary>
    private async Task DecideAsync(BankCryptoWithdrawal w, BankCustomer customer, string level, BankSecurityPolicy policy, string actorType, CancellationToken ct)
    {
        switch (level)
        {
            case BankRiskLevels.Critical:
                Move(w, BankWithdrawalStates.Rejected, "Stopped for your safety: this looks like fraud. Our security team will contact you in the app.", actorType);
                Alert(w, BankRiskLevels.Critical, "withdrawal_blocked", $"Critical risk ({w.RiskScore}) withdrawal {w.Reference} was stopped.");
                _engine.Notify(w.CustomerId, null, "security.withdrawal_blocked", "Withdrawal stopped",
                    $"We stopped {w.Reference} for your safety. Nobody from Arabic Diraco will ever call you to move crypto.", "/security/withdrawals");
                return;
            case BankRiskLevels.High:
                Move(w, BankWithdrawalStates.RiskReview, "Our security team checks this withdrawal before it can leave.", actorType);
                Hold(w.CustomerId, BankHoldReasons.RiskReview, null, w.Id);
                Alert(w, BankRiskLevels.High, "withdrawal_review", $"High risk ({w.RiskScore}) withdrawal {w.Reference} waits for review.");
                _engine.Notify(w.CustomerId, null, "security.withdrawal_review", "Withdrawal on hold",
                    $"{w.Reference} waits for a security check. You can cancel it at any time before it is sent.", "/security/withdrawals");
                return;
        }
        var holds = await CustomerHoldsAsync(w.CustomerId, ct);
        if (holds.Count > 0)
        {
            w.HoldUntilUtc = holds.Any(h => h.UntilUtc is null) ? null : holds.Max(h => h.UntilUtc);
            Move(w, BankWithdrawalStates.SecurityHold, "On hold for your safety; it is checked again before it leaves.", actorType);
            return;
        }
        await ApproveAndBookAsync(w, customer, actorType, ct);
    }

    private async Task ApproveAndBookAsync(BankCryptoWithdrawal w, BankCustomer customer, string actorType, CancellationToken ct)
    {
        w.ApprovedAtUtc = Now;
        Move(w, BankWithdrawalStates.Approved, null, actorType);
        foreach (var h in await _db.BankSecurityHolds.Where(h => h.WithdrawalId == w.Id && h.Status == "active").ToListAsync(ct)) h.Status = "released";
        var trackedCustomer = await _db.BankCustomers.FirstAsync(c => c.Id == customer.Id, ct);
        var transfer = await _banking.PostApprovedWithdrawalAsync(w, trackedCustomer, actorType, ct);
        w.TransferId = transfer.Id;
        _engine.Notify(w.CustomerId, null, "security.withdrawal_approved", "Withdrawal approved",
            $"{BankMoney.Format(w.AmountMinor, w.Currency)} {w.Currency} to {Short(w.Address)} is being sent.", "/security/withdrawals");
        SyncWithTransfer(w, transfer.Status, actorType);
    }

    /// <summary>Books a withdrawal the security team released after review (two people). A running customer hold still wins.</summary>
    internal async Task ReleaseReviewedAsync(BankCryptoWithdrawal w, CancellationToken ct)
    {
        if ((await CustomerHoldsAsync(w.CustomerId, ct)).Count > 0)
            throw new CmsException(423, "SECURITY_HOLD", "The customer's account is on a security hold; release it after the hold ends.");
        var customer = await _db.BankCustomers.FirstAsync(c => c.Id == w.CustomerId, ct);
        await ApproveAndBookAsync(w, customer, "staff", ct);
    }

    /// <summary>The withdrawal follows its transfer: on the network, confirmed, or refused by the bank side.</summary>
    private void SyncWithTransfer(BankCryptoWithdrawal w, string transferStatus, string actorType = "system")
    {
        if (transferStatus is BankTransferStates.Processing or BankTransferStates.Completed && w.Status == BankWithdrawalStates.Approved)
            Move(w, BankWithdrawalStates.Broadcast, null, actorType);
        if (transferStatus == BankTransferStates.Completed && w.Status == BankWithdrawalStates.Broadcast)
            Move(w, BankWithdrawalStates.Confirmed, null, actorType);
        if (transferStatus is BankTransferStates.Rejected or BankTransferStates.Failed or BankTransferStates.Cancelled &&
            w.Status is BankWithdrawalStates.Approved or BankWithdrawalStates.Broadcast)
        {
            if (w.Status == BankWithdrawalStates.Approved) Move(w, BankWithdrawalStates.Cancelled, "The payment was refused or cancelled.", actorType);
            else Move(w, BankWithdrawalStates.Rejected, "The network transfer failed; the money was returned.", actorType);
        }
    }

    private void Alert(BankCryptoWithdrawal w, string severity, string type, string summary) =>
        _db.BankFraudAlerts.Add(new BankFraudAlert { CustomerId = w.CustomerId, WithdrawalId = w.Id, AddressId = w.AddressId, Severity = severity, Type = type, Summary = summary });

    private async Task<(int, List<BankRiskFactor>)> ScoreAsync(BankCryptoWithdrawal w, BankSecurityPolicy policy, CancellationToken ct)
    {
        var now = Now;
        var profile = await _db.BankSecurityProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.CustomerId == w.CustomerId, ct);
        var device = w.DeviceId is { } did ? await _db.BankRegisteredDevices.AsNoTracking().FirstOrDefaultAsync(d => d.Id == did, ct) : null;
        var earlier = await _db.BankCryptoWithdrawals.AsNoTracking().Where(x => x.CustomerId == w.CustomerId && x.Id != w.Id && x.Currency == w.Currency &&
            (x.Status == BankWithdrawalStates.Confirmed || x.Status == BankWithdrawalStates.Broadcast) && x.CreatedAtUtc >= now.AddDays(-90))
            .Select(x => new { x.AmountMinor, x.AddressId, x.CreatedAtUtc }).ToListAsync(ct);
        var recent = await _db.BankCryptoWithdrawals.AsNoTracking().CountAsync(x => x.CustomerId == w.CustomerId && x.Id != w.Id && x.CreatedAtUtc >= now.AddHours(-24), ct);
        var unusual = earlier.Count >= 3 ? w.AmountMinor > 3 * earlier.Average(x => (double)x.AmountMinor) : false;
        var address = await _db.BankWithdrawalAddresses.AsNoTracking().FirstAsync(a => a.Id == w.AddressId, ct);
        var flags = w.QuestionnaireId is { } qid
            ? (await _db.BankRecipientQuestionnaires.AsNoTracking().Where(q => q.Id == qid).Select(q => q.Flags).FirstAsync(ct)).Split(',', StringSplitOptions.RemoveEmptyEntries)
            : (await _db.BankRecipientQuestionnaires.AsNoTracking().Where(q => q.AddressId == w.AddressId).OrderByDescending(q => q.AnsweredAtUtc).Select(q => q.Flags).FirstOrDefaultAsync(ct) ?? string.Empty)
                .Split(',', StringSplitOptions.RemoveEmptyEntries);
        var blocked = BlockedList(policy).Contains($"{w.Network}:{w.Address}", StringComparer.OrdinalIgnoreCase);
        var input = new BankRiskInput(
            FirstSendToAddress: !earlier.Any(x => x.AddressId == w.AddressId),
            NewDevice: device is not null && device.FirstSeenUtc > now.AddHours(-policy.NewDeviceHours),
            UnknownDevice: device is null,
            RecentCredentialChange: profile?.CredentialChangedAtUtc > now.AddHours(-72),
            RecentContactChange: profile?.ContactChangedAtUtc > now.AddHours(-72),
            FailedMfaLast24h: profile?.FailedMfaSinceUtc > now.AddHours(-24) ? profile.FailedMfaCount : 0,
            UnusualAmount: unusual,
            WithdrawalsLast24h: recent,
            OnCall: w.OnCall,
            AddressScreening: blocked ? "blocked" : address.Screening,
            QuestionnaireFlags: flags);
        return BankRiskEngine.Score(input, BankRiskEngine.Weights(policy.WeightsJson));
    }

    public async Task<BankWithdrawalDto> CancelWithdrawalAsync(string reference, Guid id, CancellationToken ct)
    {
        await _ledger.AtomicAsync(async () =>
        {
            var m = await MemberAsync(reference, ct);
            var w = await _db.BankCryptoWithdrawals.FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The withdrawal");
            if (w.TransferId is not null || !BankWithdrawalStates.CanCancel(w.Status))
                throw CmsException.Conflict("TOO_LATE", "This withdrawal has already been sent to the network.");
            Move(w, BankWithdrawalStates.Cancelled, "Cancelled by you.");
            foreach (var h in await _db.BankSecurityHolds.Where(h => h.WithdrawalId == w.Id && h.Status == "active").ToListAsync(ct)) h.Status = "ended";
            foreach (var a in await _db.BankFraudAlerts.Where(a => a.WithdrawalId == w.Id && a.Status != "closed").ToListAsync(ct))
            {
                a.Status = "closed";
                a.Resolution = "The customer cancelled the withdrawal.";
                a.ClosedAtUtc = Now;
            }
            return true;
        }, ct);
        return await WithdrawalAsync(reference, id, ct);
    }

    public async Task<List<BankWithdrawalDto>> WithdrawalsAsync(string reference, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        await SweepCustomerAsync(m.Customer.Id, ct);
        var ids = await _db.BankCryptoWithdrawals.AsNoTracking().Where(w => w.CustomerId == m.Customer.Id).OrderByDescending(w => w.CreatedAtUtc)
            .Take(100).Select(w => w.Id).ToListAsync(ct);
        var list = new List<BankWithdrawalDto>();
        foreach (var id in ids) list.Add(await ToDtoAsync(await _db.BankCryptoWithdrawals.AsNoTracking().FirstAsync(w => w.Id == id, ct), null, ct));
        return list;
    }

    public async Task<BankWithdrawalDto> WithdrawalAsync(string reference, Guid id, CancellationToken ct, BankAuthenticationChallenge? challenge = null)
    {
        var m = await MemberAsync(reference, ct);
        await SweepCustomerAsync(m.Customer.Id, ct);
        var w = await _db.BankCryptoWithdrawals.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id, ct)
            ?? throw CmsException.NotFound("The withdrawal");
        return await ToDtoAsync(w, challenge, ct);
    }

    private async Task<BankWithdrawalDto> ToDtoAsync(BankCryptoWithdrawal w, BankAuthenticationChallenge? challenge, CancellationToken ct)
    {
        var factors = new List<BankRiskFactor>();
        var last = await _db.BankTransactionRiskAssessments.AsNoTracking().Where(a => a.WithdrawalId == w.Id).OrderByDescending(a => a.AtUtc)
            .Select(a => a.FactorsJson).FirstOrDefaultAsync(ct);
        if (last is not null) factors = JsonSerializer.Deserialize<List<BankRiskFactor>>(last) ?? new();
        return new BankWithdrawalDto(w.Id, w.Reference, w.AccountId, w.AddressId, w.Network, w.Address, BankMoney.Format(w.AmountMinor, w.Currency), w.Currency,
            w.Status, w.StatusReason, w.RiskScore, w.RiskLevel, factors, w.Status == BankWithdrawalStates.QuestionnairePending,
            challenge is null ? null : new BankChallengeDto(challenge.Id, challenge.Purpose, challenge.ExpiresAtUtc), null, w.HoldUntilUtc, w.TransferId,
            w.TransferId is null && BankWithdrawalStates.CanCancel(w.Status), w.CreatedAtUtc, Now);
    }

    // ---------------------------------------------------------------- Time-based changes (server clock)

    /// <summary>
    /// Applies what the clock decides for one customer: addresses whose waiting time passed become active (and the
    /// customer is told), ended holds close, a scheduled unlock happens, held withdrawals are scored again and then
    /// approved or sent to review, and booked withdrawals follow their transfer. Runs on reads and from the worker.
    /// </summary>
    public async Task SweepCustomerAsync(Guid customerId, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var now = Now;
        foreach (var a in await _db.BankWithdrawalAddresses.Where(a => a.CustomerId == customerId && a.Status == BankAddressStatuses.SecurityHold &&
                     a.ActivatesAtUtc != null && a.ActivatesAtUtc <= now).ToListAsync(ct))
        {
            if (a.Screening != "clear") continue;
            a.ActivatedAtUtc = now;
            AddressChanged(a, "activated", BankAddressStatuses.Active, null, "system");
            Event(customerId, "address.activated", "bank-withdrawal-address", a.Id, new { a.Network, a.Address }, "system");
            _engine.Notify(customerId, null, "security.address_active", "Withdrawal address active",
                $"{Short(a.Address)} on {BankCrypto.NetworkName(a.Network)} can now receive your withdrawals.", "/security/addresses");
        }
        foreach (var h in await _db.BankSecurityHolds.Where(h => h.CustomerId == customerId && h.Status == "active" && h.UntilUtc != null && h.UntilUtc <= now).ToListAsync(ct))
            h.Status = "ended";
        var profile = await _db.BankSecurityProfiles.FirstOrDefaultAsync(p => p.CustomerId == customerId, ct);
        if (profile?.UnlockAtUtc is { } unlockAt && unlockAt <= now)
        {
            profile.LockedAtUtc = null;
            profile.LockReason = null;
            profile.UnlockAtUtc = null;
            Event(customerId, "lock.off", "bank-customer", customerId, null, "system");
            _engine.Notify(customerId, null, "security.unlocked", "Account unlocked", "Crypto withdrawals are possible again.", "/security");
        }
        var held = await _db.BankCryptoWithdrawals.Where(w => w.CustomerId == customerId && w.Status == BankWithdrawalStates.SecurityHold).ToListAsync(ct);
        if (held.Count > 0 && profile?.LockedAtUtc is null && (await CustomerHoldsAsync(customerId, ct)).Count == 0)
        {
            var policy = await PolicyAsync(ct);
            var customer = await _db.BankCustomers.FirstAsync(c => c.Id == customerId, ct);
            foreach (var w in held)
            {
                var (score, factors) = await ScoreAsync(w, policy, ct);
                var level = BankRiskLevels.For(score, policy.MediumRiskFrom, policy.HighRiskFrom, policy.CriticalRiskFrom);
                Assess(w, score, level, factors, policy, "release");
                if (level is BankRiskLevels.High or BankRiskLevels.Critical)
                {
                    // Never released by the clock when the risk went up meanwhile.
                    Move(w, BankWithdrawalStates.RiskReview, "The risk changed during the hold: our security team checks it first.", "system");
                    Alert(w, level, "hold_risk_changed", $"Withdrawal {w.Reference} scored {score} when its hold ended.");
                }
                else await ApproveAndBookAsync(w, customer, "system", ct);
            }
        }
        foreach (var w in await _db.BankCryptoWithdrawals.Where(w => w.CustomerId == customerId && w.TransferId != null &&
                     (w.Status == BankWithdrawalStates.Approved || w.Status == BankWithdrawalStates.Broadcast)).ToListAsync(ct))
        {
            var status = await _db.BankTransfers.AsNoTracking().Where(t => t.Id == w.TransferId).Select(t => t.Status).FirstAsync(ct);
            SyncWithTransfer(w, status);
        }
        return true;
    }, ct);

    /// <summary>The worker's pass over every customer with something time-based waiting.</summary>
    public async Task<int> SweepAllAsync(CancellationToken ct)
    {
        var now = Now;
        var ids = await _db.BankWithdrawalAddresses.AsNoTracking().Where(a => a.Status == BankAddressStatuses.SecurityHold && a.ActivatesAtUtc <= now).Select(a => a.CustomerId)
            .Concat(_db.BankSecurityHolds.AsNoTracking().Where(h => h.Status == "active" && h.UntilUtc <= now).Select(h => h.CustomerId))
            .Concat(_db.BankSecurityProfiles.AsNoTracking().Where(p => p.UnlockAtUtc <= now).Select(p => p.CustomerId))
            .Concat(_db.BankCryptoWithdrawals.AsNoTracking().Where(w => w.Status == BankWithdrawalStates.SecurityHold ||
                (w.TransferId != null && (w.Status == BankWithdrawalStates.Approved || w.Status == BankWithdrawalStates.Broadcast))).Select(w => w.CustomerId))
            .Distinct().Take(500).ToListAsync(ct);
        foreach (var id in ids) await SweepCustomerAsync(id, ct);
        return ids.Count;
    }

    // ---------------------------------------------------------------- Identity events (signed webhook)

    /// <summary>
    /// The sign-in service reports password, recovery, email and phone changes and new-device sign-ins, signed with
    /// HMAC-SHA256 over "{timestamp}.{body}" (header <c>Diraco-Signature: t=…,v1=…</c>, five minutes' tolerance). Each event
    /// id is used once. Every customer the user belongs to gets the policy's hold.
    /// </summary>
    public async Task<int> IdentityEventAsync(string body, string? signature, CancellationToken ct)
    {
        var secret = _options.IdentityEventsSecret;
        if (string.IsNullOrWhiteSpace(secret) || !DiroSignatures.Verify(secret, body, signature, _clock.GetUtcNow()))
            throw new CmsException(401, "SIGNATURE_INVALID", "The signature isn't valid.");
        var input = JsonSerializer.Deserialize<BankIdentityEventInput>(body, new JsonSerializerOptions(JsonSerializerDefaults.Web)) ?? new();
        var type = (input.Type ?? string.Empty).Trim();
        var eventId = (input.EventId ?? string.Empty).Trim();
        if (eventId.Length is < 8 or > 100 || input.UserId is null ||
            type is not ("password_changed" or "recovery_changed" or "email_changed" or "phone_changed" or "new_device_login"))
            throw CmsException.Invalid("Unknown event.", new { type = "Unknown or missing." });
        return await _ledger.AtomicAsync(async () =>
        {
            if (await _db.BankSecurityEvents.AnyAsync(e => e.ExternalId == eventId, ct)) return 0;
            var policy = await PolicyAsync(ct);
            var customers = await _db.BankCustomerMembers.AsNoTracking().Where(m => m.UserId == input.UserId && m.Status == "active").Select(m => m.CustomerId).ToListAsync(ct);
            _db.BankSecurityEvents.Add(new BankSecurityEvent
            {
                Type = "identity." + type, ActorType = "identity-service", ActorUserId = input.UserId, SubjectType = "user", SubjectId = input.UserId,
                DataJson = JsonSerializer.Serialize(new { type, customers = customers.Count }), AtUtc = Now, ExternalId = eventId
            });
            foreach (var customerId in customers)
            {
                var profile = await ProfileAsync(customerId, ct);
                switch (type)
                {
                    case "password_changed" or "recovery_changed":
                        profile.CredentialChangedAtUtc = Now;
                        Hold(customerId, BankHoldReasons.CredentialChange, Now.AddHours(policy.CredentialChangeHoldHours));
                        _engine.Notify(customerId, null, "security.credentials_changed", "Password or recovery changed",
                            $"For your safety, crypto can't leave for {policy.CredentialChangeHoldHours} hours. If this wasn't you, lock your account now.", "/security");
                        break;
                    case "email_changed" or "phone_changed":
                        profile.ContactChangedAtUtc = Now;
                        Hold(customerId, BankHoldReasons.ContactChange, Now.AddHours(policy.ContactChangeHoldHours));
                        _engine.Notify(customerId, null, "security.contact_changed", "Email or phone changed",
                            $"For your safety, crypto can't leave for {policy.ContactChangeHoldHours} hours. If this wasn't you, lock your account now.", "/security");
                        break;
                    default:
                        _engine.Notify(customerId, null, "security.new_login", "New sign-in",
                            "Someone signed in to your account on a new device. If this wasn't you, lock your account now.", "/security");
                        break;
                }
                Event(customerId, "identity." + type, "bank-customer", customerId, null, "identity-service", input.UserId);
            }
            return customers.Count;
        }, ct);
    }
}
