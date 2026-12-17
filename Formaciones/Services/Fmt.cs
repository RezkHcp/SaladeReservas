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

    public static string Dept(string d) => Departments.Labels.TryGetValue(d, out var l) ? l : d;

    public static string State(TrainingDto t) => t.State switch
    {
        "past" => "Finalizada",
        "live" => "En curso",
        _ when t.Taken >= t.Capacity => "Completa",
        _ when !t.CanRegister => "Inscripción cerrada",
        _ => "Abierta",
    };
}
