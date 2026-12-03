"""Monta el vídeo final: toma grabada + voz en off + música con ducking + tablet enmarcada + subtítulos.
Uso: python3 montar.py   (lee build/raw.mp4, build/marcas.json, build/musica2.wav, voz/*.mp3)"""
import json, subprocess, os, re

os.chdir(os.path.dirname(os.path.abspath(__file__)))
os.makedirs('salida', exist_ok=True)
M = {k: v / 1000 for k, v in json.load(open('build/marcas.json')).items()}
O = 0.33                                  # desfase grabación (ffmpeg arranca antes que el script)
B = M['start'] + O - 0.2                  # inicio del corte
E = M['end'] + O                          # fin del corte
T = E - B
rel = lambda k: M[k] + O - B
# Tramo de la tablet sin voz (escribiendo con el teclado táctil): se acelera
SPEED = 2.0
_d08 = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', 'voz/10.mp3']))
S1, S2 = rel('v10') + _d08 + 0.3, rel('v11') - 0.8
cut = (S2 - S1) * (1 - 1 / SPEED)
def tmap(t):
    if t <= S1: return t
    if t >= S2: return t - cut
    return S1 + (t - S1) / SPEED
T2 = T - cut

TXT = {}
for blk in re.findall(r'\*\*(\d\d)\.mp3\*\*\n(.+)', open('voz/GUION_VOZ_ELEVENLABS.md', encoding='utf-8').read()):
    TXT[blk[0]] = blk[1].strip()
dur = lambda n: float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'voz/{n}.mp3']))

# ---------- Subtítulos (ASS) ----------
def ts(s):
    h = int(s // 3600); m = int(s % 3600 // 60); return f'{h}:{m:02d}:{s % 60:05.2f}'
def wrap(t, n=58):
    if len(t) <= n: return t
    words = t.split(); best = None
    for i in range(1, len(words)):
        a, b = ' '.join(words[:i]), ' '.join(words[i:])
        sc = abs(len(a) - len(b))
        if best is None or sc < best[0]: best = (sc, a + r'\N' + b)
    return best[1]
ass = ['[Script Info]', 'ScriptType: v4.00+', 'PlayResX: 1920', 'PlayResY: 1080', 'WrapStyle: 2', '',
       '[V4+ Styles]',
       'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
       'Style: Sub,Inter,48,&H00FFFFFF,&H00FFFFFF,&H30000000,&H90000000,0,0,0,0,100,100,0.2,0,1,3.2,2,2,200,200,64,1',
       '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text']
voices = []
for i in range(1, 13):
    n = f'{i:02d}'; st = tmap(rel('v' + n)); d = dur(n)
    voices.append((n, st))
    top = '{\\an8}' if n in ('05', '10') else ''      # «…parte inferior de la pantalla»: el subtítulo arriba para no tapar el botón
    ass.append(f'Dialogue: 0,{ts(st)},{ts(st + d + 0.25)},Sub,,0,0,0,,{top}{{\\blur0.8}}{wrap(TXT[n])}')
open('build/subs.ass', 'w', encoding='utf-8').write('\n'.join(ass) + '\n')

# SRT aparte
srt = []
for k, (n, st) in enumerate(voices, 1):
    a, b = st, st + dur(n) + 0.25
    f = lambda s: f'{int(s // 3600):02d}:{int(s % 3600 // 60):02d}:{int(s % 60):02d},{int(s * 1000 % 1000):03d}'
    srt.append(f'{k}\n{f(a)} --> {f(b)}\n{TXT[n]}\n')
open('salida/Tutorial_Sala_Reuniones_HCP.srt', 'w', encoding='utf-8').write('\n'.join(srt))

# ---------- Filtros ----------
ta, tb = rel('tabStart') - 0.45, rel('tabEnd')
# La música tiene que durar al menos lo que el vídeo: si se queda corta (p. ej. tras añadir escenas), se regenera
_mus = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', 'build/musica2.wav']))
if _mus < T2 + 6:
    subprocess.run(['python3', 'musica2.py', str(int(T2 + 12)), 'build/musica2.wav'], check=True)
inputs = ['-ss', f'{B:.3f}', '-t', f'{T:.3f}', '-i', 'build/raw.mp4', '-i', 'build/musica2.wav']
for n, _ in voices: inputs += ['-i', f'voz/{n}.mp3']
inputs += ['-loop', '1', '-framerate', '30', '-i', 'build/tablet_marco.png']   # marco de tablet (esquinas redondeadas, cámara y soporte)
MARCO = len(voices) + 2
fc = [
    # tablet: se reduce y se enmarca como un dispositivo sobre fondo claro
    f'[0:v]split=2[v0][v1]',
    f'[v1]scale=1552:873[tab]',
    f'color=c=0xE9E9E9:s=1920x1080:r=30:d={T:.3f}[bg]',
    f'[bg][tab]overlay=184:95[dev]',
    f'[dev][{MARCO}:v]overlay=0:0:shortest=1[devb]',
    f"[v0][devb]overlay=0:0:enable='between(t,{ta:.3f},{tb:.3f})'[vt]",
    f'[vt]split=3[p1][p2][p3]',
    f'[p1]trim=0:{S1:.3f},setpts=PTS-STARTPTS[q1]',
    f'[p2]trim={S1:.3f}:{S2:.3f},setpts=(PTS-STARTPTS)/{SPEED}[q2]',
    f'[p3]trim={S2:.3f},setpts=PTS-STARTPTS[q3]',
    f'[q1][q2][q3]concat=n=3:v=1:a=0[vs]',
    f"[vs]subtitles=build/subs.ass:fontsdir=site/assets/fonts,fade=t=in:st=0:d=0.6,fade=t=out:st={T2 - 1.2:.3f}:d=1.2,format=yuv420p[vout]",
]
vl = []
for k, (n, st) in enumerate(voices):
    ms = int(st * 1000)
    fc.append(f'[{k + 2}:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay={ms}|{ms},apad[a{n}]')
    vl.append(f'[a{n}]')
fc.append(f"{''.join(vl)}amix=inputs={len(vl)}:normalize=0,atrim=0:{T2:.3f},volume=1.0[voz]")
fc.append('[voz]asplit=2[voz1][vozsc]')
fc.append(f'[1:a]atrim=0:{T2:.3f},volume=0.55[mus]')
fc.append('[mus][vozsc]sidechaincompress=threshold=0.03:ratio=3:attack=60:release=700[musd]')
fc.append(f'[voz1][musd]amix=inputs=2:normalize=0,afade=t=out:st={T2 - 1.5:.3f}:d=1.5,loudnorm=I=-16:TP=-1.5:LRA=11[aout]')

os.makedirs('salida', exist_ok=True)
cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-stats'] + inputs + ['-filter_complex', ';'.join(fc), '-map', '[vout]', '-map', '[aout]',
       '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-profile:v', 'high', '-r', '30', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
       '-movflags', '+faststart', 'salida/Tutorial_Sala_Reuniones_HCP.mp4']
subprocess.run(cmd, check=True)
print('Duración', round(T2, 1), 's')
