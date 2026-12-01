"""Une todo en el vídeo final:
  Vídeo 1 (intro + Parte 01 + cortinilla Parte 02)
  + Escena de la tablet (video3)                       + Vídeo 1 (reserva en la tablet, con el reloj corregido)
  + Cortinilla Parte 03 (video2) + Escena de la sala (video4) + resto de la Parte 03 (video2)
  + Cierre del vídeo 1.
Uso: python3 final/unir.py"""
import os, subprocess
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/..')

V1, ET, P3, ES = ('video/salida/Tutorial_Sala_Reuniones_HCP.mp4', 'video3/salida/Escena_Tablet_INSERTAR.mp4',
                  'video2/salida/Parte03_Usar_la_sala_INSERTAR.mp4', 'video4/salida/Escena_Sala_INSERTAR.mp4')
CLOCK = 'video3/build/v1_745.png'
dur = lambda f: float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]))
D1, DET, DP3, DES = dur(V1), dur(ET), dur(P3), dur(ES)
CARD2_END = 71.95                  # vídeo 1: fin de la cortinilla «Parte 02»
TAB_V, TAB_A = 72.9, 72.6          # vídeo 1: inicio de la tablet (imagen) y audio un poco antes para no cortar la frase
CLOCK_FIX = 1.25                   # primer segundo de la tablet con la hora real: se tapa con un fotograma a las 11:20
P2_END = 106.3                     # vídeo 1: fin de la Parte 02
OUTRO = 106.77                     # vídeo 1: inicio de la cortinilla de cierre
CARD3_END = 3.5                    # Parte 03: fin de su cortinilla

fc = [
    f'[0:v]trim=0:{CARD2_END},setpts=PTS-STARTPTS,fade=t=out:st={CARD2_END - .35}:d=0.35[v1]',
    f'[0:a]atrim=0:{CARD2_END},asetpts=PTS-STARTPTS,afade=t=out:st={CARD2_END - .4}:d=0.4[a1]',
    '[1:v]setpts=PTS-STARTPTS,fade=t=in:st=0:d=0.3[v2]', '[1:a]asetpts=PTS-STARTPTS[a2]',
    f'[0:v]trim={TAB_V}:{P2_END},setpts=PTS-STARTPTS[t0]', f"[t0][4:v]overlay=0:0:enable='lt(t,{CLOCK_FIX})',fade=t=out:st={P2_END - TAB_V - .4:.2f}:d=0.4[v3]",
    f'[0:a]atrim={TAB_A}:{P2_END - (TAB_V - TAB_A)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.3,afade=t=out:st={P2_END - TAB_V - .6:.2f}:d=0.6[a3]',
    f'[2:v]trim=0:{CARD3_END},setpts=PTS-STARTPTS[v4]', f'[2:a]atrim=0:{CARD3_END},asetpts=PTS-STARTPTS,afade=t=out:st={CARD3_END - .4}:d=0.4[a4]',
    f'[3:v]setpts=PTS-STARTPTS,fade=t=out:st={DES - .4:.2f}:d=0.4[v5]', f'[3:a]asetpts=PTS-STARTPTS,afade=t=out:st={DES - .4:.2f}:d=0.4[a5]',
    f'[2:v]trim=start={CARD3_END},setpts=PTS-STARTPTS,fade=t=in:st=0:d=0.4[v6]', f'[2:a]atrim=start={CARD3_END},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.4[a6]',
    f'[0:v]trim=start={OUTRO},setpts=PTS-STARTPTS,fade=t=in:st=0:d=0.3[v7]', f'[0:a]atrim=start={OUTRO},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.4[a7]',
    ''.join(f'[v{i}][a{i}]' for i in range(1, 8)) + 'concat=n=7:v=1:a=1[v][a]']
out = 'final/Tutorial_Sala_Reuniones_HCP_FINAL.mp4'
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', V1, '-i', ET, '-i', P3, '-i', ES, '-loop', '1', '-t', '2', '-i', CLOCK,
                '-filter_complex', ';'.join(fc), '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-r', '30',
                '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', out], check=True)

# Subtítulos unificados (.srt)
def rd(p):
    ev = []
    for b in open(p, encoding='utf-8').read().strip().split('\n\n'):
        l = b.split('\n'); a, z = l[1].split(' --> ')
        f = lambda s: int(s[:2]) * 3600 + int(s[3:5]) * 60 + int(s[6:8]) + int(s[9:]) / 1000
        ev.append((f(a), f(z), ' '.join(l[2:])))
    return ev
s1, s2, s3, s4 = (rd(p.replace('.mp4', '.srt')) for p in (V1, ET, P3, ES))
o2 = CARD2_END; o3 = o2 + DET; o4 = o3 + (P2_END - TAB_V); o5 = o4 + CARD3_END; o6 = o5 + DES; o7 = o6 + (DP3 - CARD3_END)
ev = ([e for e in s1 if e[0] < CARD2_END] + [(a + o2, b + o2, t) for a, b, t in s2]
      + [(a - TAB_V + o3, b - TAB_V + o3, t) for a, b, t in s1 if TAB_A <= a < P2_END]
      + [(a + o5, b + o5, t) for a, b, t in s4]
      + [(a - CARD3_END + o6, b - CARD3_END + o6, t) for a, b, t in s3 if a >= CARD3_END]
      + [(a - OUTRO + o7, b - OUTRO + o7, t) for a, b, t in s1 if a >= OUTRO])
g = lambda s: f'{int(s // 3600):02d}:{int(s % 3600 // 60):02d}:{int(s % 60):02d},{int(round(max(s, 0) * 1000)) % 1000:03d}'
open(out.replace('.mp4', '.srt'), 'w', encoding='utf-8').write('\n'.join(f'{i}\n{g(max(a, 0))} --> {g(b)}\n{t}\n' for i, (a, b, t) in enumerate(ev, 1)))
print(out, round(dur(out), 1), 's ·', len(ev), 'subtítulos')
print('Cortes:', [round(x, 2) for x in (o2, o3, o4, o5, o6, o7)])
