namespace W1.Application.Interfaces;

public interface IConnectionStringProvider
{
    string? GetConnectionString();
    void SaveConnectionString(string connectionString);
    string Normalize(string connectionString);
}
