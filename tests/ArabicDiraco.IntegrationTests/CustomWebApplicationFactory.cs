using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ArabicDiraco.Infrastructure.Persistence;

namespace ArabicDiraco.IntegrationTests;

public class CustomWebApplicationFactory : WebApplicationFactory<Program>
{
    private readonly string _dbName = $"ARABICDIRACO_TestDb_{Guid.NewGuid():N}";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.ConfigureAppConfiguration((context, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] = $"InMemory:{_dbName}",
                ["ConnectionStrings:Redis"] = "none",
                ["Jwt:Secret"] = "ARABICDIRACO_Production_Super_Secure_Secret_Key_At_Least_32_Bytes_Long_2025!",
                ["Jwt:Issuer"] = "https://diraco.com",
                ["Jwt:Audience"] = "https://diraco.com",
                ["Jwt:AccessTokenMinutes"] = "15"
            });
        });

        builder.ConfigureServices(services =>
        {
            var descriptor = services.SingleOrDefault(d => d.ServiceType == typeof(DbContextOptions<ArabicDiracoDbContext>));
            if (descriptor != null)
                services.Remove(descriptor);

            services.AddDbContext<ArabicDiracoDbContext>(options =>
                options.UseInMemoryDatabase(_dbName));
        });

        builder.UseEnvironment("Testing");
    }
}
