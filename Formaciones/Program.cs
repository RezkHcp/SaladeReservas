using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Server.IIS;
using Formaciones.Models;
using Formaciones.Services;

var builder = WebApplication.CreateBuilder(args);

// Configuración: appsettings.json < appsettings.Production.json < variables de entorno (App__Title, Admin__Password…)
builder.Services.Configure<AppOptions>(builder.Configuration.GetSection("App"));
builder.Services.Configure<AdminOptions>(builder.Configuration.GetSection("Admin"));
builder.Services.AddSingleton<OfficeClock>();
builder.Services.AddSingleton<MediaStore>();
builder.Services.AddSingleton<TrainingStore>();
builder.Services.AddSingleton<TrainingService>();

builder.Services.AddControllersWithViews()
    .ConfigureApiBehaviorOptions(o => o.SuppressModelStateInvalidFilter = true); // la API responde con su propio JSON

var secureCookies = builder.Environment.IsDevelopment() || !builder.Configuration.GetValue("RequireHttps", true)
    ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;

builder.Services.AddAntiforgery(o =>
{
    o.HeaderName = "RequestVerificationToken";
    o.Cookie.Name = "formaciones.af";
    o.Cookie.SameSite = SameSiteMode.Strict;
    o.Cookie.SecurePolicy = secureCookies;
});

// Panel de gestión:
//  - Admin:Mode = "Windows": IIS identifica al usuario del dominio (autenticación de Windows, sin pedir
//    contraseña en los PC de la oficina) y el panel comprueba que esté en Admin:Groups / Admin:Users.
//    La tablet sigue entrando de forma anónima: en IIS están activas la anónima y la de Windows,
//    y solo /admin pide identificarse.
//  - Admin:Mode = "Password": contraseña única (Admin:Password) y cookie de sesión de 8 h.
var adminOpt = builder.Configuration.GetSection("Admin").Get<AdminOptions>() ?? new AdminOptions();
if (adminOpt.IsWindows)
{
    builder.Services.AddAuthentication(IISServerDefaults.AuthenticationScheme);
}
else
{
    builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
        .AddCookie(o =>
        {
            o.LoginPath = "/admin/login";
            o.LogoutPath = "/admin/logout";
            o.AccessDeniedPath = "/admin/login";
            o.Cookie.Name = "formaciones.admin";
            o.Cookie.HttpOnly = true;
            o.Cookie.SameSite = SameSiteMode.Strict;
            o.Cookie.SecurePolicy = secureCookies;
            o.ExpireTimeSpan = TimeSpan.FromHours(8);
            o.SlidingExpiration = true;
        });
}
builder.Services.AddAuthorization();
builder.Services.AddHsts(o => o.MaxAge = TimeSpan.FromDays(365));

var app = builder.Build();

// Fuerza la carga (o creación) del archivo de datos al arrancar: un error de permisos aparece en el log enseguida.
app.Services.GetRequiredService<TrainingStore>();
if (adminOpt.IsWindows && AdminOptions.List(adminOpt.Groups).Length == 0 && AdminOptions.List(adminOpt.Users).Length == 0)
    app.Logger.LogWarning("Admin:Mode es Windows pero no hay grupos (Admin:Groups) ni usuarios (Admin:Users): nadie podrá entrar al panel.");

// En IIS la subcarpeta (/formaciones) la aporta el módulo ASP.NET Core automáticamente.
// "PathBase" solo hace falta para ejecutar fuera de IIS con la misma URL (dotnet run).
var pathBase = app.Configuration["PathBase"];
if (!string.IsNullOrWhiteSpace(pathBase)) app.UsePathBase(pathBase);

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler(a => a.Run(async c =>
    {
        c.Response.StatusCode = StatusCodes.Status500InternalServerError;
        await c.Response.WriteAsync("Error interno.");
    }));
    app.UseHsts();
}

