using System.Globalization;
using System.Net.Mail;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;
using Formaciones.Models;

namespace Formaciones.Services;

/// <summary>Reglas de negocio: qué ve la tablet y quién puede reservar plaza.</summary>
public class TrainingService
{
    private readonly TrainingStore _store;
    private readonly OfficeClock _clock;
    private readonly AppOptions _opt;
    private readonly ILogger<TrainingService> _log;
    private readonly string[] _domains;

    /// <summary>Cambia con cada publicación: la tablet se recarga sola al detectar una versión nueva.</summary>
    public static readonly string AppVersion =
        (Assembly.GetExecutingAssembly().GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion ?? "1")
        + "-" + File.GetLastWriteTimeUtc(Assembly.GetExecutingAssembly().Location).Ticks.ToString("x");

    public TrainingService(TrainingStore store, OfficeClock clock, IOptions<AppOptions> opt, ILogger<TrainingService> log)
    {
        _store = store; _clock = clock; _opt = opt.Value; _log = log;
        _domains = _opt.EmailDomains.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                                    .Select(d => d.TrimStart('@').ToLowerInvariant()).ToArray();
    }

    /* ---------------- Estado de una formación ---------------- */

    public TrainingDto ToDto(Training t, DateTime nowLocal)
    {
        var start = OfficeClock.At(t.Date, t.Start);
        var end = OfficeClock.At(t.Date, t.End);
        var taken = t.Registrations.Count;
        var state = end <= nowLocal ? "past" : start <= nowLocal ? "live" : "upcoming";
        var closesAt = start.AddMinutes(-Math.Max(0, _opt.CloseMinutesBefore));
        var can = t.Published && nowLocal < closesAt && taken < t.Capacity;
        var canCancel = t.Published && nowLocal < start && taken > 0;
        return new TrainingDto(t.Id, t.Title, t.Description, t.Company, string.IsNullOrEmpty(t.Website) ? null : t.Website, RoomOf(t),
            Themes.CoverUrl(t), string.IsNullOrEmpty(t.Logo) ? null : "media/" + t.Logo,
            t.Date, t.Start, t.End, t.Capacity, taken, state, can, canCancel);
    }

    public string RoomOf(Training t) => string.IsNullOrWhiteSpace(t.Location) ? _opt.Room : t.Location;

    public static IEnumerable<Training> Ordered(IEnumerable<Training> list) =>
        list.OrderBy(t => t.Date, StringComparer.Ordinal).ThenBy(t => t.Start, StringComparer.Ordinal).ThenBy(t => t.Title);

    public Task<FeedDto> GetFeedAsync(CancellationToken ct)
    {
        var now = _clock.NowLocal;
        var from = DateOnly.FromDateTime(now).AddDays(-Math.Max(0, _opt.PastDays)).ToString("yyyy-MM-dd");
        return _store.ReadAsync(d => new FeedDto
        {
            Version = AppVersion,
            DataVersion = d.Version,
            NowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
            UtcOffsetMinutes = _clock.UtcOffsetMinutes,
            Today = now.ToString("yyyy-MM-dd"),
            Items = Ordered(d.Trainings.Where(t => t.Published && string.CompareOrdinal(t.Date, from) >= 0))
                    .Select(t => ToDto(t, now)).ToList(),
        }, ct);
    }

    /* ---------------- Reserva de plaza ---------------- */

    public static string CleanName(string? s) => Regex.Replace((s ?? "").Trim(), @"\s+", " ");

