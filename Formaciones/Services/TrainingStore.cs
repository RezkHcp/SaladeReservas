using System.Text.Json;
using Microsoft.Extensions.Options;
using Formaciones.Models;

namespace Formaciones.Services;

/// <summary>
/// Almacén de formaciones e inscripciones en un archivo JSON del servidor (sin base de datos).
///  - Todas las operaciones se serializan con un semáforo: dos tablets/usuarios no pueden ocupar
///    la misma última plaza (por eso el Application Pool de IIS usa un solo proceso).
///  - Cada cambio se aplica sobre una copia y se escribe de forma atómica (archivo temporal + Replace),
///    conservando la versión anterior como .bak. Si algo falla, el estado en memoria no cambia.
/// </summary>
public class TrainingStore
{
    private static readonly JsonSerializerOptions Json = new() { WriteIndented = true };

    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly ILogger<TrainingStore> _log;
    private StoreData _data;

    public string FilePath { get; }

    public TrainingStore(IOptions<AppOptions> opt, IWebHostEnvironment env, MediaStore media, ILogger<TrainingStore> log)
    {
        _log = log;
        var file = opt.Value.DataFile;
        FilePath = Path.IsPathRooted(file) ? file : Path.Combine(env.ContentRootPath, file);
        Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);

        var loaded = TryLoad(FilePath) ?? TryLoad(FilePath + ".bak");
        if (loaded != null)
        {
            _data = loaded;
        }
        else if (File.Exists(FilePath))
        {
            // Archivo dañado y sin copia válida: no se sobrescribe; se aparta para revisarlo.
            var broken = FilePath + ".damaged-" + DateTime.UtcNow.ToString("yyyyMMddHHmmss");
            File.Move(FilePath, broken);
            _log.LogError("No se pudo leer {File}. Se ha apartado como {Broken} y se empieza vacío.", FilePath, broken);
            _data = new StoreData();
            Save(_data);
        }
        else
        {
            _data = new StoreData();
            if (opt.Value.SeedSampleData)
            {
                var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, Zone(opt.Value.TimeZone)));
                var sampleDir = Path.Combine(env.WebRootPath, "img", "sample");
                _data.Trainings.AddRange(SampleData.Create(today, opt.Value.Room,
                    file => media.Import(Path.Combine(sampleDir, file)) ?? ""));
            }
            Save(_data);
        }
    }

    private static TimeZoneInfo Zone(string id)
    {
        try { return TimeZoneInfo.FindSystemTimeZoneById(id); } catch { return TimeZoneInfo.Utc; }
    }

    private StoreData? TryLoad(string path)
    {
        try
        {
            if (!File.Exists(path)) return null;
            using var fs = File.OpenRead(path);
            return JsonSerializer.Deserialize<StoreData>(fs, Json);
        }
        catch (Exception ex)
        {
            _log.LogWarning(ex, "No se pudo leer {File}", path);
            return null;
        }
    }

    private void Save(StoreData data)
    {
        var tmp = FilePath + ".tmp";
        using (var fs = new FileStream(tmp, FileMode.Create, FileAccess.Write, FileShare.None))
        {
            JsonSerializer.Serialize(fs, data, Json);
            fs.Flush(true);
        }
        if (File.Exists(FilePath)) File.Replace(tmp, FilePath, FilePath + ".bak", ignoreMetadataErrors: true);
        else File.Move(tmp, FilePath);
    }

    private static StoreData Clone(StoreData d) =>
        JsonSerializer.Deserialize<StoreData>(JsonSerializer.SerializeToUtf8Bytes(d, Json), Json)!;

    /// <summary>Lectura: la proyección se ejecuta dentro del bloqueo y debe devolver objetos nuevos.</summary>
    public async Task<T> ReadAsync<T>(Func<StoreData, T> query, CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try { return query(_data); }
        finally { _gate.Release(); }
    }

    /// <summary>
    /// Escritura: <paramref name="mutate"/> recibe una copia de los datos y devuelve (guardar, resultado).
    /// Solo si pide guardar se escribe el archivo y se publica la copia.
    /// </summary>
    public async Task<T> WriteAsync<T>(Func<StoreData, (bool save, T result)> mutate, CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            var copy = Clone(_data);
            var (save, result) = mutate(copy);
            if (save)
            {
                copy.Version++;
                Save(copy);
                _data = copy;
            }
            return result;
        }
        finally { _gate.Release(); }
    }
}
