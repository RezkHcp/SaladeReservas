using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;
using Formaciones.Models;

namespace Formaciones.Services;

/// <summary>
/// Imágenes subidas desde el panel (fotos de portada y logos de las empresas).
///  - Solo JPEG, PNG y WebP, comprobando el contenido real del archivo (no la extensión).
///    No se admite SVG: puede contener código.
///  - Cada imagen se guarda con un nombre aleatorio nuevo y nunca se modifica, así la tablet
///    puede guardarla en caché indefinidamente.
///  - Las que ya no usa ninguna formación se borran (<see cref="Cleanup"/>).
/// </summary>
public partial class MediaStore
{
    private readonly ILogger<MediaStore> _log;
    private readonly long _maxBytes;

    public string Dir { get; }

    [GeneratedRegex(@"^[a-f0-9]{32}\.(jpg|png|webp)$")]
    private static partial Regex NameRx();

    public MediaStore(IOptions<AppOptions> opt, IWebHostEnvironment env, ILogger<MediaStore> log)
    {
        _log = log;
        var dir = opt.Value.MediaDir;
        Dir = Path.IsPathRooted(dir) ? dir : Path.Combine(env.ContentRootPath, dir);
        Directory.CreateDirectory(Dir);
        _maxBytes = Math.Clamp(opt.Value.MaxImageMb, 1, 50) * 1024L * 1024L;
    }

    public static bool IsValidName(string? name) => name != null && NameRx().IsMatch(name);

    /// <summary>Ruta física de una imagen, o null si el nombre no es válido o no existe.</summary>
    public string? PathOf(string name)
    {
        if (!IsValidName(name)) return null;
        var p = Path.Combine(Dir, name);
        return File.Exists(p) ? p : null;
    }

    public static string ContentType(string name) => Path.GetExtension(name) switch
    {
        ".png" => "image/png",
        ".webp" => "image/webp",
        _ => "image/jpeg",
    };

    private static string? Sniff(ReadOnlySpan<byte> h)
    {
        if (h.Length >= 3 && h[0] == 0xFF && h[1] == 0xD8 && h[2] == 0xFF) return "jpg";
        if (h.Length >= 8 && h[..8].SequenceEqual(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A })) return "png";
        if (h.Length >= 12 && h[..4].SequenceEqual("RIFF"u8) && h[8..12].SequenceEqual("WEBP"u8)) return "webp";
        return null;
    }

    /// <summary>Guarda una imagen subida. Devuelve (nombre, null) o (null, mensaje de error).</summary>
    public async Task<(string? Name, string? Error)> SaveAsync(IFormFile file, string what, CancellationToken ct)
    {
        if (file.Length == 0) return (null, $"La imagen de {what} está vacía.");
        if (file.Length > _maxBytes) return (null, $"La imagen de {what} pesa más de {_maxBytes / 1024 / 1024} MB.");

        await using var ms = new MemoryStream();
        await file.CopyToAsync(ms, ct);
        var bytes = ms.ToArray();
        var ext = Sniff(bytes);
        if (ext == null) return (null, $"La imagen de {what} debe ser JPG, PNG o WebP.");

        var name = Guid.NewGuid().ToString("N") + "." + ext;
        await File.WriteAllBytesAsync(Path.Combine(Dir, name), bytes, ct);
        return (name, null);
    }

    /// <summary>Copia una imagen incluida en la aplicación (datos de ejemplo).</summary>
    public string? Import(string sourcePath)
    {
        try
        {
            var bytes = File.ReadAllBytes(sourcePath);
            var ext = Sniff(bytes);
            if (ext == null) return null;
            var name = Guid.NewGuid().ToString("N") + "." + ext;
            File.WriteAllBytes(Path.Combine(Dir, name), bytes);
            return name;
        }
        catch (Exception ex)
        {
            _log.LogWarning(ex, "No se pudo copiar la imagen de ejemplo {File}", sourcePath);
            return null;
        }
    }

    /// <summary>
    /// Borra las imágenes que ya no usa ninguna formación. Se respetan las de los últimos minutos
    /// (pueden pertenecer a un formulario que se está guardando en ese momento).
    /// </summary>
    public void Cleanup(IReadOnlySet<string> inUse)
    {
        try
        {
            foreach (var f in Directory.EnumerateFiles(Dir))
            {
                var name = Path.GetFileName(f);
                if (!IsValidName(name) || inUse.Contains(name)) continue;
                if (File.GetLastWriteTimeUtc(f) > DateTime.UtcNow.AddMinutes(-10)) continue;
                File.Delete(f);
            }
        }
        catch (Exception ex)
        {
            _log.LogWarning(ex, "No se pudieron limpiar las imágenes sin uso");
        }
    }
}
