using Microsoft.Extensions.Options;
using Formaciones.Models;

namespace Formaciones.Services;

/// <summary>
/// Hora de la oficina. Todas las fechas de las formaciones se guardan en hora local de la oficina
/// (yyyy-MM-dd + HH:mm), así la tablet no depende de su propio reloj ni de su zona horaria.
/// </summary>
public class OfficeClock
{
    public TimeZoneInfo Zone { get; }

    public OfficeClock(IOptions<AppOptions> opt, ILogger<OfficeClock> log)
    {
        try { Zone = TimeZoneInfo.FindSystemTimeZoneById(opt.Value.TimeZone); }
        catch (Exception ex)
        {
            // .NET 8 traduce nombres Windows <-> IANA. Si aun así falla, se intenta Madrid y después UTC.
            log.LogWarning(ex, "Zona horaria '{Tz}' no encontrada", opt.Value.TimeZone);
            try { Zone = TimeZoneInfo.FindSystemTimeZoneById("Europe/Madrid"); }
            catch { Zone = TimeZoneInfo.Utc; }
        }
    }

    public DateTime NowLocal => TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, Zone);
    public string Today => NowLocal.ToString("yyyy-MM-dd");
    public int UtcOffsetMinutes => (int)Zone.GetUtcOffset(DateTime.UtcNow).TotalMinutes;

    /// <summary>Instante local (hora de la oficina) de un día y una hora guardados.</summary>
    public static DateTime At(string date, string hhmm)
    {
        if (!DateOnly.TryParseExact(date, "yyyy-MM-dd", out var d)) return DateTime.MinValue;
        if (!TimeOnly.TryParseExact(hhmm, "HH:mm", out var t)) t = TimeOnly.MinValue;
        return d.ToDateTime(t);
    }
}
