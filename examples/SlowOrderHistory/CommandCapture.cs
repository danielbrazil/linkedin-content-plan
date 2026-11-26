using System.Data.Common;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace SlowOrderHistory;

public sealed record CapturedRead(string Sql, IReadOnlyList<object?> ParameterValues);

public sealed class CommandCapture : DbCommandInterceptor
{
    public List<CapturedRead> Reads { get; } = [];

    private void Capture(DbCommand command) =>
        Reads.Add(new CapturedRead(command.CommandText,
            command.Parameters.Cast<DbParameter>().Select(p => p.Value).ToArray()));

    public override InterceptionResult<DbDataReader> ReaderExecuting(
        DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result)
    {
        Capture(command);
        return result;
    }

    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
        DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result,
        CancellationToken cancellationToken = default)
    {
        Capture(command);
        return ValueTask.FromResult(result);
    }
}
