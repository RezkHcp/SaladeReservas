using Formaciones.Models;

namespace Formaciones.Services;

/// <summary>
/// Formaciones de ejemplo para la primera puesta en marcha (App:SeedSampleData).
/// Se pueden borrar desde el panel de administración.
/// </summary>
public static class SampleData
{
    public static IEnumerable<Training> Create(DateOnly today)
    {
        // Siguiente día laborable a partir de hoy + n días
        string Day(int n)
        {
            var d = today.AddDays(n);
            while (d.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday) d = d.AddDays(1);
            return d.ToString("yyyy-MM-dd");
        }

        Training T(int day, string start, string end, string dept, string title, string trainer, string place,
                   string modality, int capacity, string description, params string[] people)
        {
            var t = new Training
            {
                Date = Day(day), Start = start, End = end, Department = dept, Title = title,
                Trainer = trainer, Location = place, Modality = modality, Capacity = capacity, Description = description,
            };
            foreach (var p in people)
                t.Registrations.Add(new Registration { Name = p, Source = "admin" });
            return t;
        }

        return new[]
        {
            T(-12, "10:00", "12:00", Departments.Architecture, "Introducción a la metodología BIM", "Laura Gómez", "Sala de formación", "Presencial", 16,
              "Conceptos básicos de BIM, niveles de desarrollo (LOD) y flujo de trabajo colaborativo entre disciplinas.",
              "Ana Ruiz", "Pablo Martín", "Elena Vidal", "Jorge Sanz"),
            T(-4, "16:00", "17:30", Departments.General, "Comunicación de proyectos con cliente", "Marta Sanz", "Online · Teams", "Online", 40,
              "Cómo presentar un proyecto: estructura del relato, soporte gráfico y gestión de preguntas.",
              "Lucía Pérez", "Daniel Ortega"),
            T(0, "09:30", "11:30", Departments.Architecture, "Revit avanzado: familias paramétricas", "Laura Gómez", "Sala de formación", "Presencial", 14,
              "Creación de familias paramétricas, parámetros compartidos y fórmulas. Buenas prácticas para la biblioteca de la oficina.",
              "Ana Ruiz", "Iván López", "Sara Molina", "Carlos Gil", "Marta Díaz", "Raúl Navarro", "Clara Romero", "Hugo Castro", "Nuria Santos"),
            T(2, "12:00", "14:00", Departments.Engineering, "Código Técnico: DB-HE 2026", "Pablo Ruiz", "Sala 2", "Híbrida", 20,
              "Novedades del Documento Básico de Ahorro de Energía y su aplicación en proyecto de edificación residencial.",
              "Jorge Sanz", "Elena Vidal", "Óscar Medina", "Paula Iglesias", "Alberto Vega", "Irene Cano"),
            T(5, "10:00", "13:00", Departments.Landscape, "Paisaje y gestión del agua", "Íñigo Vega", "Sala de formación", "Presencial", 18,
              "Sistemas urbanos de drenaje sostenible (SUDS), especies de bajo consumo hídrico y casos de proyecto.",
              "Lucía Pérez", "Marina Rubio", "Adrián Molina"),
            T(8, "15:30", "17:30", Departments.Architecture, "Rhino + Grasshopper para fachadas", "Sergio Blanco", "Aula técnica", "Presencial", 12,
              "Modelado paramétrico de fachadas: lamas, celosías y optimización de soleamiento.",
              "Iván López", "Sara Molina", "Hugo Castro", "Raúl Navarro", "Clara Romero", "Carlos Gil", "Nuria Santos", "Marta Díaz", "Ana Ruiz", "Pablo Martín", "Elena Vidal", "Daniel Ortega"),
            T(12, "09:00", "11:00", Departments.Engineering, "Estructuras de madera contralaminada (CLT)", "Pablo Ruiz", "Sala 2", "Presencial", 20,
              "Predimensionado, uniones y comportamiento frente al fuego de estructuras CLT en edificación en altura.",
              "Óscar Medina", "Alberto Vega"),
            T(16, "11:00", "12:30", Departments.General, "Sostenibilidad: certificaciones LEED, BREEAM y VERDE", "Marta Sanz", "Online · Teams", "Online", 60,
              "Comparativa de sistemas de certificación, créditos clave y cómo integrarlos desde el anteproyecto."),
            T(22, "10:00", "12:00", Departments.Landscape, "Urbanismo táctico y espacio público", "Íñigo Vega", "Sala de formación", "Presencial", 18,
              "Estrategias de intervención rápida y de bajo coste en el espacio público. Ejemplos nacionales e internacionales."),
        };
    }
}
