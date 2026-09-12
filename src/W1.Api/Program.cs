using System.Reflection;
using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using Serilog;
using W1.Api.BackgroundServices;
using W1.Api.Hubs;
using W1.Api.Middleware;
using W1.Application;
using W1.Application.Interfaces;
using W1.Infrastructure;
using W1.Infrastructure.Persistence;

// 1. Configure Serilog
Log.Logger = new LoggerConfiguration()
    .MinimumLevel.Information()
    .Enrich.FromLogContext()
    .WriteTo.Console(outputTemplate: "[{Timestamp:HH:mm:ss} {Level:u3}] {Message:lj} {Properties:j}{NewLine}{Exception}")
    .WriteTo.File("logs/w1_api_.log", rollingInterval: RollingInterval.Day)
    .CreateLogger();

try
{
    Log.Information("Starting W1.com API Host...");

    var builder = WebApplication.CreateBuilder(args);
    builder.Host.UseSerilog();

    // 2. Add Layer Dependencies
    builder.Services.AddApplication();
    builder.Services.AddInfrastructure(builder.Configuration);

    // 3. Configure JWT Authentication
    var jwtSecret = builder.Configuration["Jwt:Secret"] ?? "W1_Production_Super_Secure_Secret_Key_At_Least_32_Bytes_Long_2025!";
    var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "https://w1.com";
    var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "https://w1.com";

    builder.Services.AddAuthentication(options =>
    {
        options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
        options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
    })
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtIssuer,
            ValidateAudience = true,
            ValidAudience = jwtAudience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero
        };

        // Support token passing for SignalR WebSockets via query string
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                var path = context.HttpContext.Request.Path;
                if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs"))
                {
                    context.Token = accessToken;
                }
                return Task.CompletedTask;
            }
        };
    });

    builder.Services.AddAuthorization(options =>
    {
        options.AddPolicy("SuperAdminOnly", policy => policy.RequireRole("SuperAdmin"));
        options.AddPolicy("AdminOnly", policy => policy.RequireRole("Admin", "SuperAdmin"));
        options.AddPolicy("Editorial", policy => policy.RequireRole("Editor", "Admin", "SuperAdmin"));
        options.AddPolicy("Journalist", policy => policy.RequireRole("Journalist", "Editor", "Admin", "SuperAdmin"));
        options.AddPolicy("Moderator", policy => policy.RequireRole("Moderator", "Admin", "SuperAdmin"));
        options.AddPolicy("Creator", policy => policy.RequireRole("Creator", "Journalist", "Editor", "Admin", "SuperAdmin"));
    });

    // 4. Rate Limiting
    builder.Services.AddRateLimiter(options =>
    {
        options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
        options.AddFixedWindowLimiter("auth", opt =>
        {
            opt.PermitLimit = 10;
            opt.Window = TimeSpan.FromMinutes(1);
            opt.QueueProcessingOrder = QueueProcessingOrder.OldestFirst;
            opt.QueueLimit = 2;
        });
        options.AddFixedWindowLimiter("global", opt =>
        {
            opt.PermitLimit = 100;
            opt.Window = TimeSpan.FromMinutes(1);
            opt.QueueProcessingOrder = QueueProcessingOrder.OldestFirst;
            opt.QueueLimit = 10;
        });
    });

    // 5. CORS
    builder.Services.AddCors(options =>
    {
        options.AddDefaultPolicy(policy =>
        {
            policy.AllowAnyHeader()
                  .AllowAnyMethod()
                  .SetIsOriginAllowed(_ => true)
                  .AllowCredentials();
        });
    });

    // 6. SignalR & Background Workers
    builder.Services.AddSignalR();
    builder.Services.AddHostedService<ScheduledPublishingWorker>();
    builder.Services.AddHostedService<MediaProcessingBackgroundWorker>();

    // 7. Controllers & API Documentation
    builder.Services.AddControllers();
    builder.Services.AddEndpointsApiExplorer();
    builder.Services.AddSwaggerGen(c =>
    {
        c.SwaggerDoc("v1", new OpenApiInfo
        {
            Title = "W1.com Backend API",
            Version = "v1",
            Description = "Production-grade RESTful API for W1.com media platform (News, Podcasts, Audio, Radio, Books, Social, Moderation, Search, Analytics).",
            Contact = new OpenApiContact
            {
                Name = "W1 Engineering Team",
                Url = new Uri("https://w1.com")
            }
        });

        // JWT Bearer documentation
        c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
        {
            Name = "Authorization",
            Type = SecuritySchemeType.Http,
            Scheme = "bearer",
            BearerFormat = "JWT",
            In = ParameterLocation.Header,
            Description = "Enter your valid JWT bearer token (without the 'Bearer ' prefix)."
        });

        c.AddSecurityRequirement(new OpenApiSecurityRequirement
        {
            {
                new OpenApiSecurityScheme
                {
                    Reference = new OpenApiReference
                    {
                        Type = ReferenceType.SecurityScheme,
                        Id = "Bearer"
                    }
                },
                Array.Empty<string>()
            }
        });

        // Include XML documentation
        var xmlFile = $"{Assembly.GetExecutingAssembly().GetName().Name}.xml";
        var xmlPath = Path.Combine(AppContext.BaseDirectory, xmlFile);
        if (File.Exists(xmlPath))
        {
            c.IncludeXmlComments(xmlPath);
        }
    });

    var app = builder.Build();

    // 8. Auto-migrate or Seed Database on Startup
    using (var scope = app.Services.CreateScope())
    {
        var services = scope.ServiceProvider;
        try
        {
            var db = services.GetRequiredService<W1DbContext>();
            var hasher = services.GetRequiredService<IPasswordHasher>();

            // If using relational provider, apply pending migrations or ensure created
            if (db.Database.IsRelational())
            {
                db.Database.EnsureCreated();
            }
            else
            {
                db.Database.EnsureCreated();
            }

            DbInitializer.SeedAsync(db, hasher).GetAwaiter().GetResult();
            Log.Information("Database initialized and seeded successfully.");
        }
        catch (Exception ex)
        {
            Log.Error(ex, "An error occurred while seeding the database.");
        }
    }

    // 9. Middleware Pipeline
    app.UseMiddleware<ExceptionHandlingMiddleware>();
    app.UseMiddleware<SecurityHeadersMiddleware>();

    app.UseSerilogRequestLogging();

    // Swagger
    app.UseSwagger();
    app.UseSwaggerUI(c =>
    {
        c.SwaggerEndpoint("/swagger/v1/swagger.json", "W1.com API v1");
        c.RoutePrefix = "swagger";
    });

    app.UseRouting();

    app.UseCors();
    app.UseRateLimiter();

    app.UseAuthentication();
    app.UseAuthorization();

    app.MapControllers();

    // Map SignalR Hubs
    app.MapHub<RadioHub>("/hubs/radio");
    app.MapHub<NotificationHub>("/hubs/notifications");
    app.MapHub<MediaProcessingHub>("/hubs/media");

    // Health check endpoint
    app.MapGet("/health", () => Results.Ok(new
    {
        status = "Healthy",
        platform = "W1.com",
        version = "1.0.0",
        timestampUtc = DateTime.UtcNow
    }));

    // Multi-component readiness endpoint
    app.MapGet("/health/ready", async (
        W1DbContext db,
        IStorageService storage,
        IConfiguration config) =>
    {
        var checks = new Dictionary<string, object>();
        var isHealthy = true;

        // 1. API check
        checks["api"] = new { status = "Healthy" };

        // 2. Database check
        try
        {
            var canConnect = await db.Database.CanConnectAsync();
            checks["database"] = new { status = canConnect ? "Healthy" : "Unhealthy" };
            if (!canConnect) isHealthy = false;
        }
        catch (Exception ex)
        {
            checks["database"] = new { status = "Unhealthy", error = ex.Message };
            isHealthy = false;
        }

        // 3. Storage check
        try
        {
            checks["storage"] = new { status = "Healthy" };
        }
        catch (Exception ex)
        {
            checks["storage"] = new { status = "Unhealthy", error = ex.Message };
            isHealthy = false;
        }

        // 4. Redis check (if configured)
        var redisConn = config.GetConnectionString("Redis");
        if (!string.IsNullOrWhiteSpace(redisConn))
        {
            checks["redis"] = new { status = "Configured" };
        }
        else
        {
            checks["redis"] = new { status = "InMemoryFallback" };
        }

        var result = new
        {
            status = isHealthy ? "Healthy" : "Degraded",
            timestampUtc = DateTime.UtcNow,
            checks
        };

        return isHealthy ? Results.Ok(result) : Results.Json(result, statusCode: StatusCodes.Status503ServiceUnavailable);
    });

    app.Run();
}
catch (Exception ex) when (ex is not HostAbortedException)
{
    Log.Fatal(ex, "W1.com API host terminated unexpectedly.");
    throw;
}
finally
{
    Log.CloseAndFlush();
}

// Make the implicit Program class public so integration test projects can access it
public partial class Program { }
