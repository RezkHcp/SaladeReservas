using System.Globalization;
using Formaciones.Models;

namespace Formaciones.Services;

/// <summary>Formatos de fecha y textos para el panel de administración.</summary>
public static class Fmt
{
    private static readonly CultureInfo Es = CultureInfo.GetCultureInfo("es-ES");

    public static string Day(string date) =>
        DateOnly.TryParseExact(date, "yyyy-MM-dd", out var d) ? d.ToString("ddd d MMM yyyy", Es).Replace(".", "") : date;

    public static string LongDay(string date)
    {
        if (!DateOnly.TryParseExact(date, "yyyy-MM-dd", out var d)) return date;
        var s = d.ToString("dddd, d 'de' MMMM 'de' yyyy", Es);
        return char.ToUpper(s[0]) + s[1..];
    }

    /// <summary>"2 h", "1 h 30 min", "45 min".</summary>
    public static string Duration(string start, string end)
    {
        var m = (int)(OfficeClock.At("2000-01-01", end) - OfficeClock.At("2000-01-01", start)).TotalMinutes;
        if (m <= 0) return "";
        return m < 60 ? $"{m} min" : m % 60 == 0 ? $"{m / 60} h" : $"{m / 60} h {m % 60} min";
    }

    /// <summary>Partes de la fecha para el bloque de fecha: ("21", "dic", "lunes").</summary>
    public static (string Day, string Month, string Weekday) Parts(string date) =>
        DateOnly.TryParseExact(date, "yyyy-MM-dd", out var d)
            ? (d.Day.ToString(), d.ToString("MMM", Es).Replace(".", ""), d.ToString("dddd", Es))
            : ("", "", "");

    /// <summary>"lunes 21 de diciembre".</summary>
    public static string DayMonth(string date) =>
        DateOnly.TryParseExact(date, "yyyy-MM-dd", out var d) ? d.ToString("dddd d 'de' MMMM", Es) : date;

    /// <summary>"https://www.empresa.com/es" → "empresa.com".</summary>
    public static string Host(string? url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var u) ? (u.Host.StartsWith("www.") ? u.Host[4..] : u.Host) : url ?? "";

    public static string State(TrainingDto t) => t.State switch
    {
        "past" => "Finalizada",
        "live" => "En curso",
        _ when t.Taken >= t.Capacity => "Completa",
        _ when !t.CanRegister => "Inscripción cerrada",
        _ => "Abierta",
    };
}
