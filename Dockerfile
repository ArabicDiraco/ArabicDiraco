# Stage 1: Build & Publish
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /app

# Copy project files first to leverage Docker layer caching for restores
COPY ["src/W1.Domain/W1.Domain.csproj", "src/W1.Domain/"]
COPY ["src/W1.Application/W1.Application.csproj", "src/W1.Application/"]
COPY ["src/W1.Infrastructure/W1.Infrastructure.csproj", "src/W1.Infrastructure/"]
COPY ["src/W1.Api/W1.Api.csproj", "src/W1.Api/"]

RUN dotnet restore "src/W1.Api/W1.Api.csproj"

# Copy full source code and publish
COPY src/ src/
RUN dotnet publish "src/W1.Api/W1.Api.csproj" -c Release -o /app/publish /p:UseAppHost=false

# Stage 2: Runtime Environment
FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS runtime
WORKDIR /app

# Set ASP.NET Core environment variables & security flags
ENV ASPNETCORE_URLS=http://+:5000
ENV ASPNETCORE_ENVIRONMENT=Production
ENV DOTNET_EnableDiagnostics=0
EXPOSE 5000

# Create media directories and logs with proper non-root app user permissions
RUN mkdir -p /app/uploads/media /app/uploads/temp /app/logs && \
    chown -R app:app /app

# Copy compiled output from build stage
COPY --from=build --chown=app:app /app/publish .

# Run as non-root user (app UID:GID 1654:1654 provided by .NET 8/9 ASP.NET base image)
USER app

# Liveness Healthcheck
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -f http://localhost:5000/health/live || exit 1

ENTRYPOINT ["dotnet", "W1.Api.dll"]
