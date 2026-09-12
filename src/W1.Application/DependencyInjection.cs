using FluentValidation;
using Microsoft.Extensions.DependencyInjection;
using W1.Application.Services;
using W1.Application.Validators;

namespace W1.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddValidatorsFromAssemblyContaining<RegisterRequestValidator>();

        services.AddScoped<AuthService>();
        services.AddScoped<NewsService>();
        services.AddScoped<PodcastService>();
        services.AddScoped<AudioService>();
        services.AddScoped<RadioService>();
        services.AddScoped<BookService>();
        services.AddScoped<PlaylistAndCollectionService>();
        services.AddScoped<SocialService>();
        services.AddScoped<ModerationService>();
        services.AddScoped<AdminService>();
        services.AddScoped<AnalyticsService>();
        services.AddScoped<CreatorService>();
        services.AddScoped<MediaService>();

        return services;
    }
}
