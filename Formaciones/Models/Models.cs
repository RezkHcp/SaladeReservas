using System.ComponentModel.DataAnnotations;

namespace Formaciones.Models;

public class AppOptions
{
    /// <summary>Nombre que se muestra en la cabecera.</summary>
    public string Title { get; set; } = "Formaciones";
    /// <summary>Sala donde se imparten las formaciones (se propone al crear una formación nueva).</summary>
    public string Room { get; set; } = "Sala de formación";
    /// <summary>Zona horaria de la oficina (nombre de Windows; "Romance Standard Time" = Madrid).</summary>
    public string TimeZone { get; set; } = "Romance Standard Time";
    /// <summary>Archivo de datos (relativo a la carpeta de la aplicación).</summary>
    public string DataFile { get; set; } = "App_Data/formaciones.json";
    /// <summary>Carpeta de las imágenes subidas (portadas y logos).</summary>
    public string MediaDir { get; set; } = "App_Data/media";
    /// <summary>Crea formaciones de ejemplo la primera vez (si el archivo de datos no existe).</summary>
    public bool SeedSampleData { get; set; } = true;
    /// <summary>Días hacia atrás que se siguen mostrando en la tablet (formaciones ya realizadas).</summary>
    public int PastDays { get; set; } = 30;
    public int RefreshSeconds { get; set; } = 60;
    /// <summary>Sin tocar la pantalla este tiempo, se cierra todo y vuelve a la próxima formación.</summary>
    public int IdleSeconds { get; set; } = 60;
    /// <summary>En reposo, pasa a la siguiente formación cada N segundos (0 = desactivado).</summary>
    public int AutoplaySeconds { get; set; } = 10;
    /// <summary>Dominios de correo admitidos, separados por comas (vacío = cualquiera). Ej.: "hcp.es,hcp.com".</summary>
    public string EmailDomains { get; set; } = "";
    /// <summary>Minutos antes del inicio en que se cierran las inscripciones (0 = hasta la hora de inicio).</summary>
    public int CloseMinutesBefore { get; set; }
    /// <summary>Tamaño máximo de cada imagen subida, en MB.</summary>
    public int MaxImageMb { get; set; } = 8;
    /// <summary>Página pública de cada formación (/f/{id}) para compartir el enlace por correo o con un QR.</summary>
    public bool PublicLinks { get; set; } = true;
    /// <summary>Dirección con la que se construyen los enlaces que se comparten (vacío = la que usa el panel).
    /// Ej.: "https://formacion.hcp.es/formaciones".</summary>
    public string PublicUrl { get; set; } = "";
}

/// <summary>Acceso al panel de gestión.</summary>
public class AdminOptions
{
    /// <summary>"Windows" (usuarios del dominio, recomendado en IIS) o "Password" (contraseña única).</summary>
    public string Mode { get; set; } = "Password";
    /// <summary>Modo Windows: grupos con acceso, separados por comas. Ej.: "HCP\Formacion-Gestores".</summary>
    public string Groups { get; set; } = "";
    /// <summary>Modo Windows: usuarios con acceso aunque no estén en los grupos. Ej.: "HCP\mgarcia".</summary>
    public string Users { get; set; } = "";
    /// <summary>Modo Password: contraseña del panel.</summary>
    public string Password { get; set; } = "";

    public bool IsWindows => string.Equals(Mode, "Windows", StringComparison.OrdinalIgnoreCase);