// HTTPS obligatorio (UseHttpsRedirection no detecta el puerto en IIS in-process).
if (app.Configuration.GetValue("RequireHttps", !app.Environment.IsDevelopment()))
{
    app.Use(async (ctx, next) =>
    {
        if (!ctx.Request.IsHttps)
        {
            ctx.Response.Redirect($"https://{ctx.Request.Host}{ctx.Request.PathBase}{ctx.Request.Path}{ctx.Request.QueryString}", permanent: false);
            return;
        }
        await next();
    });
}

// Clave de acceso de la tablet (opcional). Protege la pantalla de la tablet y su API;
// el panel /admin tiene su propio acceso y los archivos estáticos y las imágenes (/media, nombres aleatorios) son públicos.
// Se abre una vez  https://servidor/formaciones/?key=CLAVE  y queda en una cookie segura de 1 año.
var kioskKey = app.Configuration["Kiosk:AccessKey"];
if (!string.IsNullOrEmpty(kioskKey))
{
    var expected = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(kioskKey)));
    app.Use(async (ctx, next) =>
    {
        var p = ctx.Request.Path;
        var guarded = !p.HasValue || p == "/" || p.StartsWithSegments("/home", StringComparison.OrdinalIgnoreCase)
                      || p.StartsWithSegments("/api", StringComparison.OrdinalIgnoreCase);
        if (!guarded) { await next(); return; }

        if (ctx.Request.Query.TryGetValue("key", out var k) &&
            CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(k.ToString()), Encoding.UTF8.GetBytes(kioskKey)))
        {
            ctx.Response.Cookies.Append("formaciones.kiosk", expected, new CookieOptions
            {
                HttpOnly = true,
                Secure = ctx.Request.IsHttps,
                SameSite = SameSiteMode.Strict,
                Path = ctx.Request.PathBase.HasValue ? ctx.Request.PathBase.Value : "/",
                Expires = DateTimeOffset.UtcNow.AddYears(1),
            });
            ctx.Response.Redirect(ctx.Request.PathBase + ctx.Request.Path);
            return;
        }
        var cookie = ctx.Request.Cookies["formaciones.kiosk"] ?? "";
        if (!CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(cookie), Encoding.UTF8.GetBytes(expected)))
        {
            ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
            await ctx.Response.WriteAsync("Acceso no autorizado.");
            return;
        }
        await next();
    });
}

app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        // Fuentes e imágenes casi nunca cambian; css/js llevan versión en la URL (asp-append-version).
        var p = ctx.Context.Request.Path.Value ?? "";
        if (p.Contains("/fonts/") || p.Contains("/img/"))
            ctx.Context.Response.Headers.CacheControl = "public,max-age=604800";
    }
});
app.UseRouting();

// Modo Windows sin la autenticación de Windows activa en IIS (o fuera de IIS): aviso claro en vez de un error 500.
if (adminOpt.IsWindows)
{
    app.Use(async (ctx, next) =>
    {
        if (ctx.Request.Path.StartsWithSegments("/admin", StringComparison.OrdinalIgnoreCase))
        {
            var schemes = ctx.RequestServices.GetRequiredService<Microsoft.AspNetCore.Authentication.IAuthenticationSchemeProvider>();
            if (await schemes.GetSchemeAsync(IISServerDefaults.AuthenticationScheme) == null)
            {
                ctx.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
                ctx.Response.ContentType = "text/plain; charset=utf-8";
                await ctx.Response.WriteAsync(
                    "El panel usa usuarios de Windows (Admin:Mode = Windows), pero la autenticación de Windows no está activa.\n" +
                    "En IIS: aplicación /formaciones > Autenticación > habilitar «Autenticación de Windows» (y dejar también la anónima), " +
                    "o vuelve a ejecutar deploy/install-iis.ps1 con -AdminGroup.");
                return;
            }
        }
        await next();
    });
}

app.UseAuthentication();
app.UseAuthorization();
app.MapControllerRoute("default", "{controller=Home}/{action=Index}/{id?}");
app.Run();
