using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Formaciones.Models;
using Formaciones.Services;

namespace Formaciones.Controllers;

/// <summary>
/// Panel de administración (desde un PC): alta, edición y borrado de formaciones,
/// lista de inscritos y exportación a CSV. Protegido con Admin:Password.
/// </summary>
[Authorize]
[Route("admin")]
[AutoValidateAntiforgeryToken]
public class AdminController : Controller
{
    private readonly TrainingStore _store;
    private readonly TrainingService _svc;
    private readonly OfficeClock _clock;
    private readonly IConfiguration _cfg;
    private readonly ILogger<AdminController> _log;

    public AdminController(TrainingStore store, TrainingService svc, OfficeClock clock, IConfiguration cfg, ILogger<AdminController> log)
    {
        _store = store; _svc = svc; _clock = clock; _cfg = cfg; _log = log;
    }

    /* ---------------- Acceso ---------------- */

    [AllowAnonymous, HttpGet("login")]
    public IActionResult Login(string? returnUrl)
    {
        ViewBag.Configured = !string.IsNullOrEmpty(_cfg["Admin:Password"]);
        return View(new LoginForm { ReturnUrl = returnUrl });
    }

    [AllowAnonymous, HttpPost("login")]
    public async Task<IActionResult> Login(LoginForm form)
    {
        var expected = _cfg["Admin:Password"] ?? "";
        ViewBag.Configured = expected.Length > 0;
        var ok = expected.Length > 0 && CryptographicOperations.FixedTimeEquals(
            SHA256.HashData(Encoding.UTF8.GetBytes(form.Password ?? "")), SHA256.HashData(Encoding.UTF8.GetBytes(expected)));
        if (!ok)
        {
            await Task.Delay(1000); // frena los intentos por fuerza bruta
            _log.LogWarning("Contraseña de administración incorrecta desde {Ip}", HttpContext.Connection.RemoteIpAddress);
            ModelState.AddModelError("", expected.Length > 0 ? "Contraseña incorrecta." : "El panel no está configurado.");
            form.Password = "";
            return View(form);
        }
        var id = new ClaimsIdentity(new[] { new Claim(ClaimTypes.Name, "admin") }, CookieAuthenticationDefaults.AuthenticationScheme);
        await HttpContext.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, new ClaimsPrincipal(id));
        return Url.IsLocalUrl(form.ReturnUrl) ? LocalRedirect(form.ReturnUrl!) : RedirectToAction(nameof(Index));
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        return RedirectToAction(nameof(Login));
    }

    /* ---------------- Listado ---------------- */

    [HttpGet("")]
    public async Task<IActionResult> Index(string? show)
    {
        var now = _clock.NowLocal;
        var past = show == "past";
        var rows = await _store.ReadAsync(d =>
        {
            var sel = TrainingService.Ordered(d.Trainings)
                .Select(t => (Dto: _svc.ToDto(t, now), t.Published))
                .Where(x => (x.Dto.State == "past") == past);
            return (past ? sel.Reverse() : sel).ToList();   // pasadas: la más reciente primero
        });
        ViewBag.Past = past;
        ViewBag.DataFile = _store.FilePath;
        return View(rows);
    }

    /* ---------------- Alta y edición ---------------- */

    [HttpGet("nueva")]
    public async Task<IActionResult> Create(string? copy)
    {
        var form = new TrainingForm { Date = _clock.NowLocal.AddDays(7).ToString("yyyy-MM-dd") };
        if (!string.IsNullOrEmpty(copy))
        {
            var src = await _store.ReadAsync(d => d.Trainings.FirstOrDefault(t => t.Id == copy));
            if (src != null) { form = ToForm(src); form.Id = null; form.Date = ""; }
        }
        return View("Edit", form);
    }

    [HttpGet("{id}/editar")]
    public async Task<IActionResult> Edit(string id)
    {
        var t = await _store.ReadAsync(d => d.Trainings.FirstOrDefault(x => x.Id == id));
        if (t == null) return NotFound();
        ViewBag.Taken = t.Registrations.Count;
        return View(ToForm(t));
    }

    [HttpPost("guardar")]
    public async Task<IActionResult> Save(TrainingForm form)
    {
        if (!ModelState.IsValid) return View("Edit", form);

        var (ok, error, id) = await _store.WriteAsync(d =>
        {
            Training? t;
            if (string.IsNullOrEmpty(form.Id))
            {
                t = new Training();
                d.Trainings.Add(t);
            }
            else
            {
                t = d.Trainings.FirstOrDefault(x => x.Id == form.Id);
                if (t == null) return (false, (false, "La formación ya no existe.", ""));
                if (form.Capacity < t.Registrations.Count)
                    return (false, (false, $"Ya hay {t.Registrations.Count} personas inscritas: las plazas no pueden ser menos.", t.Id));
            }
            t.Title = form.Title.Trim();
            t.Description = (form.Description ?? "").Trim();
            t.Trainer = (form.Trainer ?? "").Trim();
            t.Location = (form.Location ?? "").Trim();
            t.Modality = Modalities.Normalize(form.Modality);
            t.Department = Departments.Normalize(form.Department);
            t.Date = form.Date; t.Start = form.Start; t.End = form.End;
            t.Capacity = form.Capacity;
            t.Published = form.Published;
            t.UpdatedUtc = DateTime.UtcNow;
            return (true, (true, "", t.Id));
        });

        if (!ok)
        {
            ModelState.AddModelError(nameof(form.Capacity), error);
            return View("Edit", form);
        }
        TempData["Msg"] = "Formación guardada.";
        return RedirectToAction(nameof(Detail), new { id });
    }

    [HttpPost("{id}/borrar")]
    public async Task<IActionResult> Delete(string id)
    {
        await _store.WriteAsync(d => (d.Trainings.RemoveAll(t => t.Id == id) > 0, 0));
        TempData["Msg"] = "Formación eliminada.";
        return RedirectToAction(nameof(Index));
    }

    /* ---------------- Inscritos ---------------- */

    [HttpGet("{id}")]
    public async Task<IActionResult> Detail(string id)
    {
        var now = _clock.NowLocal;
        var data = await _store.ReadAsync(d =>
        {
            var t = d.Trainings.FirstOrDefault(x => x.Id == id);
            return t == null ? null : new { Dto = _svc.ToDto(t, now), t.Published, Regs = t.Registrations.OrderBy(r => r.CreatedUtc).Select(r => new Registration { Id = r.Id, Name = r.Name, Email = r.Email, CreatedUtc = r.CreatedUtc, Source = r.Source }).ToList() };
        });
        if (data == null) return NotFound();
        ViewBag.Published = data.Published;
        ViewBag.Regs = data.Regs;
        ViewBag.Zone = _clock.Zone;
        return View(data.Dto);
    }

    [HttpPost("{id}/inscribir")]
    public async Task<IActionResult> AddRegistration(string id, string name, string? email)
    {
        var r = await _svc.RegisterAsync(id, new RegisterRequest { Name = name ?? "", Email = email }, "admin", HttpContext.RequestAborted);
        TempData[r.Success ? "Msg" : "Err"] = r.Success ? "Inscripción añadida." : r.Message;
        return RedirectToAction(nameof(Detail), new { id });
    }

    [HttpPost("{id}/inscripcion/{regId}/borrar")]
    public async Task<IActionResult> RemoveRegistration(string id, string regId)
    {
        await _store.WriteAsync(d =>
        {
            var t = d.Trainings.FirstOrDefault(x => x.Id == id);
            var removed = t != null && t.Registrations.RemoveAll(r => r.Id == regId) > 0;
            if (removed) t!.UpdatedUtc = DateTime.UtcNow;
            return (removed, 0);
        });
        TempData["Msg"] = "Inscripción eliminada.";
        return RedirectToAction(nameof(Detail), new { id });
    }

    /// <summary>CSV de inscritos (una formación o todas). Separador ";" y BOM para que Excel lo abra bien.</summary>
    [HttpGet("exportar")]
    public async Task<IActionResult> Export(string? id)
    {
        var rows = await _store.ReadAsync(d => TrainingService.Ordered(d.Trainings)
            .Where(t => id == null || t.Id == id)
            .SelectMany(t => t.Registrations.OrderBy(r => r.CreatedUtc).Select(r => new[]
            {
                t.Date, t.Start, t.End, t.Title, Departments.Labels[Departments.Normalize(t.Department)], t.Trainer, t.Location,
                r.Name, r.Email, TimeZoneInfo.ConvertTimeFromUtc(r.CreatedUtc, _clock.Zone).ToString("yyyy-MM-dd HH:mm"), r.Source,
            })).ToList());

        static string Esc(string s)
        {
            // Evita que Excel interprete fórmulas (inyección CSV)
            if (s.Length > 0 && "=+-@".Contains(s[0])) s = "'" + s;
            return "\"" + s.Replace("\"", "\"\"") + "\"";
        }
        var sb = new StringBuilder();
        sb.AppendLine("Día;Inicio;Fin;Formación;Departamento;Imparte;Lugar;Nombre;Correo;Inscrito el;Origen");
        foreach (var r in rows) sb.AppendLine(string.Join(';', r.Select(Esc)));
        var bytes = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
        return File(bytes, "text/csv; charset=utf-8", $"inscritos-{(id ?? "todas")}-{_clock.Today}.csv");
    }

    private static TrainingForm ToForm(Training t) => new()
    {
        Id = t.Id, Title = t.Title, Description = t.Description, Trainer = t.Trainer, Location = t.Location,
        Modality = t.Modality, Department = Departments.Normalize(t.Department), Date = t.Date, Start = t.Start, End = t.End,
        Capacity = t.Capacity, Published = t.Published,
    };
}
