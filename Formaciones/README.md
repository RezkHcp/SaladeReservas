# Formaciones HCP · calendario y reservas para tablet

Aplicación web (ASP.NET Core 8 MVC) que se publica en **IIS** y se abre a pantalla completa en una **tablet Linux en horizontal**. Muestra las formaciones de la oficina **una a una**, como diapositivas que se **deslizan** con el dedo a lo largo del tiempo, y permite **reservar plaza** desde la propia pantalla. Un **panel de administración** (desde cualquier PC) sirve para crear las formaciones, ver los inscritos y exportarlos a Excel.

![Tablet: una formación por pantalla](docs/tablet.jpg)

- **Una formación por pantalla:** día en grande, horario, título, descripción, quién la imparte, lugar, modalidad, duración y plazas libres (cada cuadrado es una plaza).
- **Deslizar** a izquierda/derecha para pasar de una a otra (o las flechas). Al abrir se muestra **la próxima**; deslizando hacia atrás se ven las ya realizadas.
- **Línea de tiempo** inferior con todas las formaciones, separadas por meses y con la marca **HOY**: se toca una para ir a ella. Botón **Próxima** para volver.
- **Filtro por departamento** (Architecture, Landscape, Engineering, General).
- **Reservar plaza:** nombre y apellidos (y correo, opcional u obligatorio) con **teclado táctil propio**. No admite dos reservas de la misma persona (ignora mayúsculas y tildes) ni más inscritos que plazas, aunque reserven a la vez desde dos sitios.
- **Modo reposo:** si nadie toca la pantalla durante 1 min, vuelve a la próxima formación y las va pasando solas cada 12 s (configurable). Se actualiza cada minuto y se recarga sola al publicar una versión nueva.

![Reserva de plaza con teclado táctil](docs/reserva.jpg)

## Diseño según el Manual de marca HCP v1.0

| Elemento | Aplicación |
|---|---|
| **Color por departamento (5.3)** | Cada formación toma el color de su área: **Architecture = HCP Lime `#D8FF00`**, **Landscape = HCP Violet `#6B35FF`**, **Engineering = HCP Pink `#FF006E`**. *General* usa un fondo neutro. Texto negro sobre Lime y blanco sobre Violet/Pink (2.8). |
| **Símbolo plus (2.3, 2.7)** | En la etiqueta de departamento, en el botón *Reservar plaza* y en la línea de tiempo, donde se colorea según el departamento sobre negro. |
| **Logotipo (2.4, 2.5)** | Vectorial, extraído del manual, con altura mínima de 50 px. |
| **Retícula** | Como las páginas del manual: filetes finos y columna izquierda (≈26 %) para fecha y datos, columna derecha para el contenido. |
| **Tipografía (4.x)** | Titulares en *Px Grotesk* con tracking negativo; texto en *HCP/APK Narrative*; etiquetas en *Narrative Mono*. Son fuentes comerciales y **no se incluyen**: se usan *Inter Tight*, *Inter* e *IBM Plex Mono* (libres, en `wwwroot/fonts`). Si tienes las licencias, copia los `.woff2` a `wwwroot/fonts` y añade sus `@font-face` en `kiosk.css` y `admin.css` con los nombres `"Px Grotesk"`, `"HCP Narrative"` y `"HCP Narrative Mono"`: las hojas de estilo ya los priorizan. |

## Estructura

```
Formaciones/
├─ Formaciones.csproj
├─ Program.cs                     arranque, HTTPS, clave de la tablet, login del panel
├─ appsettings.json               configuración (sin secretos)
├─ web.config                     hosting in-process en IIS + cabeceras de seguridad
├─ Controllers/
│  ├─ HomeController.cs           pantalla de la tablet + API (/api/trainings, /api/token, /api/trainings/{id}/register)
│  └─ AdminController.cs          panel /admin (formaciones, inscritos, CSV)
├─ Models/Models.cs
├─ Services/
│  ├─ TrainingStore.cs            archivo JSON con escritura atómica y copia .bak
│  ├─ TrainingService.cs          reglas: estado, plazas, validaciones, duplicados
│  ├─ OfficeClock.cs              hora de la oficina (zona horaria del servidor)
│  └─ SampleData.cs               formaciones de ejemplo (primera puesta en marcha)
├─ Views/ (tablet, panel, iconos SVG)
├─ wwwroot/ (css, js, fuentes, logo, manifest)
├─ deploy/install-iis.ps1         instalador / actualizador para IIS
└─ kiosk-linux/                   arranque de la tablet Linux
```

