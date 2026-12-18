using System.Text;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Formaciones.Models;
using Formaciones.Services;

namespace Formaciones.Controllers;

/// <summary>
/// Página de cada formación para compartir por correo o con un QR (/f/{id}).
/// Se abre desde el ordenador (diseño solo de escritorio), sin clave de la tablet ni usuario: muestra la formación y permite
/// reservar o cancelar la plaza (con las mismas reglas que la tablet) y añadirla al calendario.
/// No muestra quién está inscrito. Se desactiva con App:PublicLinks = false.
/// </summary>
[Route("f")]
public class PublicController : Controller
{
    private readonly TrainingStore _store;
    private readonly TrainingService _svc;
    private readonly OfficeClock _clock;
    private readonly AppOptions _opt;
    private readonly IAntiforgery _antiforgery;
    private const string Expired = "La página llevaba mucho tiempo abierta. Vuelve a intentarlo.";

    public PublicController(TrainingStore store, TrainingService svc, OfficeClock clock, IOptions<AppOptions> opt, IAntiforgery antiforgery)
    {
        _store = store; _svc = svc; _clock = clock; _opt = opt.Value; _antiforgery = antiforgery;
    }

    /// <summary>Comprueba el token del formulario; si ha caducado se vuelve a mostrar el formulario con un aviso (no un error 400).</summary>
    private async Task<bool> TokenOk()
    {
        try { await _antiforgery.ValidateRequestAsync(HttpContext); return true; }
        catch (AntiforgeryValidationException) { return false; }
    }

    /// <summary>Enlace absoluto de una formación: App:PublicUrl si está configurada o la dirección de la petición actual.</summary>
    public static string LinkTo(HttpRequest req, AppOptions opt, string id)
    {
        var root = string.IsNullOrWhiteSpace(opt.PublicUrl)
            ? $"{req.Scheme}://{req.Host}{req.PathBase}"
            : opt.PublicUrl.Trim();
        return root.TrimEnd('/') + "/f/" + id;
    }

    private static bool ValidId(string id) => Regex.IsMatch(id, "^[a-f0-9]{12}$");

    private async Task<(Training? T, TrainingDto? Dto)> Load(string id)
    {
        if (!_opt.PublicLinks || !ValidId(id)) return (null, null);
        var now = _clock.NowLocal;
        return await _store.ReadAsync(d =>
        {
            var t = d.Trainings.FirstOrDefault(x => x.Id == id && x.Published);
            return t == null ? (null, null) : (t, _svc.ToDto(t, now));
        });
    }

    private IActionResult Missing()
    {
        Response.StatusCode = StatusCodes.Status404NotFound;
        ViewBag.Title = "Formación no disponible";
        return View("Missing");
    }

    public class PageModel
    {
        public TrainingDto T { get; set; } = default!;
        public string Link { get; set; } = "";
        /// <summary>"" (formulario de reserva), "cancel" (formulario de cancelación), "booked" o "cancelled".</summary>
        public string Mode { get; set; } = "";
        public string Name { get; set; } = "";
        public string Email { get; set; } = "";
        public string? Error { get; set; }
    }

