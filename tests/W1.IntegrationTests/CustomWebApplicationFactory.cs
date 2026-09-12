using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using W1.Infrastructure.Persistence;

namespace W1.IntegrationTests;

public class CustomWebApplicationFactory : WebApplicationFactory<Program>
{
    private readonly string _dbName = $"W1_TestDb_{Guid.NewGuid():N}";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.ConfigureAppConfiguration((context, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] = $"InMemory:{_dbName}",
                ["ConnectionStrings:Redis"] = "none",
                ["Jwt:Secret"] = "W1_Production_Super_Secure_Secret_Key_At_Least_32_Bytes_Long_2025!",
                ["Jwt:Issuer"] = "https://w1.com",
                ["Jwt:Audience"] = "https://w1.com",
                ["Jwt:AccessTokenMinutes"] = "15"
            });
        });

        builder.ConfigureServices(services =>
        {
            var descriptor = services.SingleOrDefault(d => d.ServiceType == typeof(DbContextOptions<W1DbContext>));
            if (descriptor != null)
                services.Remove(descriptor);

            services.AddDbContext<W1DbContext>(options =>
                options.UseInMemoryDatabase(_dbName));
        });

        builder.UseEnvironment("Testing");
    }
}