No necesita base de datos: las formaciones y las inscripciones se guardan en `App_Data/formaciones.json` en el servidor. Cada cambio se escribe de forma atómica y se conserva la versión anterior como `.bak`; el instalador hace además una copia con fecha antes de cada actualización. Inclúyelo en la copia de seguridad del servidor.

## 1. Probar en tu equipo

Requiere el SDK de .NET 8.

```bash
cd Formaciones
RequireHttps=false PathBase=/formaciones Admin__Password=prueba dotnet run --urls http://localhost:5080
```

- Tablet: <http://localhost:5080/formaciones/> (pon la ventana del navegador en horizontal o usa el modo dispositivo con 1280×800).
- Panel: <http://localhost:5080/formaciones/admin> (contraseña `prueba`).

En PowerShell: `$env:RequireHttps="false"; $env:PathBase="/formaciones"; $env:Admin__Password="prueba"; dotnet run --urls http://localhost:5080`

La primera vez se crean **formaciones de ejemplo** para ver el diseño; bórralas desde el panel o arranca con `App__SeedSampleData=false` (o borra `App_Data/formaciones.json`).

## 2. Publicar en IIS (aplicación `/formaciones`)

**Requisitos del servidor:** Windows Server con el rol *Servidor web (IIS)*, el [**.NET 8 Hosting Bundle**](https://dotnet.microsoft.com/download/dotnet/8.0) (después `iisreset`) y un sitio con **enlace HTTPS** y certificado válido.

1. En una máquina con el SDK, dentro de `Formaciones`: `dotnet publish -c Release -o .\publish`
2. Copia la carpeta `publish` y `deploy\install-iis.ps1` al servidor.
3. PowerShell **como administrador**:
   ```powershell
   .\install-iis.ps1 -SourcePath .\publish -KioskKey "<clave-larga-aleatoria>" -NoSampleData
   ```
   Pedirá la contraseña del panel de forma oculta. El script:
   - crea el Application Pool `Formaciones` (sin código administrado, siempre activo, **un solo proceso**),
   - crea la aplicación `/formaciones` bajo *Default Web Site* (`-SiteName` para otro sitio; `-AppName` para otra ruta),
   - guarda la contraseña del panel y la clave de la tablet en `appsettings.Production.json` con permisos NTFS restringidos,
   - da permiso de escritura en `App_Data` a la identidad del pool.
4. Comprueba `https://<servidor>/formaciones/?key=<clave>` y `https://<servidor>/formaciones/admin`.

**Actualizar:** vuelve a publicar y ejecuta `.\install-iis.ps1 -SourcePath .\publish`. Conserva datos, logs y configuración, y hace una copia de los datos. La tablet detecta la nueva versión y se recarga sola.

**Instalación manual (sin script):** crea un pool *Sin código administrado* con *Maximum Worker Processes = 1*, una aplicación `formaciones` que apunte a la carpeta publicada, da permiso de **Modificar** sobre `App_Data` a `IIS AppPool\<pool>` y define `Admin__Password` y `Kiosk__AccessKey` como variables de entorno o en `appsettings.Production.json`.

> Convive sin problemas con la app de reservas de sala (`/salareservas`) en el mismo sitio de IIS: cada una tiene su pool, su carpeta y sus cookies.

## 3. Tablet Linux (horizontal, pantalla completa)

Instala Chromium (`sudo apt install chromium` o `chromium-browser`) y copia la carpeta `kiosk-linux` a la tablet.

```bash
chmod +x start-kiosk.sh
FORM_URL="https://servidor.tudominio.com/formaciones/" FORM_KEY="<clave>" ./start-kiosk.sh
```

`start-kiosk.sh` espera a que haya red, apaga el salvapantallas (X11), oculta el cursor si existe `unclutter`, abre Chromium con `--kiosk` y **lo reabre si se cierra o falla**. La primera vez entra con `?key=` y guarda una cookie segura de un año en su propio perfil (`~/.config/formaciones-kiosk`).

- **Arranque automático:** edita la ruta, la URL y la clave de `formaciones-kiosk.desktop` y cópialo a `~/.config/autostart/` (con inicio de sesión automático en la tablet).
- **Orientación:** la interfaz está pensada para **horizontal**. Si la tablet arranca en vertical, fija la rotación en la configuración de pantalla del sistema o usa `FORM_ROTATE=right` (o `left`) con X11.
- **Pantalla siempre encendida:** X11 → ya lo hace el script. GNOME/Wayland → `gsettings set org.gnome.desktop.session idle-delay 0` y `gsettings set org.gnome.settings-daemon.plugins.power sleep-inactive-ac-type 'nothing'`. La app además pide un *wake lock* al navegador.
- **Certificado de una CA interna:** `sudo apt install libnss3-tools` y `certutil -d sql:$HOME/.pki/nssdb -A -t "C,," -n "CA-interna" -i ca.crt`.
- **Sin pantalla completa automática** (para pruebas en un PC): abre una vez `…/formaciones/?fs=0` (`?fs=1` para volver).

## 4. Panel de administración (`/formaciones/admin`)

![Panel de administración](docs/admin.jpg)

- **Nueva formación:** título, departamento (define el color en la tablet), modalidad, día, horario, quién la imparte, lugar, plazas, descripción y si es visible en la tablet.
- **Detalle:** datos, lista de inscritos (con fecha y si se apuntaron desde la tablet o el panel), **añadir** o **quitar** inscripciones, **exportar CSV** y **duplicar** (para repetir una formación en otra fecha).
- **Exportar inscritos:** CSV de todas las formaciones (separador `;`, se abre directamente en Excel).
- No deja bajar las plazas por debajo de los inscritos ni guardar una hora de fin anterior a la de inicio.

## 5. Configuración (`appsettings.json` / `appsettings.Production.json`)

| Clave | Por defecto | Descripción |
|---|---|---|
| `App:Title` | Formaciones | Nombre en la cabecera |
| `App:TimeZone` | Romance Standard Time | Zona horaria de la oficina (Madrid) |
| `App:PastDays` | 60 | Días hacia atrás que se siguen mostrando formaciones realizadas |
| `App:IdleSeconds` | 60 | Sin tocar la pantalla, vuelve a la próxima formación |
| `App:AutoplaySeconds` | 12 | En reposo, pasa a la siguiente cada N segundos (0 = no) |
| `App:RefreshSeconds` | 60 | Cada cuánto consulta cambios al servidor |
| `App:RequireEmail` | false | Exigir correo al reservar |
| `App:EmailDomains` | vacío | Dominios admitidos, p. ej. `hcp.es,hcp.com` (vacío = cualquiera) |
| `App:CloseMinutesBefore` | 0 | Minutos antes del inicio en que se cierran las inscripciones |
| `App:DataFile` | App_Data/formaciones.json | Archivo de datos (ruta relativa o absoluta) |
| `App:SeedSampleData` | true | Crear formaciones de ejemplo si no hay archivo de datos |
| `Admin:Password` | vacío | Contraseña del panel (sin ella el panel no deja entrar) |
| `Kiosk:AccessKey` | vacío | Clave de la tablet. Si se define, solo los dispositivos que la hayan usado ven la pantalla y reservan. Vacía = cualquiera en la red puede consultar y reservar desde el navegador |
| `RequireHttps` | true | Redirige HTTP a HTTPS |
| `PathBase` | vacío | Solo para ejecutar fuera de IIS bajo `/formaciones` |

## 6. Seguridad y comportamiento

- **Sin plazas de más:** todas las reservas pasan por un único bloqueo y se vuelve a comprobar el aforo justo antes de guardar (probado con 10 reservas simultáneas para 3 plazas: entran 3). Por eso el pool usa **1 proceso**.
- Las horas se calculan con la **hora de la oficina** del servidor, no con el reloj de la tablet.
- Token antiforgery en cada reserva y en cada formulario del panel; cookies `HttpOnly`, `SameSite=Strict` y `Secure`; HTTPS + HSTS; cabeceras de seguridad. El CSV escapa las celdas que Excel podría interpretar como fórmulas.
- La tablet solo muestra el **número** de inscritos, nunca nombres ni correos; esos datos solo se ven en el panel.
- Contraseña del panel comparada en tiempo constante y con retardo ante intentos fallidos.

## 7. Problemas habituales

| Síntoma | Causa probable |
|---|---|
| La tablet muestra «Acceso no autorizado» | Abre una vez la URL con `?key=<clave>` |
| «El panel aún no tiene contraseña» | Falta `Admin:Password` en `appsettings.Production.json` (reinicia el pool tras cambiarlo) |
| Error al reservar o guardar; en el log, *Access denied* en `App_Data` | La identidad `IIS AppPool\Formaciones` no tiene permiso de Modificar en `App_Data` |
| Error HTTP 500.19 / 502.5 en IIS | Falta el Hosting Bundle o el pool no es *Sin código administrado* |
| Horas desplazadas | Revisa `App:TimeZone` |
| No se desliza con el dedo | Abre Chromium con `--touch-events=enabled` (ya lo hace `start-kiosk.sh`); con ratón también se puede arrastrar |
