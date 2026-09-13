namespace W1.Application.DTOs;

public record SetupStatusResponse(
    bool Installed,
    bool DatabaseConnected,
    string Message
);

public record SetupInstallRequest(
    string? ConnectionString,
    string Email,
    string Username,
    string Password,
    string? DisplayName
);
