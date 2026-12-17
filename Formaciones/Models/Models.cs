using System.ComponentModel.DataAnnotations;

namespace Formaciones.Models;

public class AppOptions
{
    /// <summary>Nombre que se muestra en la cabecera.</summary>
    public string Title { get; set; } = "Formaciones";
    /// <summary>Zona horaria de la oficina (nombre de Windows; "Romance Standard Time" = Madrid).</summary>
    public string TimeZone { get; set; } = "Romance Standard Time";
    /// <summary>Archivo de datos (relativo a la carpeta de la aplicación).</summary>
    public string DataFile { get; set; } = "App_Data/formaciones.json";
    /// <summary>Crea formaciones de ejemplo la primera vez (si el archivo de datos no existe).</summary>
    public bool SeedSampleData { get; set; } = true;
    /// <summary>Días hacia atrás que se siguen mostrando en la tablet (formaciones ya realizadas).</summary>
    public int PastDays { get; set; } = 60;
    public int RefreshSeconds { get; set; } = 60;
    /// <summary>Sin tocar la pantalla este tiempo, se cierra todo y vuelve a la próxima formación.</summary>
    public int IdleSeconds { get; set; } = 60;
    /// <summary>En reposo, pasa a la siguiente formación cada N segundos (0 = desactivado).</summary>
    public int AutoplaySeconds { get; set; } = 12;
    /// <summary>Exigir correo electrónico al reservar.</summary>
    public bool RequireEmail { get; set; }
    /// <summary>Dominios de correo admitidos, separados por comas (vacío = cualquiera). Ej.: "hcp.es,hcp.com".</summary>
    public string EmailDomains { get; set; } = "";
    /// <summary>Minutos antes del inicio en que se cierran las inscripciones (0 = hasta la hora de inicio).</summary>
    public int CloseMinutesBefore { get; set; }
}

public static class Departments
{
    public const string Architecture = "architecture";
    public const string Landscape = "landscape";
    public const string Engineering = "engineering";
    public const string General = "general";

    /// <summary>Color por departamento (Manual de marca, 5.3): Lime, Violet, Pink. General = neutro.</summary>
    public static readonly IReadOnlyDictionary<string, string> Labels = new Dictionary<string, string>
    {
        [Architecture] = "Architecture",
        [Landscape] = "Landscape",
        [Engineering] = "Engineering",
        [General] = "General",
    };

    public static string Normalize(string? d) =>
        d != null && Labels.ContainsKey(d.Trim().ToLowerInvariant()) ? d.Trim().ToLowerInvariant() : General;
}

public static class Modalities
{
    public static readonly string[] All = { "Presencial", "Online", "Híbrida" };
    public static string Normalize(string? m) => All.FirstOrDefault(x => string.Equals(x, m?.Trim(), StringComparison.OrdinalIgnoreCase)) ?? All[0];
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
    public string Trainer { get; set; } = "";
    public string Location { get; set; } = "";
    public string Modality { get; set; } = "Presencial";
    public string Department { get; set; } = Departments.General;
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

    public static string NewId() => Guid.NewGuid().ToString("N")[..12];
}

public class Registration
{
    public string Id { get; set; } = Training.NewId();
    public string Name { get; set; } = "";
    public string Email { get; set; } = "";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    /// <summary>"tablet" o "admin".</summary>
    public string Source { get; set; } = "tablet";
}

/* ---------------- API de la tablet ---------------- */

public record TrainingDto(
    string Id, string Title, string Description, string Trainer, string Location, string Modality,
    string Department, string Date, string Start, string End,
    int Capacity, int Taken, string State, bool CanRegister);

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

    [StringLength(120)]
    public string? Email { get; set; }
}

public record RegisterResult(bool Success, string Message, TrainingDto? Training = null);

/* ---------------- Formularios de administración ---------------- */

public class TrainingForm : IValidatableObject
{
    public string? Id { get; set; }

    [Required(ErrorMessage = "Indica el título."), StringLength(140, MinimumLength = 3, ErrorMessage = "El título debe tener entre 3 y 140 caracteres.")]
    [Display(Name = "Título")]
    public string Title { get; set; } = "";

    [StringLength(1500, ErrorMessage = "La descripción admite como máximo 1500 caracteres.")]
    [Display(Name = "Descripción")]
    public string? Description { get; set; }

    [StringLength(100), Display(Name = "Imparte")]
    public string? Trainer { get; set; }

    [StringLength(100), Display(Name = "Lugar")]
    public string? Location { get; set; }

    [Display(Name = "Modalidad")]
    public string Modality { get; set; } = "Presencial";

    [Display(Name = "Departamento")]
    public string Department { get; set; } = Departments.General;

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

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (!DateOnly.TryParseExact(Date, "yyyy-MM-dd", out _))
            yield return new ValidationResult("El día no es válido.", new[] { nameof(Date) });
        var okS = TimeOnly.TryParseExact(Start, "HH:mm", out var s);
        var okE = TimeOnly.TryParseExact(End, "HH:mm", out var e);
        if (!okS) yield return new ValidationResult("La hora de inicio no es válida.", new[] { nameof(Start) });
        if (!okE) yield return new ValidationResult("La hora de fin no es válida.", new[] { nameof(End) });
        if (okS && okE && e <= s) yield return new ValidationResult("La hora de fin debe ser posterior a la de inicio.", new[] { nameof(End) });
    }
}

public class LoginForm
{
    public string Password { get; set; } = "";
    public string? ReturnUrl { get; set; }
}
