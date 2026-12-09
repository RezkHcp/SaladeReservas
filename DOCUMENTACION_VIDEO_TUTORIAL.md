# Vídeo tutorial «Sala de reuniones HCP» — Documentación completa del proceso

Este documento recoge **todo** lo necesario para reproducir el vídeo tutorial de la sala de reuniones (o hacer uno igual para otra herramienta): herramientas, voz en off, música, personaje animado, grabaciones de pantalla, animación, subtítulos, montaje y unión final.

> Todo el material está en este repositorio, en las carpetas `video/`, `video2/`, `video3/`, `video4/` y `final/`.

---

## Índice

1. [Resultado final](#1-resultado-final)
2. [Herramientas y requisitos](#2-herramientas-y-requisitos)
3. [Estructura de carpetas](#3-estructura-de-carpetas)
4. [Identidad visual (colores, tipografías, cortinillas)](#4-identidad-visual)
5. [Voz en off (ElevenLabs)](#5-voz-en-off-elevenlabs)
6. [Música de fondo (composición propia, libre de derechos)](#6-música-de-fondo)
7. [El personaje animado](#7-el-personaje-animado)
8. [Pieza 1 — Grabación de la app (PC + tablet)](#8-pieza-1--grabación-de-la-app-pc--tablet)
9. [Pieza 2 — Parte 03 animada «Cómo usar la sala»](#9-pieza-2--parte-03-animada)
10. [Pieza 3 — Escena del personaje en la tablet](#10-pieza-3--escena-de-la-tablet)
11. [Pieza 4 — Escena del personaje entrando en la sala](#11-pieza-4--escena-de-la-sala)
12. [Subtítulos](#12-subtítulos)
13. [Mezcla de audio](#13-mezcla-de-audio)
14. [Unión final](#14-unión-final)
15. [Guion completo de la voz en off](#15-guion-completo-de-la-voz-en-off)
16. [Problemas encontrados y cómo se resolvieron](#16-problemas-encontrados-y-soluciones)
17. [Cómo hacer un vídeo igual paso a paso](#17-cómo-hacer-un-vídeo-igual-paso-a-paso)
18. [Pendientes](#18-pendientes)

---

## 1. Resultado final

| | |
|---|---|
| Archivo | `final/Tutorial_Sala_Reuniones_HCP_FINAL.mp4` (+ `.srt`) |
| Duración | 3:45 |
| Formato | 1920×1080, 30 fps, H.264 (CRF 18, preset *slow*), AAC 192 kbps 48 kHz, `+faststart` |
| Volumen | Normalizado a −16 LUFS (estándar de plataformas de vídeo) |
| Subtítulos | Incrustados en la imagen + archivo `.srt` aparte |
| Estilo | Corporativo, sobrio, colores de marca HCP; mezcla de grabación real de las apps y animación tipo *cartoon* minimalista |

**Estructura del vídeo final:**

| # | Bloque | Origen |
|---|---|---|
| 1 | Intro «Reservar la sala de reuniones» (fondo negro + logo HCP+) | `video/` |
| 2 | **Parte 01 · Desde el ordenador**: portal HCP Tools → app de reservas → reserva → calendario | `video/` (grabación) |
| 3 | Cortinilla **Parte 02 · En la sala · La tablet de la puerta** | `video/` |
| 4 | Escena animada: el personaje duda ante la tablet del mostrador → zoom a la tablet | `video3/` |
| 5 | Reserva en la tablet (teclado táctil, buscador de nombre) y «Fin de ocupación» | `video/` (grabación) |
| 6 | Cortinilla **Parte 03 · En la sala · Cómo usar la sala** | `video2/` |
| 7 | Escena animada: el personaje entra en la sala, duda → zoom a la pantalla (fondo de pantalla real) | `video4/` |
| 8 | Animación Parte 03: índice de 3 opciones, Teams, SalaRDP (grabación real dentro de un monitor animado), ayuda de IT, recordatorio del fondo de pantalla | `video2/` |
| 9 | Cierre «Sala de reuniones HCP · Reserva y reúnete.» | `video/` |

---

## 2. Herramientas y requisitos

Todo se ha hecho **por código** (sin editor de vídeo), para que sea repetible y se pueda regenerar cuando cambie algo.

| Herramienta | Para qué |
|---|---|
| **Node.js 22 + Playwright (Chromium)** | Abrir las apps en un navegador, moverlas automáticamente (clics, escritura) y renderizar la animación fotograma a fotograma |
| **Xvfb** (pantalla virtual de Linux) | Pantalla «falsa» de 1920×1080 donde se abre Chromium para grabarlo |
| **ffmpeg** (con libx264, libass, sidechaincompress, loudnorm) | Grabar la pantalla (`x11grab`), montar, mezclar audio, incrustar subtítulos, unir |
| **Python 3 + NumPy** | Componer la música por síntesis y los scripts de montaje |
| **ElevenLabs** | Voz en off en español de España |
| Fuentes | Px Grotesk (oficial HCP, titulares), Inter (sustituto de HCP Narrative), IBM Plex Mono (sustituto de HCP Narrative Mono) |

> **Alternativa sin programar:** el mismo vídeo se puede montar en Premiere/DaVinci/CapCut usando las mismas piezas (voces, música, grabaciones). Este documento indica en cada apartado los parámetros para replicarlo a mano.

---

## 3. Estructura de carpetas

```
video/            Pieza 1 · grabación de las apps (portal, PC, tablet) + intro y cierre
  site/           Copia local de la app para grabar: pc.html, tablet.html, index.html (portal recreado),
                  card.html (cortinillas), maqueta.js (servidor falso con datos de ejemplo), assets/
  voz/            10 clips de voz + GUION_VOZ_ELEVENLABS.md
  grabar.js/.sh   Recorrido automático + grabación de pantalla
  musica.py       Música nº 1 (ambient, descartada)
  musica2.py      Música nº 2 (la usada en todo el vídeo)
  montar.py       Montaje de la pieza 1
  salida/         Tutorial_Sala_Reuniones_HCP.mp4 (+ .srt)

video2/           Pieza 2 · Parte 03 animada (personaje + SalaRDP)
  GUION.md        Guion de la Parte 03
  anim/anim.html  Motor de animación (todas las escenas)
  grabar_rdp.*    Grabación de la app SalaRDP real
  render.js       Render fotograma a fotograma
  stills.js       Fotogramas sueltos para revisar
  montar.py       Montaje (versión INSERTAR y versión COMPLETA)
  preview/        Láminas de propuesta del personaje
  voz/            13 clips

video3/           Pieza 3 · escena del personaje en la tablet (anim/tablet.html)
video4/           Pieza 4 · escena del personaje entrando en la sala (anim/sala.html)
final/            unir.py → Tutorial_Sala_Reuniones_HCP_FINAL.mp4 (+ .srt)
```

Las carpetas `build/` (intermedios: grabaciones en bruto, fotogramas, música renderizada) no se suben al repositorio; se regeneran con los scripts.

---

## 4. Identidad visual

### Colores (Manual de marca HCP v1.0)

| Color | Hex | Uso en el vídeo |
|---|---|---|
| Lima | `#D8FF00` | Cortinillas de sección, sala «Libre», teclas activas |
| Violeta | `#6B35FF` | Detalles, resaltado del icono de SalaRDP |
| Rosa | `#FF006E` | Sala «Ocupada», interrogaciones y chispas del personaje, avisos |
| Negro | `#000000` / `#111111` | Personaje, marcos de monitor y tablet, cortinillas de intro/cierre |
| Papel | `#F3F3F3` | Fondo de las escenas animadas (con retícula de puntos `#d6d6d6` cada 24 px) |
| Gris marco | `#E9E9E9` | Fondo detrás de la tablet enmarcada |

**Firma de tres colores:** barra inferior de 10 px `linear-gradient(90deg, #D8FF00 0 33.33%, #6B35FF 33.33% 66.66%, #FF006E 66.66%)`, presente en todas las cortinillas.

### Tipografías

- **Px Grotesk Regular** (oficial): titulares, cifras, cortinillas. Tracking negativo (`letter-spacing: -.045em` en grandes).
- **Inter** 400/500: textos y subtítulos (sustituye a HCP Narrative mientras no estén sus archivos).
- **IBM Plex Mono**: textos pequeños en mayúsculas con tracking amplio (`.3em`), estilo «etiqueta» (sustituye a HCP Narrative Mono).

### Cortinillas (`video/site/card.html`)

Página HTML con parámetros en la URL: `?e=EYEBROW&t=TITULO|SEGUNDA_LINEA&s=SUBTITULO&k=logo|plus&light`.

- Intro y cierre: fondo negro, logo HCP+ blanco.
- Secciones (Parte 01/02/03): fondo lima, símbolo «+» negro.
- Animaciones de entrada: el «+» gira 180° y escala desde 0 (rebote); eyebrow, título y subtítulo suben 40 px con fundido escalonado (0,5 / 0,65 / 0,85 s); la barra de tres colores se dibuja de izquierda a derecha en 1,2 s.

| Cortinilla | Eyebrow | Título | Subtítulo |
|---|---|---|---|
| Intro | TUTORIAL · SALA DE REUNIONES | Reservar la / sala de reuniones | — |
| Parte 01 | PARTE 01 | Desde el ordenador | HCP Tools · Sala de reuniones |
| Parte 02 | PARTE 02 | En la sala | La tablet de la puerta |
| Parte 03 | PARTE 03 | En la sala | Cómo usar la sala |
| Cierre | SALA DE REUNIONES HCP | Reserva / y reúnete. | — |

---

## 5. Voz en off (ElevenLabs)

| Parámetro | Valor |
|---|---|
| Servicio | ElevenLabs (Text to Speech) |
| Voz | **«Leandro – Training, Narrative»** · voice_id `i5wTsPXr1Iu8jjeVDHfK` · masculina, acento de España (es-peninsular), pensada para formación |
| Modelo | `eleven_multilingual_v2` |
| Ajustes | Stability 50 % · Similarity 75 % · Style 15–20 % · Speaker boost activado |
| Formato | MP3 44,1 kHz, 128 kbps |
| Método | **Un clip por frase** (`01.mp3`, `02.mp3`…), para poder sincronizar cada frase con su escena |
| Coste | ~1 crédito por carácter; todo el vídeo ≈ 2.300 créditos (cabe en el plan gratuito de 10.000/mes) |

**Alternativas de voz probadas/valoradas:** «Laura – Natural Spanish Narrator» (femenina, castellana), «Diego León – Calm & Educational».

**Notas importantes:**
- En la web de ElevenLabs: *Voice Library* → filtro *Language: Spanish*, *Accent: Peninsular*. Usar **la misma voz en todos los clips**.
- El plan gratuito **bloquea la API** si se usa desde servidores en la nube o VPN («Unusual activity detected»). Soluciones: generar desde la web en un ordenador normal, usar el conector oficial de ElevenLabs, o un plan de pago.
- Escribir los textos para el oído: «hachecepé» para que diga HCP de corrido (los subtítulos muestran «HCP»); «sala punto reuniones» en vez de «sala.reuniones»; comillas españolas «» para nombres de botones.
- Lenguaje inclusivo: evitar «tranquilo/a»; usar «No te preocupes», «Tranquilidad».

El texto de todas las frases está en el [apartado 15](#15-guion-completo-de-la-voz-en-off).

---

## 6. Música de fondo

La música **se compuso por síntesis en Python** (archivo `video/musica2.py`): es **100 % original y libre de derechos**, sin depender de licencias de terceros.

```bash
python3 video/musica2.py 130 build/musica.wav     # duración en segundos, archivo de salida
```

### Música nº 2 (la usada) — corporate pop/electrónico ligero

| Elemento | Detalle |
|---|---|
| Tempo / compás | 100 bpm, 4/4 (compás = 2,4 s; semicorchea = 0,15 s) |
| Progresión | **C – G/B – Am7 – Fmaj7** (I–V–vi–IV), un acorde por compás, en bucle |
| Intro | 2 compases solo con pad y plucks; después entra la batería |
| Batería | Bombo en negras (seno 48 Hz con barrido de tono desde ~138 Hz, caída rápida); clap en 2 y 4 (ruido filtrado con doble ataque); shaker en semicorcheas (ruido agudo, acento en contratiempos, ±4 ms de *humanización*) |
| Bajo | Corcheas sobre la fundamental, con octava en los contratiempos; seno + 2.º armónico; *sidechain* con el bombo (bombeo −45 %) |
| Plucks | Patrón sincopado de semicorcheas (posiciones 0, 3, 6, 8, 10, 13, 14 del compás), notas del acorde una octava arriba; envolvente percusiva; **eco de corchea con puntillo** (3 repeticiones, ×0,38) |
| Pad | Notas del acorde con dos osciladores desafinados ±0,1 %, ataque 0,5 s, filtro paso bajo suave, *sidechain* con el bombo |
| Reverb | Convolución con respuesta de impulso de ruido (1,6 s), distinta por canal → estéreo |
| Master | Fundido de entrada 1,5 s, salida 4 s, saturación suave `tanh` para cohesionar, pico −0,9 dBFS |
| Semilla | `numpy.random.default_rng(11)` → siempre sale igual |

### Música nº 1 (descartada) — `video/musica.py`
Ambient de piano y pads, 75 bpm, progresión Dmaj9 – Bm9 – Gmaj9 – Asus4. Se cambió porque se pidió algo «más presente».

### Cómo se mezcla con la voz
Ver [apartado 13](#13-mezcla-de-audio): volumen 0,55 y compresión *sidechain* para que baje sola cuando habla la voz.

> **Si se prefiere música de librería:** Pixabay Music o YouTube Audio Library (filtrar por «corporate», ~100 bpm). Mezclar a −18/−20 dB bajo la voz.

---

## 7. El personaje animado

Nombre interno del proyecto: **Datum** (el nombre **no aparece** en el vídeo).

### 7.1 Diseño original (cabeza y hombros)

El diseño de partida es este SVG (versión negra; también existe en rosa `#FF006E`):

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 148">
  <path d="M38 14 H104 V86 H16 V36 Z" fill="none" stroke="#000000" stroke-width="14" stroke-linejoin="miter"/>
  <path d="M36 58 L45 47 L54 58" fill="none" stroke="#000000" stroke-width="8" stroke-linejoin="round" stroke-linecap="square"/>
  <path d="M66 58 L75 47 L84 58" fill="none" stroke="#000000" stroke-width="8" stroke-linejoin="round" stroke-linecap="square"/>
  <path d="M16 140 V122 L32 106 H88 L104 122 V140" fill="none" stroke="#000000" stroke-width="14" stroke-linejoin="miter"/>
</svg>
```

- **Cabeza:** cuadrado con **chaflán en la esquina superior izquierda** (mismo lenguaje que el logo HCP+).
- **Ojos:** dos «^» (alegres).
- **Hombros:** trapecio con esquinas en chaflán.

### 7.2 Cuerpo completo (diseñado para la animación)

Se extendió el diseño a un cuerpo entero **con el mismo lenguaje**: trazo grueso negro de 14, esquinas en ángulo (`miter`), sin curvas.

Coordenadas en un lienzo de 240×270 (el personaje se escala con CSS):

| Parte | Forma (SVG) |
|---|---|
| Cabeza | `M93 14 H159 V86 H71 V36 Z` — relleno `#F3F3F3`, trazo 14 |
| Ojos «^» | Centros en x = 100 y 130, y = 60: `M(cx-9) 60 L cx 49 L(cx+9) 60`, trazo 8, puntas cuadradas |
| Torso | `M87 112 H143 L159 128 V204 H71 V128 Z` (hombros en chaflán, como el diseño original) — relleno `#F3F3F3` |
| Brazos | 2 segmentos rectos (brazo 40, antebrazo 36), trazo 14, desde los hombros (64, 136) y (166, 136) |
| Piernas | 2 segmentos (muslo 27, espinilla 27) + pie de 9 hacia fuera, desde las caderas (100, 204) y (130, 204) |
| Sombra | Elipse negra al 12 % bajo los pies |

El relleno gris claro hace que tape lo que hay detrás (los brazos pasan «por delante» o «por detrás» correctamente).

**Evolución del diseño (para referencia):** se probó primero un monigote redondeado (negro+lima, lima+negro, violeta+rosa), después blanco con contorno, y finalmente se eligió este diseño geométrico. Se probó también en rosa; **la versión final es negra con detalles en rosa** (interrogaciones, chispas, nube de pensar).

### 7.3 Expresiones

| Expresión | Ojos |
|---|---|
| Normal / alegre | «^ ^» |
| Parpadeo | Los «^» se aplastan verticalmente (cada ~3,3–3,7 s, 0,12 s) |
| Niega / serio | «– –» (dos líneas rectas) |
| Mirada | Los ojos se desplazan ±6 px hacia donde mira |
| Negar con la cabeza | Los ojos oscilan lateralmente (sin(t·26)·7 px) |

No tiene boca (fiel al diseño original).

### 7.4 Poses (ángulos en grados)

Cada brazo se define con dos ángulos: `[brazo, antebrazo]`, medidos desde «hacia abajo» y girando hacia fuera del cuerpo (0 = colgando, 90 = horizontal, 180 = hacia arriba). Las poses se interpolan suavemente en 0,35 s.

| Pose | Brazo derecho | Brazo izquierdo | Uso |
|---|---|---|---|
| `idle` | [10, 2] | [10, 2] | En reposo |
| `wave` | [150, 160] + oscilación ±22° | [12, 4] | Saludar |
| `point` | [95, 92] | [14, 6] | Señalar a la derecha |
| `pointL` | [14, 6] | [95, 92] | Señalar a la izquierda (al monitor) |
| `up` | [150, 168] | [150, 168] | Celebrar (con salto y chispas rosas) |
| `think` | [35, 175] | [20, 40] | Pensar (con nube de cuadrados rosas) |
| `no` | [40, 178] + oscilación | [12, 4] | Negar con el dedo + ojos «–» |
| `type` | [35, −45] + vibración | [35, −45] + vibración | Escribir en un portátil |
| `scratch` | [150, 235] + oscilación ±12° | [10, 2] | Rascarse la cabeza (duda) |
| `shrug` | [62, 150] | [62, 150] | Encogerse de hombros (duda) |
| `tap` | [118, 105] | [10, 2] | Tocar una pantalla |

**Caminar:** piernas a ±24° con flexión de rodilla, balanceo vertical del cuerpo de 5 px, ciclo de 2,2 pasos/s.

**Saltar (celebrar):** rebote amortiguado `|sin(t·π·2,5)|·(1−t/1,6)·60 px` durante 1,6 s.

### 7.5 Elementos de acompañamiento

- **Interrogaciones** (dudas): signos «?» en Px Grotesk 120 px, rosa `#FF006E`, aparecen con rebote escalonado, flotan y se balancean ±6°; desaparecen subiendo y fundiendo. **El personaje no habla**: la duda la expresan los gestos y los «?».
- **Chispas** (celebrar): 4 trazos rosas alrededor de la cabeza.
- **Nube de pensar:** 3 cuadrados rosas de tamaño creciente.
- **Portátil:** rectángulos negros delante del cuerpo en la pose `type`.

El código completo del personaje está en `video2/anim/anim.html` (funciones `figure`, `armPath`, `legPath`, `POSES`, `poseAt`).

---

## 8. Pieza 1 — Grabación de la app (PC + tablet)

Carpeta `video/`. Resultado: `video/salida/Tutorial_Sala_Reuniones_HCP.mp4`.

### 8.1 La app en modo maqueta

- Se usan los HTML reales de la app (`pc.html`, `tablet.html`) con sus `room.js`, `site.css` y `pc.css`.
- `maqueta.js` es un **servidor falso dentro del navegador**: intercepta las llamadas a la API y devuelve **datos de ejemplo** (personas, reuniones de hoy, historial de 6 semanas y agenda de 3 semanas generados con semilla fija). No se guarda nada real.
- La hora se fija por URL: `pc.html?hora=10:40` (sala libre), `tablet.html?hora=11:20` (sala ocupada). `&parar` congela el reloj.
- El **portal HCP Tools** se recreó en `site/index.html` a partir de una captura (cabecera «HCP+ Tools», 8 departamentos, botón negro «Reservar sala de reuniones» con la firma de tres colores).

### 8.2 Grabación automática (`grabar.sh` + `grabar.js`)

1. `python3 -m http.server 8765 -d site` sirve la maqueta.
2. `Xvfb :99 -screen 0 1920x1080x24` crea una pantalla virtual.
3. `ffmpeg -f x11grab -draw_mouse 0 -framerate 30 -video_size 1920x1080 -i :99 -c:v libx264 -preset ultrafast -crf 14` graba la pantalla.
4. Playwright abre Chromium **a pantalla completa** (vía CDP `Browser.setWindowBounds windowState:'fullscreen'`), con el traductor desactivado (`--disable-features=Translate`) y espera 4,5 s a que desaparezca el aviso «pulsa Esc para salir de pantalla completa».
5. Se inyecta un **cursor falso animado** (flecha blanca con borde negro y sombra; en la tablet, un círculo de toque) que se desplaza con curva *ease-in-out* y deja una onda violeta al hacer clic.
6. El script recorre: intro → cortinilla → portal (resalta el botón) → app PC (estado, agenda) → reserva (título, persona, duración 1 h, 13:30) → confirmación → calendario de diciembre → cortinilla Parte 02 → tablet (teclado táctil tecla a tecla, buscador «mar» → «Marta Gil Romero», 30 min a las 15:00) → «Fin de ocupación» (dos pulsaciones) → cierre.
7. **Sincronización con la voz:** el script anota una marca de tiempo por frase (`build/marcas.json`) y **espera** a que termine la frase anterior (+0,6 s) antes de pasar a la siguiente acción.

### 8.3 Montaje (`montar.py`)

- Recorta la toma, coloca cada clip de voz en su marca.
- **Tablet enmarcada como un dispositivo:** la grabación de la tablet se reduce a 1552×873 y se coloca en (184, 95) sobre fondo `#E9E9E9`, con un marco de tablet encima (`build/tablet_marco.png`: marco negro `#111` de esquinas redondeadas, cámara y soporte).
- **Tramo acelerado ×2:** el tramo de la tablet en el que se escribe sin voz (≈23 s → 11 s).
- Subtítulos, música con *ducking*, fundidos de entrada/salida, `loudnorm`.

---

## 9. Pieza 2 — Parte 03 animada

Carpeta `video2/`. Guion en `video2/GUION.md`.

### 9.1 Motor de animación (`anim/anim.html`)

- Página HTML de 1920×1080 con una función `window.render(t)` que dibuja **el estado exacto de la escena en el segundo t**. Es **determinista**: mismo t → misma imagen. Así el vídeo siempre sale igual y sincronizado con la voz.
- `render.js` la abre con Playwright, llama a `render(n/30)` para cada fotograma, hace captura JPEG (calidad 95) y la envía por tubería a ffmpeg (`-f image2pipe -c:v mjpeg`). Se renderiza en **3 procesos en paralelo** (tramos 0–34, 34–68, 68–101,5 s) y se concatenan.
- `stills.js t1 t2 …` saca fotogramas sueltos para revisar antes de renderizar.

### 9.2 Composición de las escenas

- Fondo papel con retícula de puntos, cabecera de sección (número grande en Px Grotesk + eyebrow + título).
- **Monitor** animado (pantalla 1216×684 en (100,170), marco negro redondeado, pie) con el contenido de cada opción.
- Personaje a la derecha del monitor (x ≈ 1430, escala 1,65), señalando y reaccionando.
- Etiqueta bajo el monitor en Mono («PC DE LA SALA · SALARDP»…).

### 9.3 Escenas y tiempos (relativos al inicio de la Parte 03)

| t (s) | Escena | Voz |
|---|---|---|
| 0–3,5 | Cortinilla Parte 03 | — |
| 3,5–10,2 | Índice: el personaje (ya en la sala) aparece y saluda; entran 3 tarjetas 01/02/03 | v01 @4,0 |
| 10,2–32,6 | **01 Teams:** ventana de videollamada genérica (sin logos de Microsoft) con sesión «sala.reuniones»; convocatoria donde se escribe «sala.reuniones» → aparece como asistente ✓; aviso rosa «No cierres sesión ni cambies de cuenta» (personaje niega) | v02 @10,6 · v03 @20,2 · v04 @25,6 |
| 32,6–39,9 | **02 SalaRDP:** escritorio del PC de la sala (fondo de pantalla real) con barra de tareas; el icono de SalaRDP parpadea y se pulsa | v05 @32,9 |
| 39,9–60,6 | **Grabación real de SalaRDP** compuesta dentro del monitor: repaso de la lista, buscar «luc» → Lucía Fernández, navegación con ↑↓, Esc; teclas ↑↓ ↵ Esc se iluminan al lado; clic en «Conectar» → «Conectando…» | v06 @40,5 · v07 @47,4 · v08 @51,6 |
| 60,6–67,4 | Ventana de credenciales (genérica, «Seguridad · Escritorio remoto») sobre captura de la app: usuario `lucia.fernandez` y contraseña en puntos | v09 @59,2 |
| 67,4–72,2 | «Conectado a tu PC» (escritorio violeta con carpetas); el personaje celebra con salto | v10 @67,6 |
| 72,2–82,9 | **03 Ayuda:** chat del grupo «Incidencias sala de reuniones»: «Hola, el proyector no enciende.» → «…» → «¡Recibido! Vamos para allá.»; el personaje escribe en un portátil | v11 @72,6 |
| 82,9–92,0 | **Recordatorio:** fondo de pantalla original del PC de la sala con zoom lento (+6 %); el personaje lo señala | v12 @83,2 |

Versión independiente: añade intro negra «Cómo usar la sala» (0–4 s antes) y cierre «Reserva y reúnete.» (v13).

### 9.4 Grabación de SalaRDP (`grabar_rdp.sh` + `grabar_rdp.js`)

- Se graba la app real `rdp.html` en modo demostración (5 usuarios de ejemplo con foto).
- **Sincronía:** el script pinta un fotograma **rojo** a pantalla completa y lo quita en el instante T0; después se detecta en el vídeo el momento en que desaparece el rojo (`build/rdp_sync.txt`, p. ej. 8,067 s) y ese punto se alinea con el segundo 39,9 de la animación.
- Movimientos suaves con `page.mouse.move(..., {steps})`; la app tiene su propio cursor en cruz con coordenadas (forma parte de su diseño).
- Se guarda una captura (`build/rdp_sel.png`) con Lucía seleccionada para usarla de fondo detrás de la ventana de credenciales.
- En el montaje, la grabación se escala a 1216×684 y se superpone en (100,170) entre los segundos 43,9 y 64,6 de la versión completa, con fundido de entrada de 0,25 s.

---

## 10. Pieza 3 — Escena de la tablet

Carpeta `video3/`, página `anim/tablet.html`, 8,8 s.

1. Escena minimalista con el mismo trazo que el personaje: **mostrador alto** (tablero + cuerpo con chaflán) y **tablet en horizontal** sobre un soporte (marco redondeado, cámara), mostrando la sala «Ocupada».
2. El personaje entra caminando (0–1,8 s), mira la tablet, **se rasca la cabeza** (2,2 s), **se encoge de hombros** (3,4 s) con interrogaciones rosas, vuelve a rascarse (4,8 s) y **toca la pantalla** (5,6 s, onda violeta).
3. **Zoom de cámara** (6,4–8,4 s, interpolación logarítmica de la escala) hasta que la pantalla de la tablet ocupa **exactamente** el encuadre de la grabación de la tablet del vídeo 1 (1552×873 en (184,95)); el fondo pasa de `#F3F3F3` a `#E9E9E9`; fundido final al fotograma exacto de destino.
4. La textura de la pantalla y el fotograma de destino se generan **desde la grabación en bruto** (sin subtítulos) y con el reloj a 11:20.
5. Voz: «¿Llegas a la sala y no sabes cómo funciona la tablet de la puerta?» (@1,0) · «No te preocupes: vamos a verlo paso a paso.» (@5,4).

---

## 11. Pieza 4 — Escena de la sala

Carpeta `video4/`, página `anim/sala.html`, 12,2 s.

1. Sala minimalista (basada en una foto de la sala real, muy simplificada): **puerta** con chaflán, **mesa grande** en perspectiva con el **altavoz de conferencias**, **pantalla sobre soporte con ruedas** y **cámara** encima.
2. El personaje entra por la puerta (0,3–3,0 s), mira la pantalla y la sala, **se rasca la cabeza** y **se encoge de hombros** entre 4 interrogaciones rosas (3,8–9,0 s).
3. **Señala la pantalla** (9,1 s) y la cámara hace **zoom** (9,8–11,6 s) hasta que la pantalla llena el encuadre mostrando el **fondo de pantalla real** «¿Cómo usar la sala?» — que enlaza con la Parte 03.
4. Voz: «Llega la hora de tu reunión y entras en la sala: una mesa grande y una pantalla conectada al ordenador de la sala.» (@0,8) · «¿Y ahora, por dónde empiezo?» (@8,3).

---

## 12. Subtítulos

- Formato ASS (para incrustar con libass) + SRT aparte.
- **Estilo final** (sin caja de fondo):

```
Style: Sub,Inter,48,&H00FFFFFF,&H00FFFFFF,&H30000000,&H90000000,0,0,0,0,100,100,0.2,0,1,3.2,2,2,200,200,64,1
```

  → Inter 48 px, blanco, **contorno negro 3,2 px**, **sombra 2 px** semitransparente, desenfoque `\blur0.8`, centrado abajo con margen de 64 px.
- Cada subtítulo dura lo que su clip de voz + 0,25 s.
- Frases largas partidas en 2 líneas equilibradas (máx. ~58 caracteres por línea).
- Incrustado con `subtitles=archivo.ass:fontsdir=video/site/assets/fonts`.

---

## 13. Mezcla de audio

Cadena de filtros de ffmpeg (igual en todas las piezas):

1. Cada clip de voz → `adelay` a su instante → `amix` (sin normalizar).
2. Música → `volume=0.55`.
3. **Ducking:** `sidechaincompress=threshold=0.03:ratio=3:attack=60:release=700` con la voz como señal de control → la música baja sola cuando se habla, pero sigue «presente».
4. Voz + música → `amix` → fundidos → **`loudnorm=I=-16:TP=-1.5:LRA=11`**.
5. Salida AAC 192 kbps, 48 kHz.

Resultado medido: volumen medio ≈ −18 dB.

---

## 14. Unión final

`python3 final/unir.py` concatena (con fundidos cortos de 0,3–0,4 s de imagen y sonido en cada unión):

| Orden | Fragmento | Origen y tramo |
|---|---|---|
| 1 | Intro + Parte 01 + cortinilla Parte 02 | Vídeo 1, 0 → 71,95 s |
| 2 | Escena de la tablet | `video3/salida/Escena_Tablet_INSERTAR.mp4` |
| 3 | Reserva en la tablet + Fin de ocupación | Vídeo 1, imagen 72,9 → 106,3 s (audio desde 72,6 s para no cortar la frase) + **parche del reloj** el primer 1,25 s |
| 4 | Cortinilla Parte 03 | Parte 03 INSERTAR, 0 → 3,5 s |
| 5 | Escena de la sala | `video4/salida/Escena_Sala_INSERTAR.mp4` |
| 6 | Resto de la Parte 03 | Parte 03 INSERTAR, 3,5 s → fin |
| 7 | Cierre | Vídeo 1, 106,77 s → fin |

También genera el `.srt` unificado recalculando los tiempos de cada fragmento.

---

## 15. Guion completo de la voz en off

### Vídeo 1 (`video/voz/`)
| Clip | Texto |
|---|---|
| 01 | Reservar la sala de reuniones de HCP es rápido y sencillo. Te enseñamos a hacerlo desde el ordenador y desde la tablet de la sala. |
| 02 | Desde el ordenador, entra en HCP Tools y pulsa «Reservar sala de reuniones». |
| 03 | Verás al instante si la sala está libre u ocupada, y las próximas reuniones del día. |
| 04 | Pulsa «Reservar». Escribe el título de la reunión y elige el día, la duración y la hora de inicio. Solo aparecen las horas disponibles. |
| 05 | Confirma, y listo. Si te has equivocado, puedes cancelarla en ese mismo momento. |
| 06 | Con el calendario puedes consultar la ocupación de cualquier día y reservar directamente en él. |
| 07 | En la puerta de la sala, la tablet muestra el estado en tiempo real. |
| 08 | Pulsa «Reservar», escribe con el teclado en pantalla, busca tu nombre y elige la hora. El proceso es el mismo. |
| 09 | Si terminas antes de tiempo, pulsa «Fin de ocupación» para liberar la sala a tus compañeros. |
| 10 | Sala de reuniones HCP. Reserva y reúnete. |

### Escena de la tablet (`video3/voz/`)
| Clip | Texto |
|---|---|
| 01 | ¿Llegas a la sala y no sabes cómo funciona la tablet de la puerta? |
| 02 | No te preocupes: vamos a verlo paso a paso. |

### Escena de la sala (`video4/voz/`)
| Clip | Texto |
|---|---|
| 01 | Llega la hora de tu reunión y entras en la sala: una mesa grande y una pantalla conectada al ordenador de la sala. |
| 02 | ¿Y ahora, por dónde empiezo? |

### Parte 03 (`video2/voz/`)
| Clip | Texto |
|---|---|
| 01 | Ya tienes la sala reservada. Ahora, veamos cómo usarla. Tienes tres opciones. |
| 02 | Para una reunión en Teams, la sala tiene su propia cuenta: sala punto reuniones. Teams ya está abierto con la sesión iniciada. |
| 03 | Solo tienes que invitar a la sala a tu reunión, como a un participante más. |
| 04 | Importante: no cierres sesión ni cambies de cuenta. Es una cuenta compartida por toda la sala. |
| 05 | Si necesitas trabajar con tu propio ordenador, usa SalaRDP. Ábrelo desde la barra de tareas. |
| 06 | SalaRDP te conecta desde la sala a tu PC de trabajo, con todos tus programas y archivos. |
| 07 | Escribe tu nombre para buscarte y selecciona tu usuario. |
| 08 | También puedes usar las flechas para moverte, Intro para conectar y Escape para empezar de nuevo. |
| 09 | Al pulsar «Conectar», Windows te pedirá tu usuario y tu contraseña. Introdúcelos y conecta. |
| 10 | Y listo: ya estás en tu PC, en la pantalla grande de la sala. |
| 11 | Si algo no funciona, avisa a IT desde el chat de Teams de la sala, en el grupo «Incidencias sala de reuniones». Estamos para ayudarte. |
| 12 | Y si lo olvidas, no te preocupes: lo tienes siempre en el fondo de pantalla del ordenador de la sala. |
| 13 | Sala de reuniones HCP. Reserva y reúnete. (mismo audio que el clip 10 del vídeo 1) |

---

## 16. Problemas encontrados y soluciones

| Problema | Solución |
|---|---|
| ElevenLabs bloquea el plan gratuito desde servidores en la nube | Generar desde la web/conector oficial; o plan de pago |
| Chromium mostraba la barra del navegador en la grabación | Pantalla completa por CDP (`Browser.setWindowBounds` → `fullscreen`) |
| Aviso «pulsa Esc para salir de pantalla completa» y burbuja del traductor | Esperar 4,5 s tras pasar a pantalla completa; `--disable-features=Translate` y `<meta name="google" content="notranslate">` |
| Px Grotesk no cargaba (letra con serifa) | El archivo tenía un prefijo en el nombre; renombrar a `PxGrotesk-Regular.otf` |
| Al pasar el ratón por un enlace aparecía la URL abajo a la izquierda | Usar `onclick` en lugar de `href` en el botón del portal |
| Desfase entre las marcas del script y el vídeo grabado | Detectar un cambio de color fuerte (negro→lima, o fotograma rojo de sincronía) y calcular el desfase (~0,33 s) |
| Tramo largo sin voz en la tablet (escribiendo) | Acelerarlo ×2 en el montaje y desplazar voces/subtítulos posteriores |
| Reloj de la tablet con la hora real (14:46) el primer segundo | Tapar ese segundo con un fotograma a las 11:20 (pantalla estática) |
| El fotograma de destino del zoom llevaba subtítulos incrustados | Generarlo desde la grabación en bruto, sin subtítulos |
| La ventana de credenciales quedaba tapada por el hueco de la grabación | Reordenar capas y usar una captura de la app como fondo |
| El personaje volvía a entrar caminando en el índice tras la escena de la sala | En el índice aparece quieto con fundido y saluda |

---

## 17. Cómo hacer un vídeo igual paso a paso

1. **Guion:** escribir una tabla escena → frase de voz (una frase por acción). Frases cortas, segunda persona, comillas «» en botones.
2. **Voz:** generar un MP3 por frase en ElevenLabs con la voz Leandro (o la elegida) y los ajustes del apartado 5. Medir la duración de cada clip.
3. **Música:** `python3 video/musica2.py <segundos> musica.wav` (o una pista de librería).
4. **Grabaciones de pantalla:** preparar la app en modo maqueta (datos de ejemplo) y un script Playwright que haga el recorrido; grabar con Xvfb + ffmpeg; anotar marcas por frase y esperar a que acabe cada frase.
5. **Animación:** página HTML con `render(t)` determinista; reutilizar el personaje (`figure`, `POSES`, `poseAt`) y el sistema de cortinillas; revisar con `stills.js`; renderizar con `render.js`.
6. **Montaje por pieza:** voz en sus instantes, música 0,55 + *ducking*, subtítulos ASS, `loudnorm -16 LUFS`, H.264 CRF 18.
7. **Unión:** concatenar las piezas con fundidos cortos y generar el SRT unificado (`final/unir.py`).
8. **Revisión:** sacar fotogramas en los puntos de unión y medir volumen (`ffmpeg -af volumedetect`).

Comandos habituales:

```bash
# Pieza 1 (grabación de la app)
cd video && ./grabar.sh && python3 montar.py

# Parte 03 animada
cd video2 && ./grabar_rdp.sh
node render.js 0 34 build/seg1.mp4 & node render.js 34 68 build/seg2.mp4 & node render.js 68 101.5 build/seg3.mp4 & wait
python3 montar.py

# Escenas del personaje
cd video3 && node render.js 0 8.8 build/seg.mp4 && python3 montar.py
cd video4 && node render.js 0 12.2 build/seg.mp4 && python3 montar.py

# Vídeo final
python3 final/unir.py
```

---

## 18. Pendientes

- **Tipografías HCP Narrative** (Regular, Medium, Mono): añadir los `.otf` a `video/site/assets/fonts/`, quitar la sustitución por Inter / IBM Plex Mono en `site.css` y volver a generar.
- **Regenerar la clave de la API de ElevenLabs** (se compartió en una conversación).
- ~~Cambios pedidos tras la revisión~~ **Hechos** (versión `final/Tutorial_Sala_Reuniones_HCP_FINAL_v2.mp4`, 4:01):
  velocidad ×1,1 (`SPEED` en `final/unir.py`); paso del navegador con el favorito «HCP Tools» (`video/site/navegador.html`)
  y aviso de pedirlo a IT; «pulsa Reservar sala, en la parte inferior de la pantalla» (PC y tablet, con el botón resaltado y el
  subtítulo arriba); cómo cancelar más tarde (reunión en la agenda → «Cancelar reserva»; para cambiarla, cancelar y reservar de nuevo);
  «utiliza las mismas credenciales con las que entras en tu ordenador»; cómo salir del escritorio remoto (X de la barra superior).
  Los clips de voz anteriores están en `voz/antiguo/` de cada carpeta.
- **Hecho** (v8: «HCP» se pronuncia «hachecepé», de corrido, en la intro, en el paso del navegador y en el cierre; en el texto enviado a ElevenLabs se escribe «hachecepé», y los subtítulos siguen mostrando «HCP» · v7: en la tablet el personaje entra por la derecha con el mostrador centrado; al terminar la reserva, escena de salida (zoom atrás, se va por la izquierda) y deslizamiento hacia la escena de la sala; la cortinilla «Parte 03» se sustituye por el título dentro de la escena de la sala · v6: escena de la tablet con mostrador de recepción como el real: tablero de cristal y frontal de paneles esmerilados con montantes · v5: escena de la sala centrada, con sillas de oficina arrimadas a los lados de la mesa · v4: sin puerta, mesa rectangular larga y entrada del personaje por la derecha · v3, 4:13): tras salir del escritorio remoto, cerrar SalaRDP con la X
  de su ventana para volver al menú principal (escritorio de la sala) + aviso «Nunca apagues el ordenador de la sala».
  Corregido un tramo sin música en el vídeo 1 (la pista duraba 2:00 y el vídeo 2:20): `video/montar.py` ahora regenera la música
  si se queda más corta que el vídeo.