    /// <summary>Comparación sin mayúsculas ni tildes ("José" = "jose").</summary>
    public static string Key(string s)
    {
        var n = CleanName(s).ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(n.Length);
        foreach (var c in n)
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark) sb.Append(c);
        return sb.ToString();
    }

    /// <summary>Valida nombre y correo. Devuelve el mensaje de error o null si todo es correcto.</summary>
    public string? ValidatePerson(string name, string email)
    {
        if (name.Length < 3 || name.Length > 80 || !name.Any(char.IsLetter))
            return "Escribe tu nombre y apellidos.";
        if (email.Length == 0)
            return "Escribe tu correo electrónico.";
        if (email.Length > 120 || !MailAddress.TryCreate(email, out var addr) || addr.Address != email || !email.Contains('.'))
            return "El correo electrónico no es válido.";
        if (_domains.Length > 0 && !_domains.Contains(addr.Host.ToLowerInvariant()))
            return "Usa tu correo de la empresa (" + string.Join(", ", _domains.Select(d => "@" + d)) + ").";
        return null;
    }

    public async Task<RegisterResult> RegisterAsync(string id, RegisterRequest req, string source, CancellationToken ct)
    {
        var name = CleanName(req.Name);
        var email = (req.Email ?? "").Trim().ToLowerInvariant();
        var error = ValidatePerson(name, email);
        if (error != null) return new RegisterResult(false, error);

        return await _store.WriteAsync(d =>
        {
            var now = _clock.NowLocal;
            var t = d.Trainings.FirstOrDefault(x => x.Id == id);
            if (t == null || (!t.Published && source != "admin"))
                return (false, new RegisterResult(false, "Esta formación ya no está disponible."));

            var dto = ToDto(t, now);
            if (source != "admin" && !dto.CanRegister)
            {
                var msg = dto.Taken >= t.Capacity ? "No quedan plazas libres en esta formación."
                        : "Las inscripciones para esta formación están cerradas.";
                return (false, new RegisterResult(false, msg, dto));
            }

            if (t.Registrations.Any(r => r.Email == email))
                return (false, new RegisterResult(false, $"El correo {email} ya tiene plaza reservada en esta formación.", dto));
            var key = Key(name);
            if (t.Registrations.Any(r => Key(r.Name) == key))
                return (false, new RegisterResult(false, $"{name} ya tiene plaza reservada en esta formación.", dto));

            t.Registrations.Add(new Registration { Name = name, Email = email, Source = source });
            t.UpdatedUtc = DateTime.UtcNow;
            _log.LogInformation("Inscripción en {Training} ({Id}) desde {Source}", t.Title, t.Id, source);
            return (true, new RegisterResult(true, "Plaza reservada.", ToDto(t, now)));
        }, ct);
    }

    /* ---------------- Cancelación (tablet o enlace) ---------------- */

    /// <summary>
    /// Cancela la plaza reservada con ese correo. Se hace antes de que empiece la formación;
    /// el correo es la comprobación (la persona escribe el mismo con el que reservó).
    /// </summary>
    public async Task<RegisterResult> CancelAsync(string id, string? emailIn, string source, CancellationToken ct)
    {
        var email = (emailIn ?? "").Trim().ToLowerInvariant();
        if (email.Length == 0 || email.Length > 120 || !MailAddress.TryCreate(email, out _))
            return new RegisterResult(false, "Escribe el correo con el que reservaste.");

        var res = await _store.WriteAsync(d =>
        {
            var now = _clock.NowLocal;
            var t = d.Trainings.FirstOrDefault(x => x.Id == id);
            if (t == null || !t.Published)
                return (false, new RegisterResult(false, "Esta formación ya no está disponible."));
            if (OfficeClock.At(t.Date, t.Start) <= now)
                return (false, new RegisterResult(false, "La formación ya ha empezado: la reserva ya no se puede cancelar.", ToDto(t, now)));

            var r = t.Registrations.FirstOrDefault(x => x.Email == email);
            if (r == null)
                return (false, new RegisterResult(false, "No hay ninguna reserva con ese correo en esta formación.", ToDto(t, now)));

            t.Registrations.Remove(r);
            t.UpdatedUtc = DateTime.UtcNow;
            _log.LogInformation("Reserva cancelada en {Training} ({Id}) desde {Source}", t.Title, t.Id, source);
            return (true, new RegisterResult(true, r.Name, ToDto(t, now)));
        }, ct);

        // Frena a quien pruebe correos al azar para averiguar quién está inscrito
        if (!res.Success) await Task.Delay(600, ct);
        return res;
    }
}