    public static string[] List(string s) =>
        s.Split(new[] { ',', ';' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
}

/* ---------------- Datos persistidos ---------------- */

public class StoreData
{
    public int Version { get; set; }
    public List<Training> Trainings { get; set; } = new();
}

public class Training
{
    public string Id { get; set; } = NewId();
    public string Title { get; set; } = "";
    public string Description { get; set; } = "";
    /// <summary>Empresa colaboradora que organiza e imparte la formación.</summary>
    public string Company { get; set; } = "";
    /// <summary>Web oficial de la empresa colaboradora (opcional, https://…).</summary>
    public string Website { get; set; } = "";
    /// <summary>Ya no se usa (se conserva para leer datos antiguos).</summary>
    public string Trainer { get; set; } = "";
    /// <summary>Sala (por defecto App:Room).</summary>
    public string Location { get; set; } = "";
    /// <summary>Foto de portada propia en la carpeta de imágenes (vacío = ilustración del tema).</summary>
    public string Cover { get; set; } = "";
    /// <summary>Ilustración de portada: "" = automática según el título, "none" = sin imagen, o la clave de un tema.</summary>
    public string Theme { get; set; } = "";
    /// <summary>Archivo del logo de la empresa en la carpeta de imágenes (vacío = sin logo).</summary>
    public string Logo { get; set; } = "";
    /// <summary>Día en hora de la oficina, yyyy-MM-dd.</summary>
    public string Date { get; set; } = "";
    /// <summary>HH:mm (hora de la oficina).</summary>
    public string Start { get; set; } = "09:00";
    public string End { get; set; } = "10:00";
    public int Capacity { get; set; } = 20;
    public bool Published { get; set; } = true;
    public List<Registration> Registrations { get; set; } = new();
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
    /// <summary>Quién hizo el último cambio desde el panel (usuario de Windows o "admin").</summary>
    public string UpdatedBy { get; set; } = "";

    public static string NewId() => Guid.NewGuid().ToString("N")[..12];
}

public class Registration
{
    public string Id { get; set; } = Training.NewId();
    public string Name { get; set; } = "";
    public string Email { get; set; } = "";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    /// <summary>"tablet", "web" (enlace compartido) o "admin".</summary>
    public string Source { get; set; } = "tablet";
}

/* ---------------- API de la tablet ---------------- */

/// <param name="Cover">Ruta de la portada relativa a la aplicación (foto propia o ilustración del tema), o null.</param>
/// <param name="Logo">Ruta del logo relativa a la aplicación, o null.</param>
/// <param name="Website">Web oficial de la empresa, o null.</param>
public record TrainingDto(
    string Id, string Title, string Description, string Company, string? Website, string Location,
    string? Cover, string? Logo, string Date, string Start, string End,
    int Capacity, int Taken, string State, bool CanRegister, bool CanCancel);

public class FeedDto
{
    public string Version { get; set; } = "";
    public int DataVersion { get; set; }
    /// <summary>Instante actual del servidor (ms Unix, UTC).</summary>
    public long NowMs { get; set; }
    /// <summary>Desfase UTC de la zona de la oficina ahora mismo (minutos).</summary>
    public int UtcOffsetMinutes { get; set; }
    public string Today { get; set; } = "";
    public List<TrainingDto> Items { get; set; } = new();
}

public class RegisterRequest
{
    [Required, StringLength(80, MinimumLength = 3)]
    public string Name { get; set; } = "";

    [Required, StringLength(120)]
    public string Email { get; set; } = "";
}

public class CancelRequest
{
    [Required, StringLength(120)]
    public string Email { get; set; } = "";
}

public record RegisterResult(bool Success, string Message, TrainingDto? Training = null);

/* ---------------- Formularios de administración ---------------- */

public class TrainingForm : IValidatableObject
{
    public string? Id { get; set; }

    [Required(ErrorMessage = "Indica el título."), StringLength(140, MinimumLength = 3, ErrorMessage = "El título debe tener entre 3 y 140 caracteres.")]
    [Display(Name = "Título")]
    public string Title { get; set; } = "";

    [Required(ErrorMessage = "Indica la empresa que organiza la formación."), StringLength(80, ErrorMessage = "El nombre de la empresa admite como máximo 80 caracteres.")]
    [Display(Name = "Empresa organizadora")]
    public string Company { get; set; } = "";

    [StringLength(200, ErrorMessage = "La dirección web admite como máximo 200 caracteres.")]
    [Display(Name = "Web de la empresa")]
    public string? Website { get; set; }

    [StringLength(1500, ErrorMessage = "La descripción admite como máximo 1500 caracteres.")]
    [Display(Name = "Descripción")]
    public string? Description { get; set; }

    [StringLength(100), Display(Name = "Sala")]
    public string? Location { get; set; }

    [Required(ErrorMessage = "Indica el día."), Display(Name = "Día")]
    public string Date { get; set; } = "";

    [Required(ErrorMessage = "Indica la hora de inicio."), Display(Name = "Inicio")]
    public string Start { get; set; } = "09:00";

    [Required(ErrorMessage = "Indica la hora de fin."), Display(Name = "Fin")]
    public string End { get; set; } = "10:00";

    [Range(1, 500, ErrorMessage = "Las plazas deben estar entre 1 y 500."), Display(Name = "Plazas")]
    public int Capacity { get; set; } = 20;

    [Display(Name = "Visible en la tablet")]
    public bool Published { get; set; } = true;

    /* Imágenes: el archivo nuevo (si se sube), el actual y la orden de quitarlo */
    public IFormFile? CoverFile { get; set; }
    public IFormFile? LogoFile { get; set; }
    public string? Cover { get; set; }
    public string? Logo { get; set; }
    public bool RemoveCover { get; set; }
    /// <summary>"" = automático, "none" = sin imagen, o la clave de un tema.</summary>
    public string? Theme { get; set; }
    public bool RemoveLogo { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (!DateOnly.TryParseExact(Date, "yyyy-MM-dd", out _))
            yield return new ValidationResult("El día no es válido.", new[] { nameof(Date) });
        var okS = TimeOnly.TryParseExact(Start, "HH:mm", out var s);
        var okE = TimeOnly.TryParseExact(End, "HH:mm", out var e);
        if (!okS) yield return new ValidationResult("La hora de inicio no es válida.", new[] { nameof(Start) });
        if (!okE) yield return new ValidationResult("La hora de fin no es válida.", new[] { nameof(End) });
        if (okS && okE && e <= s) yield return new ValidationResult("La hora de fin debe ser posterior a la de inicio.", new[] { nameof(End) });
        if (!string.IsNullOrWhiteSpace(Website) && NormalizeUrl(Website) == null)
            yield return new ValidationResult("La web de la empresa no es una dirección válida (ej. https://www.empresa.com).", new[] { nameof(Website) });
    }

    /// <summary>"empresa.com" → "https://empresa.com". Solo http(s) con un dominio; null si no es válida.</summary>
    public static string? NormalizeUrl(string? s)
    {
        s = (s ?? "").Trim();
        if (s.Length == 0) return "";
        if (!s.Contains("://")) s = "https://" + s;
        if (!Uri.TryCreate(s, UriKind.Absolute, out var u) || (u.Scheme != "https" && u.Scheme != "http")
            || !u.Host.Contains('.') || u.Host.StartsWith('.') || u.Host.EndsWith('.') || !string.IsNullOrEmpty(u.UserInfo)) return null;
        return u.AbsoluteUri.TrimEnd('/');
    }
}

public class LoginForm
{
    public string Password { get; set; } = "";
    public string? ReturnUrl { get; set; }
}
