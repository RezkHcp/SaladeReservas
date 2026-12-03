"""Escena de la tablet con el personaje (para la Parte 02 del vídeo 1).
Genera en salida/:
  - Escena_Tablet_INSERTAR.mp4   (la escena sola: personaje en el mostrador + zoom a la tablet)
  - Parte02_con_escena_PREVIA.mp4 (cortinilla Parte 02 + escena + reserva en la tablet del vídeo 1, para ver cómo queda unida)
Uso: python3 montar.py"""
import os, subprocess
os.chdir(os.path.dirname(os.path.abspath(__file__)))
os.makedirs('salida', exist_ok=True)

T = 8.8
VOZ = [('01', 1.0, '¿Llegas a la sala y no sabes cómo funciona la tablet de la puerta?'),
       ('02', 5.4, 'No te preocupes: vamos a verlo paso a paso.')]
V1 = '../video/salida/Tutorial_Sala_Reuniones_HCP.mp4'
CLOCK_FIX = 1.25                   # el vídeo 1 muestra la hora real ~1 s al aparecer la tablet: se tapa con un fotograma a las 11:20
CARD_A, CARD_B = 91.85, 95.48       # cortinilla «Parte 02» en el vídeo 1 (hasta que aparece la tablet)
TAB_V, TAB_A = 96.4, 96.1          # en el vídeo 1: imagen desde la tablet estable; audio un poco antes para no cortar la frase
PART_END = 133.43                   # fin de la Parte 02 (antes de la Parte 03 / cierre)

dur = lambda f: float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]))
ts = lambda s: f'{int(s // 3600)}:{int(s % 3600 // 60):02d}:{s % 60:05.2f}'
ass = ['[Script Info]', 'ScriptType: v4.00+', 'PlayResX: 1920', 'PlayResY: 1080', 'WrapStyle: 2', '', '[V4+ Styles]',
       'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
       'Style: Sub,Inter,48,&H00FFFFFF,&H00FFFFFF,&H30000000,&H90000000,0,0,0,0,100,100,0.2,0,1,3.2,2,2,200,200,64,1',
       '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text']
srt = []
for k, (n, st, txt) in enumerate(VOZ, 1):
    end = min(st + dur(f'voz/{n}.mp3') + .25, T - .3)
    ass.append(f'Dialogue: 0,{ts(st)},{ts(end)},Sub,,0,0,0,,{{\\blur0.8}}{txt}')
    f = lambda s: f'{int(s // 3600):02d}:{int(s % 3600 // 60):02d}:{int(s % 60):02d},{int(s * 1000 % 1000):03d}'
    srt.append(f'{k}\n{f(st)} --> {f(end)}\n{txt}\n')
open('build/subs.ass', 'w', encoding='utf-8').write('\n'.join(ass) + '\n')
open('salida/Escena_Tablet_INSERTAR.srt', 'w', encoding='utf-8').write('\n'.join(srt))

# 1) Escena sola
inp = ['-i', 'build/seg.mp4', '-i', '../video2/build/musica.wav'] + sum([['-i', f'voz/{n}.mp3'] for n, _, _ in VOZ], [])
fc = ['[0:v]subtitles=build/subs.ass:fontsdir=../video/site/assets/fonts,format=yuv420p[v]']
for k, (n, st, _) in enumerate(VOZ):
    ms = int(st * 1000); fc.append(f'[{k + 2}:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay={ms}|{ms},apad[a{n}]')
fc += [f"[a01][a02]amix=inputs=2:normalize=0,atrim=0:{T}[voz]", '[voz]asplit=2[v1][vs]',
       f'[1:a]atrim=start=20:end={20 + T},asetpts=PTS-STARTPTS,volume=0.55[m]',
       '[m][vs]sidechaincompress=threshold=0.03:ratio=3:attack=60:release=700[md]',
       f'[v1][md]amix=inputs=2:normalize=0,afade=t=in:st=0:d=0.3,loudnorm=I=-16:TP=-1.5:LRA=11[a]']
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error'] + inp + ['-filter_complex', ';'.join(fc), '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-r', '30', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', str(T),
    '-movflags', '+faststart', 'salida/Escena_Tablet_INSERTAR.mp4'], check=True)

# 2) Vista previa de la Parte 02 con la escena integrada
fc = [f'[0:v]trim={CARD_A}:{CARD_B},setpts=PTS-STARTPTS,fade=t=out:st={CARD_B - CARD_A - .35:.2f}:d=0.35[c]',
      f'[0:a]atrim={CARD_A}:{CARD_B},asetpts=PTS-STARTPTS,afade=t=out:st={CARD_B - CARD_A - .4:.2f}:d=0.4[ca]',
      '[1:v]fade=t=in:st=0:d=0.3,setpts=PTS-STARTPTS[s]', '[1:a]asetpts=PTS-STARTPTS[sa]',
      f'[0:v]trim={TAB_V}:{PART_END},setpts=PTS-STARTPTS[r0]',
      f"[r0][2:v]overlay=0:0:enable='lt(t,{CLOCK_FIX})'[r]",
      f'[0:a]atrim={TAB_A}:{PART_END - (TAB_V - TAB_A)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.3[ra]',
      '[c][ca][s][sa][r][ra]concat=n=3:v=1:a=1[v][a]']
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', V1, '-i', 'salida/Escena_Tablet_INSERTAR.mp4', '-loop', '1', '-t', '2', '-i', 'build/v1_745.png', '-filter_complex', ';'.join(fc),
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-r', '30', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-movflags', '+faststart', 'salida/Parte02_con_escena_PREVIA.mp4'], check=True)
for f in ('Escena_Tablet_INSERTAR', 'Parte02_con_escena_PREVIA'): print(f, round(dur(f'salida/{f}.mp4'), 1), 's')