    private IActionResult Page(TrainingDto dto, string mode, string name = "", string email = "", string? error = null)
    {
        Response.Headers.CacheControl = "no-store";
        ViewBag.Title = dto.Title;
        return View("Page", new PageModel { T = dto, Link = LinkTo(Request, _opt, dto.Id), Mode = mode, Name = name, Email = email, Error = error });
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> Show(string id, string? accion)
    {
        var (_, dto) = await Load(id);
        if (dto == null) return Missing();
        // Resultado de una reserva o cancelación (patrón POST → redirección → GET)
        if (TempData["Done"] is string done && TempData["Who"] is string who)
            return Page(dto, done, name: who);
        return Page(dto, accion == "cancelar" ? "cancel" : "");
    }

    [HttpPost("{id}/reservar")]
    public async Task<IActionResult> Register(string id, string? name, string? email, CancellationToken ct)
    {
        var (_, dto) = await Load(id);
        if (dto == null) return Missing();
        if (!await TokenOk()) return Page(dto, "", name ?? "", email ?? "", Expired);
        var r = await _svc.RegisterAsync(id, new RegisterRequest { Name = name ?? "", Email = email ?? "" }, "web", ct);
        if (!r.Success) return Page(r.Training ?? dto, "", name ?? "", email ?? "", r.Message);
        TempData["Done"] = "booked";
        TempData["Who"] = TrainingService.CleanName(name);
        return RedirectToAction(nameof(Show), new { id });
    }

    [HttpPost("{id}/cancelar")]
    public async Task<IActionResult> Cancel(string id, string? email, CancellationToken ct)
    {
        var (_, dto) = await Load(id);
        if (dto == null) return Missing();
        if (!await TokenOk()) return Page(dto, "cancel", email: email ?? "", error: Expired);
        var r = await _svc.CancelAsync(id, email, "web", ct);
        if (!r.Success) return Page(r.Training ?? dto, "cancel", email: email ?? "", error: r.Message);
        TempData["Done"] = "cancelled";
        TempData["Who"] = r.Message; // nombre de la persona
        return RedirectToAction(nameof(Show), new { id });
    }

    /// <summary>Archivo .ics para añadir la formación al calendario (Outlook, Google, iPhone…).</summary>
    [HttpGet("{id}/calendario.ics")]
    public async Task<IActionResult> Calendar(string id)
    {
        var (t, dto) = await Load(id);
        if (t == null || dto == null) return Missing();

        string Utc(string hhmm) =>
            TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(OfficeClock.At(t.Date, hhmm), DateTimeKind.Unspecified), _clock.Zone)
                        .ToString("yyyyMMdd'T'HHmmss'Z'");
        var link = LinkTo(Request, _opt, id);
        var desc = $"Organiza: {t.Company}\n\n{t.Description}\n\n{link}".Trim();

        var sb = new StringBuilder();
        void Line(string s) => sb.Append(Fold(s)).Append("\r\n");
        Line("BEGIN:VCALENDAR");
        Line("VERSION:2.0");
        Line("PRODID:-//HCP//Formaciones//ES");
        Line("CALSCALE:GREGORIAN");
        Line("METHOD:PUBLISH");
        Line("BEGIN:VEVENT");
        Line($"UID:{t.Id}@formaciones");
        Line($"DTSTAMP:{DateTime.UtcNow:yyyyMMdd'T'HHmmss'Z'}");
        Line($"DTSTART:{Utc(t.Start)}");
        Line($"DTEND:{Utc(t.End)}");
        Line($"SUMMARY:{Ics(t.Title)}");
        Line($"LOCATION:{Ics(dto.Location)}");
        Line($"DESCRIPTION:{Ics(desc)}");
        Line($"URL:{link}");
        Line("BEGIN:VALARM");
        Line("ACTION:DISPLAY");
        Line($"DESCRIPTION:{Ics(t.Title)}");
        Line("TRIGGER:-PT15M");
        Line("END:VALARM");
        Line("END:VEVENT");
        Line("END:VCALENDAR");
        return File(Encoding.UTF8.GetBytes(sb.ToString()), "text/calendar; charset=utf-8", $"formacion-{t.Date}.ics");
    }

    private static string Ics(string s) =>
        s.Replace("\\", "\\\\").Replace(";", "\\;").Replace(",", "\\,").Replace("\r\n", "\n").Replace("\n", "\\n");

    /// <summary>Líneas de 75 octetos como máximo (RFC 5545), sin partir caracteres UTF-8.</summary>
    private static string Fold(string line)
    {
        var sb = new StringBuilder();
        var bytes = 0;
        foreach (var rune in line.EnumerateRunes())
        {
            var n = rune.Utf8SequenceLength;
            if (bytes + n > 75) { sb.Append("\r\n "); bytes = 1; }
            sb.Append(rune.ToString());
            bytes += n;
        }
        return sb.ToString();
    }
}
