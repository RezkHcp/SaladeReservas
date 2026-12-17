using System.Text.RegularExpressions;
using Formaciones.Models;

namespace Formaciones.Services;

/// <summary>
/// Portadas automáticas: cada tema tiene una ilustración (wwwroot/img/themes/{clave}.jpg) y unas palabras clave.
/// Si la formación no tiene foto propia, se usa la ilustración del tema elegido en el panel o, en «Automático»,
/// la del tema cuyas palabras aparezcan más en el título y la descripción.
/// </summary>
public static class Themes
{
    public record Theme(string Key, string Label, string[] Words);

    /// <summary>Tema elegido «Sin imagen»: tarjeta con el color de la marca.</summary>
    public const string None = "none";
    public const string General = "general";

    public static readonly Theme[] All =
    {
        new("bim", "BIM y modelado", new[] { "bim", "revit", "archicad", "ifc", "lod", "navisworks", "modelado", "familias", "modelo digital", "gemelo digital", "coordinacion", "cde", "iso 19650" }),
        new("parametrico", "Diseño paramétrico", new[] { "parametric", "grasshopper", "rhino", "dynamo", "computacional", "algoritm", "generativo", "programacion", "python" }),
        new("visualizacion", "Visualización y render", new[] { "render", "visualizacion", "twinmotion", "enscape", "lumion", "v-ray", "vray", "realidad virtual", "realidad aumentada", "infografia", "imagen", "fotografia", "video", "presentacion", "presentar", "comunicar", "comunicacion", "grafic", "dibujo", "croquis" }),
        new("fachadas", "Fachadas y envolvente", new[] { "fachada", "envolvente", "muro cortina", "vidrio", "carpinteria", "cerramiento", "lamas", "celosia", "ventana" }),
        new("energia", "Energía e instalaciones", new[] { "energia", "energetic", "db-he", "eficiencia", "passivhaus", "climatizacion", "instalaciones", "fotovoltaic", "solar", "aerotermia", "ventilacion", "mep", "hvac", "termic" }),
        new("sostenibilidad", "Sostenibilidad", new[] { "sostenib", "leed", "breeam", "verde", "well", "carbono", "ciclo de vida", "acv", "circular", "huella", "descarboniz", "cubierta vegetal", "ods" }),
        new("madera", "Madera", new[] { "madera", "clt", "contralaminad", "timber", "glulam", "laminada" }),
        new("estructuras", "Estructuras", new[] { "estructur", "hormigon", "acero", "calculo", "cimentacion", "sismic", "forjado", "pilares", "cype", "pretensad" }),
        new("obra", "Obra y gestión", new[] { "obra", "construccion", "direccion de obra", "gestion", "presupuesto", "mediciones", "presto", "planificacion", "licitacion", "contrato", "seguridad y salud", "project management", "lean" }),
        new("interiorismo", "Interiorismo", new[] { "interior", "mobiliario", "iluminacion", "acabados", "materiales", "retail", "workplace", "oficina", "color", "textil" }),
        new("paisaje", "Paisaje y agua", new[] { "paisaj", "jardin", "agua", "suds", "drenaje", "vegetacion", "especies", "riego", "naturaleza", "biodiversidad" }),
        new("urbanismo", "Urbanismo y ciudad", new[] { "urbanis", "ciudad", "espacio publico", "movilidad", "planeamiento", "urbano", "barrio", "regeneracion", "calle", "plaza" }),
        new(General, "General (arquitectura)", Array.Empty<string>()),
    };

    private static readonly Dictionary<string, Theme> ByKey = All.ToDictionary(t => t.Key);

    public static bool IsValid(string? key) => key != null && (key == None || ByKey.ContainsKey(key));
    public static string Label(string key) => key == None ? "Sin imagen (color de la marca)" : ByKey.TryGetValue(key, out var t) ? t.Label : key;

    /// <summary>
    /// Tema más probable según el texto: cuenta las palabras clave (las del título valen el doble).
    /// Hace falta al menos una en el título o dos en la descripción; si no, «General».
    /// </summary>
    public static string Detect(string? title, string? description)
    {
        var t = " " + TrainingService.Key(title ?? "") + " ";
        var d = " " + TrainingService.Key(description ?? "") + " ";
        string best = General; var bestScore = 1;
        foreach (var th in All)
        {
            var score = th.Words.Sum(w => 2 * Count(t, w) + Count(d, w));
            if (score > bestScore) { best = th.Key; bestScore = score; }
        }
        return best;
    }

    private static int Count(string text, string word) =>
        Regex.Matches(text, @"(?<![\p{L}\p{N}])" + Regex.Escape(word)).Count;

    /// <summary>Tema efectivo de una formación: el elegido o, si es automático, el detectado.</summary>
    public static string Resolve(string? chosen, string? title, string? description) =>
        IsValid(chosen) ? chosen! : Detect(title, description);

    /// <summary>
    /// Portada (ruta relativa a la aplicación): la foto propia si la hay; si no, la ilustración del tema;
    /// null = sin imagen (la tablet usa el color de la marca).
    /// </summary>
    public static string? CoverUrl(Training t)
    {
        if (!string.IsNullOrEmpty(t.Cover)) return "media/" + t.Cover;
        var key = Resolve(t.Theme, t.Title, t.Description);
        return key == None ? null : $"img/themes/{key}.jpg";
    }

    /// <summary>Palabras clave de cada tema, para que el panel muestre el tema detectado mientras se escribe.</summary>
    public static Dictionary<string, string[]> WordMap() => All.ToDictionary(t => t.Key, t => t.Words);
}
