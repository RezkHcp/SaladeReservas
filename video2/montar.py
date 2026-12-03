"""Monta el vídeo 2 (Parte 03): animación + grabación de SalaRDP en el monitor + voz + música + subtítulos.
Genera dos versiones en salida/:
  - Parte03_Usar_la_sala_INSERTAR.mp4  (sin intro ni cierre, para unir al vídeo 1)
  - Parte03_Usar_la_sala_COMPLETO.mp4  (con intro y cierre propios)
Uso: python3 montar.py"""
import os, re, subprocess
os.chdir(os.path.dirname(os.path.abspath(__file__)))
os.makedirs('salida', exist_ok=True)

P0 = 4.0; TOTAL = 127.5; END_INSERT = P0 + 118.0
VREL = {'01': 4.0, '02': 10.6, '03': 20.2, '04': 25.6, '05': 32.9, '06': 40.5, '07': 47.4, '08': 51.6, '09': 59.2, '10': 69.0, '11': 73.8, '12': 82.5, '13': 93.5, '14': 98.6, '15': 109.2}
VABS = {k: v + P0 for k, v in VREL.items()}; VABS['16'] = P0 + 118.0 + 0.8
RDP_SYNC = float(open('build/rdp_sync.txt').read()) if os.path.exists('build/rdp_sync.txt') else 8.067
RDP_A, RDP_B = P0 + 39.9, P0 + 60.6                 # ventana de la grabación en la animación
MON = (100, 170, 1216, 684)                         # x, y, ancho, alto de la pantalla del monitor

TXT = {}
for row in open('GUION.md', encoding='utf-8'):
    m = re.match(r'\|\s*(\d\d)\s*\|[^|]*\|\s*(.+?)\s*\|\s*$', row)
    if m: TXT[m.group(1)] = m.group(2)
dur = lambda n: float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'voz/{n}.mp3']))

def ts(s): return f'{int(s // 3600)}:{int(s % 3600 // 60):02d}:{s % 60:05.2f}'
def wrap(t, n=58):
    if len(t) <= n: return t
    w = t.split(); best = None
    for i in range(1, len(w)):
        a, b = ' '.join(w[:i]), ' '.join(w[i:]); sc = abs(len(a) - len(b))
        if best is None or sc < best[0]: best = (sc, a + r'\N' + b)
    return best[1]
HEAD = ['[Script Info]', 'ScriptType: v4.00+', 'PlayResX: 1920', 'PlayResY: 1080', 'WrapStyle: 2', '', '[V4+ Styles]',
        'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
        'Style: Sub,Inter,48,&H00FFFFFF,&H00FFFFFF,&H30000000,&H90000000,0,0,0,0,100,100,0.2,0,1,3.2,2,2,200,200,64,1',
        '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text']

def build(name, a, b, voices):
    T = b - a
    ass = list(HEAD); srt = []
    for k, n in enumerate(voices, 1):
        st = VABS[n] - a; d = dur(n)
        ass.append(f'Dialogue: 0,{ts(st)},{ts(st + d + .25)},Sub,,0,0,0,,{{\\blur0.8}}{wrap(TXT[n])}')
        f = lambda s: f'{int(s // 3600):02d}:{int(s % 3600 // 60):02d}:{int(s % 60):02d},{int(s * 1000 % 1000):03d}'
        srt.append(f'{k}\n{f(st)} --> {f(st + d + .25)}\n{TXT[n]}\n')
    open(f'build/{name}.ass', 'w', encoding='utf-8').write('\n'.join(ass) + '\n')
    open(f'salida/{name}.srt', 'w', encoding='utf-8').write('\n'.join(srt))
    x, y, w, h = MON
    inputs = ['-f', 'concat', '-safe', '0', '-i', 'build/segs.txt', '-i', 'build/rdp_raw.mp4', '-i', 'build/musica.wav']
    for n in voices: inputs += ['-i', f'voz/{n}.mp3']
    fc = [f'[1:v]trim=start={RDP_SYNC:.3f}:duration={RDP_B - RDP_A:.3f},setpts=PTS-STARTPTS+{RDP_A:.3f}/TB,scale={w}:{h},format=yuva420p,fade=t=in:st={RDP_A:.3f}:d=0.25:alpha=1[r]',
          f"[0:v][r]overlay={x}:{y}:enable='between(t,{RDP_A:.3f},{RDP_B:.3f})':eof_action=pass[v1]",
          f'[v1]trim=start={a:.3f}:end={b:.3f},setpts=PTS-STARTPTS,subtitles=build/{name}.ass:fontsdir=../video/site/assets/fonts,'
          f'fade=t=in:st=0:d=0.5,fade=t=out:st={T - .8:.3f}:d=0.8,format=yuv420p[vout]']
    vl = []
    for k, n in enumerate(voices):
        ms = int((VABS[n] - a) * 1000)
        fc.append(f'[{k + 3}:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay={ms}|{ms},apad[a{n}]'); vl.append(f'[a{n}]')
    fc += [f"{''.join(vl)}amix=inputs={len(vl)}:normalize=0,atrim=0:{T:.3f}[voz]", '[voz]asplit=2[voz1][vozsc]',
           f'[2:a]atrim=start={a:.3f}:end={b:.3f},asetpts=PTS-STARTPTS,volume=0.55[mus]',
           '[mus][vozsc]sidechaincompress=threshold=0.03:ratio=3:attack=60:release=700[musd]',
           f'[voz1][musd]amix=inputs=2:normalize=0,afade=t=in:st=0:d=0.5,afade=t=out:st={T - 1.2:.3f}:d=1.2,loudnorm=I=-16:TP=-1.5:LRA=11[aout]']
    cmd = ['ffmpeg', '-y', '-loglevel', 'error'] + inputs + ['-filter_complex', ';'.join(fc), '-map', '[vout]', '-map', '[aout]',
           '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-r', '30', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', f'salida/{name}.mp4']
    subprocess.run(cmd, check=True)
    print(name, round(T, 1), 's')

open('build/segs.txt', 'w').write(''.join(f"file '{os.path.abspath(f'build/seg{i}.mp4')}'\n" for i in (1, 2, 3)))
allv = [f'{i:02d}' for i in range(1, 16)]
build('Parte03_Usar_la_sala_INSERTAR', P0, END_INSERT, allv)
build('Parte03_Usar_la_sala_COMPLETO', 0, TOTAL, allv + ['16'])
