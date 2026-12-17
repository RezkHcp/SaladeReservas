using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Options;
using Formaciones.Models;
using Formaciones.Services;

namespace Formaciones.Controllers;

/// <summary>
/// Panel de gestión (desde un PC): alta, edición y borrado de formaciones con su foto y el logo
/// de la empresa, lista de inscritos y exportación a CSV.
/// Acceso: usuarios de Windows de los grupos de Admin:Groups (Admin:Mode = Windows)
/// o contraseña única Admin:Password (Admin:Mode = Password).
/// </summary>
[Authorize]
[Route("admin")]
[AutoValidateAntiforgeryToken]
public class AdminController : Controller
{
    private readonly TrainingStore _store;
    private readonly TrainingService _svc;
    private readonly MediaStore _media;
    private readonly OfficeClock _clock;
    private readonly AdminOptions _admin;
    private readonly AppOptions _opt;
    private readonly ILogger<AdminController> _log;

    public AdminController(TrainingStore store, TrainingService svc, MediaStore media, OfficeClock clock,
        IOptions<AdminOptions> admin, IOptions<AppOptions> opt, ILogger<AdminController> log)
    {
        _store = store; _svc = svc; _media = media; _clock = clock; _admin = admin.Value; _opt = opt.Value; _log = log;
    }

    /* ---------------- Acceso ---------------- */

    /// <summary>Modo Windows: además de identificarse, hay que pertenecer a uno de los grupos (o usuarios) configurados.</summary>
    public override async Task OnActionExecutionAsync(ActionExecutingContext ctx, ActionExecutionDelegate next)
    {
        ViewBag.WindowsAuth = _admin.IsWindows;
        if (_admin.IsWindows && User.Identity?.IsAuthenticated == true && !IsAllowed(User, _admin))
        {
            _log.LogWarning("Acceso denegado al panel para {User}", User.Identity?.Name);
            ViewBag.Title = "Sin acceso";
            ViewBag.Groups = AdminOptions.List(_admin.Groups);
            ctx.Result = new ViewResult { ViewName = "Denied", ViewData = ViewData, StatusCode = StatusCodes.Status403Forbidden };
            return;
        }
        await next();
    }

    public static bool IsAllowed(ClaimsPrincipal user, AdminOptions o)
    {
        var name = user.Identity?.Name ?? "";
        if (AdminOptions.List(o.Users).Any(u => string.Equals(u, name, StringComparison.OrdinalIgnoreCase))) return true;
        foreach (var g in AdminOptions.List(o.Groups))
        {
            try { if (user.IsInRole(g)) return true; }
            catch (Exception) { /* grupo inexistente o dominio no disponible: se prueba el siguiente */ }
        }
        return false;
    }

    private string Who => _admin.IsWindows ? (User.Identity?.Name ?? "") : "admin";

    [AllowAnonymous, HttpGet("login")]
    public IActionResult Login(string? returnUrl)
    {
        if (_admin.IsWindows) return RedirectToAction(nameof(Index));
        ViewBag.Configured = !string.IsNullOrEmpty(_admin.Password);
        return View(new LoginForm { ReturnUrl = returnUrl });
    }

    [AllowAnonymous, HttpPost("login")]
    public async Task<IActionResult> Login(LoginForm form)
    {
        if (_admin.IsWindows) return RedirectToAction(nameof(Index));
        var expected = _admin.Password ?? "";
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
        if (_admin.IsWindows) return RedirectToAction(nameof(Index));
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
        ViewBag.Room = _opt.Room;
        ViewBag.DataFile = _store.FilePath;
        return View(rows);
    }

    /* ---------------- Alta y edición ---------------- */

    [HttpGet("nueva")]
    public async Task<IActionResult> Create(string? copy)
    {
        var form = new TrainingForm { Date = _clock.NowLocal.AddDays(7).ToString("yyyy-MM-dd"), Location = _opt.Room };
        if (!string.IsNullOrEmpty(copy))
        {
            var src = await _store.ReadAsync(d => d.Trainings.FirstOrDefault(t => t.Id == copy));
            if (src != null) { form = ToForm(src); form.Id = null; form.Date = ""; }
        }
        await FillLists();
        return View("Edit", form);
    }

    [HttpGet("{id}/editar")]
    public async Task<IActionResult> Edit(string id)
    {
        var t = await _store.ReadAsync(d => d.Trainings.FirstOrDefault(x => x.Id == id));
        if (t == null) return NotFound();
        ViewBag.Taken = t.Registrations.Count;
        await FillLists();
        return View(ToForm(t));
    }

