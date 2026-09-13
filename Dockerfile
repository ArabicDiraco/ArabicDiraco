# syntax=docker/dockerfile:1
# W1.com API — multi-stage production image
# Publish as: ericksonholding/w1.com:latest
#
# Configuration is injected at runtime via environment variables.
# Do not bake secrets, API keys, or credentials into this file.

# ---------------------------------------------------------------------------
# Stage 1: Restore & publish (SDK)
# ---------------------------------------------------------------------------
FROM mcr.microsoft.com/dotnet/sdk:9.0-alpine AS build
WORKDIR /src

# Copy project files first so restore is cached unless package refs change
COPY src/W1.Domain/W1.Domain.csproj src/W1.Domain/
COPY src/W1.Application/W1.Application.csproj src/W1.Application/
COPY src/W1.Infrastructure/W1.Infrastructure.csproj src/W1.Infrastructure/
COPY src/W1.Api/W1.Api.csproj src/W1.Api/

RUN dotnet restore src/W1.Api/W1.Api.csproj

COPY src/ src/

RUN dotnet publish src/W1.Api/W1.Api.csproj \
    --configuration Release \
    --no-restore \
    --output /app/publish \
    /p:UseAppHost=false \
    /p:PublishTrimmed=false

# ---------------------------------------------------------------------------
# Stage 2: Runtime (ASP.NET, non-root)
# ---------------------------------------------------------------------------
FROM mcr.microsoft.com/dotnet/aspnet:9.0-alpine AS runtime

# ICU: culture-aware formatting (Npgsql / dates). wget: HEALTHCHECK.
RUN apk add --no-cache \
        icu-libs \
        icu-data-full \
        tzdata \
        wget

WORKDIR /app

ENV ASPNETCORE_URLS=http://+:5000 \
    ASPNETCORE_ENVIRONMENT=Production \
    DOTNET_EnableDiagnostics=0 \
    DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=false \
    TZ=UTC

ARG BUILD_VERSION=latest
LABEL org.opencontainers.image.title="W1.com API" \
      org.opencontainers.image.description="W1.com digital publishing and audio platform API" \
      org.opencontainers.image.version="${BUILD_VERSION}"

EXPOSE 5000

RUN mkdir -p /app/uploads/media /app/uploads/temp /app/logs /app/App_Data \
    && chown -R app:app /app

COPY --from=build --chown=app:app /app/publish .

USER app

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD wget -q -T 3 -O /dev/null http://127.0.0.1:5000/health/live || exit 1

ENTRYPOINT ["dotnet", "W1.Api.dll"]
