using System.Text.Json;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Formaciones.Models;
using Formaciones.Services;

namespace Formaciones.Controllers;

/// <summary>Pantalla de la tablet.</summary>
public class HomeController : Controller
{
    private readonly AppOptions _opt;
    public HomeController(IOptions<AppOptions> opt) => _opt = opt.Value;

    public IActionResult Index()
    {
        ViewBag.Title = _opt.Title;
        // Configuración para el cliente. Url.Content("~/") incluye la subcarpeta (/formaciones/).
        ViewBag.Cfg = JsonSerializer.Serialize(new
        {
            @base = Url.Content("~/"),
            title = _opt.Title,
            refreshMs = Math.Max(15, _opt.RefreshSeconds) * 1000,
            idleMs = Math.Max(15, _opt.IdleSeconds) * 1000,
            autoplayMs = Math.Max(0, _opt.AutoplaySeconds) * 1000,
            room = _opt.Room,
        });
        return View();
    }
}

/// <summary>API JSON que usa la tablet.</summary>
[ApiController]
[Route("api")]
public class ApiController : ControllerBase
{
    private readonly TrainingService _svc;
    private readonly IAntiforgery _antiforgery;

    public ApiController(TrainingService svc, IAntiforgery antiforgery)
    {
        _svc = svc;
        _antiforgery = antiforgery;
    }

    [HttpGet("trainings")]
    public async Task<IActionResult> Trainings(CancellationToken ct)
    {
        Response.Headers.CacheControl = "no-store";
        return Ok(await _svc.GetFeedAsync(ct));
    }

    /// <summary>Token antiforgery nuevo antes de cada reserva (sobrevive a reinicios del servidor).</summary>
    [HttpGet("token")]
    public IActionResult Token()
    {
        Response.Headers.CacheControl = "no-store";
        return Ok(new { token = _antiforgery.GetAndStoreTokens(HttpContext).RequestToken });
    }

    [HttpPost("trainings/{id}/register")]
    public async Task<IActionResult> Register(string id, [FromBody] RegisterRequest? req, CancellationToken ct)
    {
        try { await _antiforgery.ValidateRequestAsync(HttpContext); }
        catch (AntiforgeryValidationException)
        {
            return BadRequest(new RegisterResult(false, "La sesión ha caducado. Vuelve a intentarlo."));
        }
        if (req == null)
            return BadRequest(new RegisterResult(false, "Escribe tu nombre y tu correo."));

        var result = await _svc.RegisterAsync(id, req, "tablet", ct);
        return result.Success ? Ok(result) : Conflict(result);
    }

    [HttpPost("trainings/{id}/cancel")]
    public async Task<IActionResult> Cancel(string id, [FromBody] CancelRequest? req, CancellationToken ct)
    {
        try { await _antiforgery.ValidateRequestAsync(HttpContext); }
        catch (AntiforgeryValidationException)
        {
            return BadRequest(new RegisterResult(false, "La sesión ha caducado. Vuelve a intentarlo."));
        }
        var result = await _svc.CancelAsync(id, req?.Email, "tablet", ct);
        return result.Success ? Ok(result) : Conflict(result);
    }
}

/// <summary>Imágenes subidas (portadas y logos). El nombre es aleatorio y no cambia nunca: caché larga.</summary>
public class MediaController : Controller
{
    private readonly MediaStore _media;
    public MediaController(MediaStore media) => _media = media;

    [HttpGet("media/{name}")]
    public IActionResult Get(string name)
    {
        var path = _media.PathOf(name);
        if (path == null) return NotFound();
        Response.Headers.CacheControl = "public,max-age=31536000,immutable";
        return PhysicalFile(path, MediaStore.ContentType(name));
    }
}