    /// <summary>Empresas ya usadas (para autocompletar) y si tienen logo guardado.</summary>
    private async Task FillLists()
    {
        ViewBag.Room = _opt.Room;
        ViewBag.ThemeWords = Themes.WordMap();
        ViewBag.Companies = await _store.ReadAsync(d => d.Trainings
            .Where(t => t.Company.Length > 0)
            .GroupBy(t => TrainingService.Key(t.Company))
            .Select(g => g.OrderByDescending(t => t.UpdatedUtc).First())
            .OrderBy(t => t.Company, StringComparer.CurrentCultureIgnoreCase)
            .Select(t => (t.Company, Logo: LatestLogo(d, t.Company), Website: LatestWebsite(d, t.Company)))
            .ToList());
    }

    private static string LatestLogo(StoreData d, string company)
    {
        var key = TrainingService.Key(company);
        return d.Trainings.Where(t => t.Logo.Length > 0 && TrainingService.Key(t.Company) == key)
                          .OrderByDescending(t => t.UpdatedUtc).Select(t => t.Logo).FirstOrDefault() ?? "";
    }

    private static string LatestWebsite(StoreData d, string company)
    {
        var key = TrainingService.Key(company);
        return d.Trainings.Where(t => t.Website.Length > 0 && TrainingService.Key(t.Company) == key)
                          .OrderByDescending(t => t.UpdatedUtc).Select(t => t.Website).FirstOrDefault() ?? "";
    }

    [HttpPost("guardar")]
    [RequestSizeLimit(60 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 60 * 1024 * 1024)]
    public async Task<IActionResult> Save(TrainingForm form, CancellationToken ct)
    {
        async Task<IActionResult> Again()
        {
            ViewBag.Taken = await _store.ReadAsync(d => d.Trainings.FirstOrDefault(x => x.Id == form.Id)?.Registrations.Count ?? 0);
            await FillLists();
            return View("Edit", form);
        }
        if (!ModelState.IsValid) return await Again();

        // 1) Imágenes nuevas (fuera del bloqueo de datos)
        string? newCover = null, newLogo = null;
        if (form.CoverFile is { Length: > 0 })
        {
            var (name, err) = await _media.SaveAsync(form.CoverFile, "portada", ct);
            if (err != null) { ModelState.AddModelError(nameof(form.CoverFile), err); return await Again(); }
            newCover = name;
        }
        if (form.LogoFile is { Length: > 0 })
        {
            var (name, err) = await _media.SaveAsync(form.LogoFile, "logo", ct);
            if (err != null) { ModelState.AddModelError(nameof(form.LogoFile), err); return await Again(); }
            newLogo = name;
        }

        // 2) Datos
        var who = Who;
        var (ok, error, id) = await _store.WriteAsync(d =>
        {
            Training? t;
            string keepCover, keepLogo;
            if (string.IsNullOrEmpty(form.Id))
            {
                t = new Training { CreatedUtc = DateTime.UtcNow };
                // Al duplicar se conservan las imágenes de la original (solo nombres válidos que existan)
                keepCover = _media.PathOf(form.Cover ?? "") != null ? form.Cover! : "";
                keepLogo = _media.PathOf(form.Logo ?? "") != null ? form.Logo! : "";
                d.Trainings.Add(t);
            }
            else
            {
                t = d.Trainings.FirstOrDefault(x => x.Id == form.Id);
                if (t == null) return (false, (false, "La formación ya no existe.", ""));
                if (form.Capacity < t.Registrations.Count)
                    return (false, (false, $"Ya hay {t.Registrations.Count} personas inscritas: las plazas no pueden ser menos.", t.Id));
                keepCover = t.Cover; keepLogo = t.Logo;
            }
            var company = TrainingService.CleanName(form.Company);
            t.Title = form.Title.Trim();
            t.Company = company;
            t.Description = (form.Description ?? "").Trim();
            t.Website = TrainingForm.NormalizeUrl(form.Website) ?? "";
            t.Location = string.IsNullOrWhiteSpace(form.Location) ? _opt.Room : form.Location.Trim();
            t.Date = form.Date; t.Start = form.Start; t.End = form.End;
            t.Capacity = form.Capacity;
            t.Published = form.Published;
            t.Cover = newCover ?? (form.RemoveCover ? "" : keepCover);
            t.Theme = Themes.IsValid(form.Theme) ? form.Theme! : "";
            t.Logo = newLogo ?? (form.RemoveLogo ? "" : keepLogo);
            // Empresa conocida sin logo: se usa el que ya tenga de otras formaciones
            if (t.Logo.Length == 0 && !form.RemoveLogo) t.Logo = LatestLogo(d, company);
            t.UpdatedUtc = DateTime.UtcNow;
            t.UpdatedBy = who;
            return (true, (true, "", t.Id));
        }, ct);

        if (!ok)
        {
            ModelState.AddModelError(nameof(form.Capacity), error);
            return await Again();
        }
        _log.LogInformation("Formación {Id} guardada por {User}", id, who);
        await CleanupMedia();
        TempData["Msg"] = "Formación guardada.";
        return RedirectToAction(nameof(Detail), new { id });
    }

