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

# Set ASP.NET Core environment variables
ENV ASPNETCORE_URLS=http://+:5000
ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 5000

# Create media directory for uploads
RUN mkdir -p /app/uploads/media && mkdir -p /app/uploads/temp

# Copy compiled output from build stage
COPY --from=build /app/publish .

# Healthcheck
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:5000/health || exit 1

ENTRYPOINT ["dotnet", "W1.Api.dll"]
