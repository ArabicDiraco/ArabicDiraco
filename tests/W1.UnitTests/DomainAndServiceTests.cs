using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Moq;
using W1.Application.DTOs;
using W1.Application.Interfaces;
using W1.Application.Services;
using W1.Domain.Entities;
using W1.Domain.Enums;
using W1.Infrastructure.Persistence;
using Xunit;

namespace W1.UnitTests;

public class DomainAndServiceTests
{
    [Fact]
    public async Task BookService_ShouldTrackReadingProgressAndMarkComplete()
    {
        var options = new DbContextOptionsBuilder<W1DbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        using var db = new W1DbContext(options);
        var user = new User { Id = Guid.NewGuid(), Email = "reader@w1.com", Username = "reader", DisplayName = "Reader", PasswordHash = "hash" };
        var book = new Book { Id = Guid.NewGuid(), Title = "Digital Frontiers", Slug = "digital-frontiers", Description = "Desc", AuthorNames = "Author" };
        var chapter = new BookChapter { Id = Guid.NewGuid(), BookId = book.Id, ChapterNumber = 1, Title = "Chapter 1", Content = "Text" };

        db.Users.Add(user);
        db.Books.Add(book);
        db.BookChapters.Add(chapter);
        await db.SaveChangesAsync();

        var currentUserMock = new Mock<ICurrentUserService>();
        currentUserMock.Setup(c => c.UserId).Returns(user.Id);
        currentUserMock.Setup(c => c.IsAuthenticated).Returns(true);

        var auditMock = new Mock<IAuditService>();
        var bookService = new BookService(db, currentUserMock.Object, auditMock.Object);

        // Progress update 1: 50%
        var update1 = new UpdateReadingProgressRequest(chapter.Id, "pos_50", 50.0m);
        var res1 = await bookService.UpdateReadingProgressAsync(book.Id, update1);
        res1.IsSuccess.Should().BeTrue();
        res1.Value.Percentage.Should().Be(50.0m);
        res1.Value.FinishedAtUtc.Should().BeNull();

        // Progress update 2: 100% (Complete)
        var update2 = new UpdateReadingProgressRequest(chapter.Id, "pos_100", 100.0m);
        var res2 = await bookService.UpdateReadingProgressAsync(book.Id, update2);
        res2.IsSuccess.Should().BeTrue();
        res2.Value.Percentage.Should().Be(100.0m);
        res2.Value.FinishedAtUtc.Should().NotBeNull();
    }

    [Fact]
    public async Task NewsService_ShouldEnforceEditorialWorkflow()
    {
        var options = new DbContextOptionsBuilder<W1DbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        using var db = new W1DbContext(options);
        var author = new User { Id = Guid.NewGuid(), Email = "user@w1.com", Username = "author", DisplayName = "Author", Role = UserRole.User, PasswordHash = "hash" };
        var editor = new User { Id = Guid.NewGuid(), Email = "editor@w1.com", Username = "editor", DisplayName = "Editor", Role = UserRole.Editor, PasswordHash = "hash" };

        db.Users.AddRange(author, editor);
        await db.SaveChangesAsync();

        var currentUserMock = new Mock<ICurrentUserService>();
        currentUserMock.Setup(c => c.UserId).Returns(author.Id);
        currentUserMock.Setup(c => c.Role).Returns(UserRole.User);
        currentUserMock.Setup(c => c.IsInRole(UserRole.Editor)).Returns(false);
        currentUserMock.Setup(c => c.IsInRole(UserRole.Admin)).Returns(false);
        currentUserMock.Setup(c => c.IsInRole(UserRole.SuperAdmin)).Returns(false);

        var auditMock = new Mock<IAuditService>();
        var notifMock = new Mock<INotificationService>();

        var newsService = new NewsService(db, currentUserMock.Object, auditMock.Object, notifMock.Object);

        // User submission creates article in 'Submitted' state
        var req = new CreateArticleRequest("Community Opinion", "Summary", "Full body content", null, null, null, false, false, false, null, null, null);
        var createRes = await newsService.CreateArticleAsync(req);

        createRes.IsSuccess.Should().BeTrue();
        createRes.Value.Status.Should().Be(ContentPublishStatus.Submitted);

        // Editor reviews and approves the article
        currentUserMock.Setup(c => c.UserId).Returns(editor.Id);
        currentUserMock.Setup(c => c.Role).Returns(UserRole.Editor);
        currentUserMock.Setup(c => c.IsInRole(UserRole.Editor)).Returns(true);

        var reviewReq = new ReviewArticleRequest(ContentPublishStatus.Published, "Approved for front page.");
        var reviewRes = await newsService.ReviewArticleAsync(createRes.Value.Id, reviewReq);

        reviewRes.IsSuccess.Should().BeTrue();
        reviewRes.Value.Status.Should().Be(ContentPublishStatus.Published);
        reviewRes.Value.PublishedAtUtc.Should().NotBeNull();
    }
}