    private async Task CleanupMedia()
    {
        var inUse = await _store.ReadAsync(d => d.Trainings.SelectMany(t => new[] { t.Cover, t.Logo })
                                                           .Where(n => n.Length > 0).ToHashSet());
        _media.Cleanup(inUse);
    }

    [HttpPost("{id}/borrar")]
    public async Task<IActionResult> Delete(string id)
    {
        await _store.WriteAsync(d => (d.Trainings.RemoveAll(t => t.Id == id) > 0, 0));
        _log.LogInformation("Formación {Id} eliminada por {User}", id, Who);
        await CleanupMedia();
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
            return t == null ? null : new { Dto = _svc.ToDto(t, now), t.Published, t.UpdatedUtc, t.UpdatedBy, Regs = t.Registrations.OrderBy(r => r.CreatedUtc).Select(r => new Registration { Id = r.Id, Name = r.Name, Email = r.Email, CreatedUtc = r.CreatedUtc, Source = r.Source }).ToList() };
        });
        if (data == null) return NotFound();
        ViewBag.Published = data.Published;
        ViewBag.Updated = TimeZoneInfo.ConvertTimeFromUtc(data.UpdatedUtc, _clock.Zone).ToString("dd/MM/yyyy HH:mm")
                          + (string.IsNullOrEmpty(data.UpdatedBy) ? "" : " · " + data.UpdatedBy);
        ViewBag.Regs = data.Regs;
        ViewBag.Zone = _clock.Zone;
        ViewBag.ShareUrl = _opt.PublicLinks ? PublicController.LinkTo(Request, _opt, id) : null;
        return View(data.Dto);
    }

    /// <summary>Código QR del enlace de la formación (para carteles o diapositivas).</summary>
    [HttpGet("{id}/qr.png")]
    public IActionResult Qr(string id, bool download = false)
    {
        if (!_opt.PublicLinks || !System.Text.RegularExpressions.Regex.IsMatch(id, "^[a-f0-9]{12}$")) return NotFound();
        using var gen = new QRCoder.QRCodeGenerator();
        using var data = gen.CreateQrCode(PublicController.LinkTo(Request, _opt, id), QRCoder.QRCodeGenerator.ECCLevel.M);
        var png = new QRCoder.PngByteQRCode(data).GetGraphic(12, new byte[] { 0x1f, 0x1f, 0x22 }, new byte[] { 0xff, 0xff, 0xff }, true);
        return download ? File(png, "image/png", $"qr-formacion-{id}.png") : File(png, "image/png");
    }

    [HttpPost("{id}/inscribir")]
    public async Task<IActionResult> AddRegistration(string id, string name, string? email)
    {
        var r = await _svc.RegisterAsync(id, new RegisterRequest { Name = name ?? "", Email = email ?? "" }, "admin", HttpContext.RequestAborted);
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
        _log.LogInformation("Inscripción {Reg} de {Id} quitada por {User}", regId, id, Who);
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
                t.Date, t.Start, t.End, t.Title, t.Company, _svc.RoomOf(t),
                r.Name, r.Email, TimeZoneInfo.ConvertTimeFromUtc(r.CreatedUtc, _clock.Zone).ToString("yyyy-MM-dd HH:mm"), r.Source,
            })).ToList());

        static string Esc(string s)
        {
            // Evita que Excel interprete fórmulas (inyección CSV)
            if (s.Length > 0 && "=+-@".Contains(s[0])) s = "'" + s;
            return "\"" + s.Replace("\"", "\"\"") + "\"";
        }
        var sb = new StringBuilder();
        sb.AppendLine("Día;Inicio;Fin;Formación;Empresa;Sala;Nombre;Correo;Inscrito el;Origen");
        foreach (var r in rows) sb.AppendLine(string.Join(';', r.Select(Esc)));
        var bytes = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
        return File(bytes, "text/csv; charset=utf-8", $"inscritos-{(id ?? "todas")}-{_clock.Today}.csv");
    }

    private static TrainingForm ToForm(Training t) => new()
    {
        Id = t.Id, Title = t.Title, Company = t.Company, Description = t.Description, Location = t.Location,
        Date = t.Date, Start = t.Start, End = t.End, Capacity = t.Capacity, Published = t.Published, Cover = t.Cover, Logo = t.Logo,
        Theme = t.Theme, Website = t.Website,
    };
}
