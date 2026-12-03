"""Une todo en el vídeo final:
  Vídeo 1 (intro + Parte 01 + cortinilla Parte 02)
  + Escena de la tablet (video3: el personaje entra por la derecha y toca la tablet)
  + Vídeo 1 (reserva en la tablet, con el reloj corregido)
  + Escena de salida (video3: zoom atrás y el personaje se va por la izquierda)
      --deslizamiento-->  Escena de la sala (video4: entra por la derecha; lleva el título de la Parte 03)
  + Resto de la Parte 03 (video2, sin su cortinilla)
  + Cierre del vídeo 1.
Uso: python3 final/unir.py"""
import os, subprocess
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/..')

V1 = 'video/salida/Tutorial_Sala_Reuniones_HCP.mp4'
ET = 'video3/salida/Escena_Tablet_INSERTAR.mp4'
EX = 'video3/salida/Escena_Salida_INSERTAR.mp4'
ES = 'video4/salida/Escena_Sala_INSERTAR.mp4'
P3 = 'video2/salida/Parte03_Usar_la_sala_INSERTAR.mp4'
XS = 'video4/build/salida_y_sala.mp4'            # salida + sala unidas con el deslizamiento
CLOCK = 'video3/build/v1_745.png'
dur = lambda f: float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]))

CARD2_END = 95.48                  # vídeo 1: fin de la cortinilla «Parte 02»
TAB_V, TAB_A = 96.4, 96.1          # vídeo 1: inicio de la tablet (imagen) y audio un poco antes para no cortar la frase
CLOCK_FIX = 1.25                   # primer segundo de la tablet con la hora real: se tapa con un fotograma a las 11:20
P2_END = 133.03                    # vídeo 1: fin de la reserva en la tablet (la escena de salida arranca de este fotograma)
OUTRO = 133.73                     # vídeo 1: inicio de la cortinilla de cierre
CARD3_END = 3.5                    # Parte 03: su cortinilla se sustituye por el título dentro de la escena de la sala
SLIDE = 0.8                        # duración del deslizamiento salida -> sala
SPEED = 1.1                        # velocidad del vídeo final (pedido tras la revisión); la voz mantiene el tono

# 1) Salida + sala con un deslizamiento (la imagen nueva entra desde la izquierda, hacia donde se va el personaje)
DEX = dur(EX)
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', EX, '-i', ES, '-filter_complex',
                f'[0:v][1:v]xfade=transition=slideleft:duration={SLIDE}:offset={DEX - SLIDE:.3f},format=yuv420p[v];'
                f'[0:a][1:a]acrossfade=d={SLIDE}[a]', '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'slow',
                '-crf', '16', '-r', '30', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', XS], check=True)
DET, DXS, DP3 = dur(ET), dur(XS), dur(P3)

# 2) Unión. Cada tramo entra como una entrada independiente ya recortada (si se recortan varios tramos del mismo
#    vídeo dentro de un único grafo, ffmpeg guarda demasiados fotogramas en memoria).
IN = [['-t', f'{CARD2_END}', '-i', V1],                                              # 0 · vídeo 1 hasta la cortinilla Parte 02
      ['-i', ET],                                                                    # 1 · escena de la tablet
      ['-ss', f'{TAB_V}', '-to', f'{P2_END}', '-i', V1],                             # 2 · tablet (imagen)
      ['-ss', f'{TAB_A}', '-to', f'{P2_END - (TAB_V - TAB_A)}', '-i', V1],           # 3 · tablet (audio, un poco antes)
      ['-i', XS],                                                                    # 4 · salida + sala
      ['-ss', f'{CARD3_END}', '-i', P3],                                             # 5 · Parte 03 sin cortinilla
      ['-ss', f'{OUTRO}', '-i', V1],                                                 # 6 · cierre
      ['-loop', '1', '-t', '2', '-i', CLOCK]]                                        # 7 · parche del reloj
