using System.Globalization;
using System.Text;
using Formaciones.Models;

namespace Formaciones.Services;

/// <summary>
/// Formaciones de ejemplo para la primera puesta en marcha (App:SeedSampleData).
/// Las empresas son ficticias. Se pueden borrar desde el panel de gestión.
/// </summary>
public static class SampleData
{
    /// <param name="image">Copia un logo de wwwroot/img/sample a la carpeta de imágenes y devuelve su nombre.</param>
    public static IEnumerable<Training> Create(DateOnly today, string room, Func<string, string> image)
    {
        // Siguiente día laborable a partir de hoy + n días
        string Day(int n)
        {
            var d = today.AddDays(n);
            while (d.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday) d = d.AddDays(1);
            return d.ToString("yyyy-MM-dd");
        }

        var logos = new Dictionary<string, string>();
        string Logo(string file) => logos.TryGetValue(file, out var n) ? n : logos[file] = image(file);

        // Webs ficticias (dominio reservado .example: no llevan a ningún sitio real)
        var webs = new Dictionary<string, string>
        {
            ["Lumen BIM Lab"] = "https://www.lumenbim.example",
            ["Norte Ingeniería"] = "https://norte-ingenieria.example",
            ["Atlas Paisaje"] = "https://atlaspaisaje.example",
            ["Madera Viva"] = "https://maderaviva.example",
        };

        // Sin foto de portada: cada formación usa la ilustración de su tema (detectado por el título)
        Training T(int day, string start, string end, string title, string company, string logo,
                   int capacity, string description, params string[] people)
        {
            var t = new Training
            {
                Date = Day(day), Start = start, End = end, Title = title, Company = company,
                Location = room, Capacity = capacity, Description = description,
                Logo = logo == "" ? "" : Logo(logo), UpdatedBy = "ejemplo",
                Website = webs.TryGetValue(company, out var w) ? w : "",
            };
            foreach (var p in people)
                t.Registrations.Add(new Registration { Name = p, Email = Email(p), Source = "admin" });
            return t;
        }

        return new[]
        {
            T(-12, "10:00", "12:00", "Introducción a la metodología BIM", "Lumen BIM Lab", "logo-lumen.png", 16,
              "Conceptos básicos de BIM, niveles de desarrollo (LOD) y flujo de trabajo colaborativo entre disciplinas.",
              "Ana Ruiz", "Pablo Martín", "Elena Vidal", "Jorge Sanz"),
            T(-4, "16:00", "17:30", "Comunicar el proyecto al cliente", "Relato Estudio", "", 20,
              "Cómo presentar un proyecto: estructura del relato, soporte gráfico y gestión de preguntas.",
              "Lucía Pérez", "Daniel Ortega"),
            T(0, "09:30", "11:30", "Revit avanzado: familias paramétricas", "Lumen BIM Lab", "logo-lumen.png", 14,
              "Creación de familias paramétricas, parámetros compartidos y fórmulas. Buenas prácticas para la biblioteca de la oficina.",
              "Ana Ruiz", "Iván López", "Sara Molina", "Carlos Gil", "Marta Díaz", "Raúl Navarro", "Clara Romero", "Hugo Castro", "Nuria Santos"),
            T(2, "12:00", "14:00", "Código Técnico: DB-HE 2026", "Norte Ingeniería", "logo-norte.png", 20,
              "Novedades del Documento Básico de Ahorro de Energía y su aplicación en proyecto de edificación residencial.",
              "Jorge Sanz", "Elena Vidal", "Óscar Medina", "Paula Iglesias", "Alberto Vega", "Irene Cano"),
            T(5, "10:00", "13:00", "Paisaje y gestión del agua", "Atlas Paisaje", "logo-atlas.png", 18,
              "Sistemas urbanos de drenaje sostenible (SUDS), especies de bajo consumo hídrico y casos de proyecto.",
              "Lucía Pérez", "Marina Rubio", "Adrián Molina"),
            T(8, "15:30", "17:30", "Rhino + Grasshopper para fachadas", "Estudio Cierzo", "logo-cierzo.png", 12,
              "Modelado paramétrico de fachadas: lamas, celosías y optimización de soleamiento.",
              "Iván López", "Sara Molina", "Hugo Castro", "Raúl Navarro", "Clara Romero", "Carlos Gil", "Nuria Santos", "Marta Díaz", "Ana Ruiz", "Pablo Martín", "Elena Vidal", "Daniel Ortega"),
            T(12, "09:00", "11:00", "Estructuras de madera contralaminada (CLT)", "Madera Viva", "logo-madera.png", 20,
              "Predimensionado, uniones y comportamiento frente al fuego de estructuras CLT en edificación en altura.",
              "Óscar Medina", "Alberto Vega"),
            T(16, "11:00", "12:30", "Certificaciones LEED, BREEAM y VERDE", "Norte Ingeniería", "logo-norte.png", 24,
              "Comparativa de sistemas de certificación, créditos clave y cómo integrarlos desde el anteproyecto."),
            T(22, "10:00", "12:00", "Urbanismo táctico y espacio público", "Plaza Común", "logo-plaza.png", 18,
              "Estrategias de intervención rápida y de bajo coste en el espacio público. Ejemplos nacionales e internacionales."),
        };
    }

    private static string Email(string name)
    {
        var n = name.ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder();
        foreach (var c in n)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark) continue;
            sb.Append(c == ' ' ? '.' : c);
        }
        return sb + "@ejemplo.com";
    }
}