fc = [
    f'[0:v]setpts=PTS-STARTPTS,fade=t=out:st={CARD2_END - .35:.2f}:d=0.35[v1]', f'[0:a]asetpts=PTS-STARTPTS,afade=t=out:st={CARD2_END - .4:.2f}:d=0.4[a1]',
    '[1:v]setpts=PTS-STARTPTS,fade=t=in:st=0:d=0.3[v2]', '[1:a]asetpts=PTS-STARTPTS[a2]',
    "[2:v]setpts=PTS-STARTPTS[t0]", f"[t0][7:v]overlay=0:0:enable='lt(t,{CLOCK_FIX})'[v3]",           # sin fundido: la salida empieza en este mismo fotograma
    f'[3:a]asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.3,afade=t=out:st={P2_END - TAB_V - .5:.2f}:d=0.5[a3]',
    f'[4:v]setpts=PTS-STARTPTS,fade=t=out:st={DXS - .4:.2f}:d=0.4[v4]', f'[4:a]asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.3,afade=t=out:st={DXS - .4:.2f}:d=0.4[a4]',
    '[5:v]setpts=PTS-STARTPTS,fade=t=in:st=0:d=0.4[v5]', '[5:a]asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.4[a5]',
    '[6:v]setpts=PTS-STARTPTS,fade=t=in:st=0:d=0.3[v6]', '[6:a]asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.4[a6]',
    ''.join(f'[v{i}][a{i}]' for i in range(1, 7)) + 'concat=n=6:v=1:a=1[vc][ac]', f'[vc]setpts=PTS/{SPEED}[v]', f'[ac]atempo={SPEED}[a]']
out = 'final/Tutorial_Sala_Reuniones_HCP_FINAL_v7.mp4'
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error'] + sum(IN, []) +
               ['-filter_complex', ';'.join(fc), '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-r', '30',
                '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', out], check=True)

# 3) Subtítulos unificados (.srt)
def rd(p):
    ev = []
    for b in open(p, encoding='utf-8').read().strip().split('\n\n'):
        l = b.split('\n'); a, z = l[1].split(' --> ')
        f = lambda s: int(s[:2]) * 3600 + int(s[3:5]) * 60 + int(s[6:8]) + int(s[9:]) / 1000
        ev.append((f(a), f(z), ' '.join(l[2:])))
    return ev
s1, s2, s3, s4 = (rd(p.replace('.mp4', '.srt')) for p in (V1, ET, P3, ES))
o2 = CARD2_END; o3 = o2 + DET; o4 = o3 + (P2_END - TAB_V); o_sala = o4 + DEX - SLIDE; o5 = o4 + DXS; o6 = o5 + (DP3 - CARD3_END)
ev0 = ([e for e in s1 if e[0] < CARD2_END] + [(a + o2, b + o2, t) for a, b, t in s2]
      + [(a - TAB_V + o3, b - TAB_V + o3, t) for a, b, t in s1 if TAB_A <= a < P2_END]
      + [(a + o_sala, b + o_sala, t) for a, b, t in s4]
      + [(a - CARD3_END + o5, b - CARD3_END + o5, t) for a, b, t in s3 if a >= CARD3_END]
      + [(a - OUTRO + o6, b - OUTRO + o6, t) for a, b, t in s1 if a >= OUTRO])
ev = [(a / SPEED, b / SPEED, t) for a, b, t in ev0]
g = lambda s: f'{int(s // 3600):02d}:{int(s % 3600 // 60):02d}:{int(s % 60):02d},{int(round(max(s, 0) * 1000)) % 1000:03d}'
open(out.replace('.mp4', '.srt'), 'w', encoding='utf-8').write('\n'.join(f'{i}\n{g(max(a, 0))} --> {g(b)}\n{t}\n' for i, (a, b, t) in enumerate(ev, 1)))
print(out, round(dur(out), 1), 's ·', len(ev), 'subtítulos')
print('Cortes (a velocidad 1x):', [round(x, 2) for x in (o2, o3, o4, o_sala, o5, o6)])
