# Formaciones HCP · calendario y reservas para tablet

Aplicación web (ASP.NET Core 8 MVC) que se publica en **IIS** y se abre a pantalla completa en una **tablet Linux en horizontal**. Muestra las formaciones que imparten **empresas colaboradoras externas** en la sala de formación, como **tarjetas con foto** que se **deslizan** con el dedo, y permite **reservar o cancelar plaza** desde la propia pantalla. Una persona encargada gestiona el calendario desde un **panel web** al que entra con su **usuario de Windows**.

![Tablet: tarjeta central con foto y las vecinas asomando](docs/tablet.jpg)

**En la tablet**
- **Tarjetas que asoman:** la formación activa ocupa el centro y a los lados se ven la anterior y la siguiente. Se pasa de una a otra **deslizando**, con las flechas, tocando una tarjeta vecina o tocando los **puntos** de abajo (separados por meses; los huecos son formaciones ya realizadas).
- Cada tarjeta muestra la **foto de portada** a sangre, el **logo y el nombre de la empresa que organiza**, el título, el día y el horario (bloque Lime), el ponente, la sala, la duración, las **plazas libres** y el botón **Reservar plaza**. El fondo de la pantalla toma la foto activa, desenfocada.
- Sin foto, la tarjeta usa un color de la marca (Violet, Pink o grafito) con el símbolo plus.
- Al abrir se muestra **la próxima** formación; hacia atrás se ven las realizadas del último mes. Botón **Próxima** para volver.
- **Reservar plaza:** **nombre y correo obligatorios**, con **teclado táctil propio**. La confirmación se muestra solo en pantalla (no se envía correo). No admite dos reservas con el mismo correo ni con el mismo nombre (sin distinguir mayúsculas ni tildes), ni más inscritos que plazas, aunque reserven a la vez.
- **Cancelar plaza:** en la tarjeta, «¿No puedes ir? Cancelar mi plaza» pide **el mismo correo con el que se reservó** y libera la plaza. Se puede hasta la hora de inicio.
- **Modo reposo:** si nadie toca la pantalla durante 1 min, vuelve a la próxima formación y las va pasando solas cada 10 s. Se actualiza cada minuto y se recarga sola al publicar una versión nueva.

![Reserva de plaza con teclado táctil](docs/reserva.jpg)

## Diseño según el Manual de marca HCP v1.0

| Elemento | Aplicación |
|---|---|
| **Paleta (2.8)** | Fondo negro; **HCP Lime `#D8FF00`** como acento (bloque de fecha, botón *Reservar plaza*, punto activo, iconos). **HCP Violet `#6B35FF`** y **HCP Pink `#FF006E`** para estados (*En curso*, *Completa*) y para las tarjetas sin foto. *HCP Gray* para las formaciones realizadas. Texto negro sobre Lime y blanco sobre Violet/Pink. |
| **Símbolo plus (2.3, 2.7)** | En los botones, en la confirmación y como gran elemento gráfico de las tarjetas sin foto. |
| **Logotipo (2.4, 2.5)** | Vectorial, extraído del manual, con altura mínima de 50 px. |
| **Logos de las empresas** | Siempre sobre una placa blanca, para que cualquier logo (con sus colores) se lea sobre la foto. |
| **Tipografía (4.x)** | Titulares en *Px Grotesk* con tracking negativo; texto en *HCP/APK Narrative*; etiquetas en *Narrative Mono*. Son fuentes comerciales y **no se incluyen**: se usan *Inter Tight*, *Inter* e *IBM Plex Mono* (libres, en `wwwroot/fonts`). Si tienes las licencias, copia los `.woff2` a `wwwroot/fonts` y añade sus `@font-face` en `kiosk.css` y `admin.css` con los nombres `"Px Grotesk"`, `"HCP Narrative"` y `"HCP Narrative Mono"`: las hojas de estilo ya los priorizan. |

## Estructura

```
Formaciones/
├─ Formaciones.csproj
├─ Program.cs                     arranque, HTTPS, clave de la tablet, acceso al panel (Windows o contraseña)
├─ appsettings.json               configuración (sin secretos)
├─ web.config                     hosting in-process en IIS + cabeceras de seguridad
├─ Controllers/
│  ├─ HomeController.cs           tablet + API (/api/trainings, /api/token, …/register, …/cancel) + imágenes (/media)
│  └─ AdminController.cs          panel /admin (formaciones, imágenes, inscritos, CSV)
├─ Models/Models.cs
├─ Services/
│  ├─ TrainingStore.cs            archivo JSON con escritura atómica y copia .bak
│  ├─ TrainingService.cs          reglas: estado, plazas, validaciones, duplicados, cancelación
│  ├─ MediaStore.cs               fotos y logos subidos (solo JPG/PNG/WebP), limpieza de los que no se usan
│  ├─ OfficeClock.cs              hora de la oficina (zona horaria del servidor)
│  └─ SampleData.cs               formaciones de ejemplo (empresas ficticias)
├─ Views/ (tablet, panel, iconos SVG)
├─ wwwroot/ (css, js, fuentes, logo, imágenes de ejemplo, manifest)
├─ deploy/install-iis.ps1         instalador / actualizador para IIS
└─ kiosk-linux/                   arranque de la tablet Linux
```

No necesita base de datos: las formaciones y las inscripciones se guardan en `App_Data/formaciones.json` y las imágenes en `App_Data/media`, en el servidor. Cada cambio se escribe de forma atómica y se conserva la versión anterior como `.bak`; el instalador hace además una copia con fecha antes de cada actualización. **Incluye `App_Data` en la copia de seguridad del servidor.**

## 1. Probar en tu equipo

Requiere el SDK de .NET 8. En local el panel usa contraseña (la autenticación de Windows la aporta IIS).

```bash
cd Formaciones
RequireHttps=false PathBase=/formaciones Admin__Password=prueba dotnet run --urls http://localhost:5080
```

- Tablet: <http://localhost:5080/formaciones/> (pon la ventana del navegador en horizontal o usa el modo dispositivo con 1280×800).
- Panel: <http://localhost:5080/formaciones/admin> (contraseña `prueba`).

En PowerShell: `$env:RequireHttps="false"; $env:PathBase="/formaciones"; $env:Admin__Password="prueba"; dotnet run --urls http://localhost:5080`

La primera vez se crean **formaciones de ejemplo** de empresas ficticias, con fotos y logos generados, para ver el diseño. Bórralas desde el panel, arranca con `App__SeedSampleData=false` o borra la carpeta `App_Data`.

## 2. Publicar en IIS (aplicación `/formaciones`)

**Requisitos del servidor:** Windows Server con el rol *Servidor web (IIS)*, el [**.NET 8 Hosting Bundle**](https://dotnet.microsoft.com/download/dotnet/8.0) (después `iisreset`) y un sitio con **enlace HTTPS** y certificado válido. Para entrar al panel con el usuario de Windows, el servidor debe estar **unido al dominio**.

1. En una máquina con el SDK, dentro de `Formaciones`: `dotnet publish -c Release -o .\publish`
2. Copia la carpeta `publish` y `deploy\install-iis.ps1` al servidor.
3. PowerShell **como administrador**:
   ```powershell
   .\install-iis.ps1 -SourcePath .\publish -AdminGroup "HCP\Formacion-Gestores" -KioskKey "<clave-larga-aleatoria>" -NoSampleData
   ```
   - `-AdminGroup`: grupo del Directorio Activo cuyos miembros pueden gestionar las formaciones (varios, separados por comas). Con `-AdminUsers "HCP\mgarcia"` se da acceso a personas concretas.
   - Sin dominio: `-UsePassword` (pide una contraseña única de forma oculta).
   - `-Room "Sala de formación"`: nombre de la sala que se propone en cada formación nueva.

   El script:
   - crea el Application Pool `Formaciones` (sin código administrado, siempre activo, **un solo proceso**),
   - crea la aplicación `/formaciones` bajo *Default Web Site* (`-SiteName` para otro sitio; `-AppName` para otra ruta),
   - instala y activa la **autenticación de Windows** junto a la **anónima** solo en `/formaciones`: la tablet entra sin usuario y solo `/admin` identifica a quien entra,
   - guarda el grupo, la clave de la tablet y la sala en `appsettings.Production.json` con permisos NTFS restringidos,
   - da permiso de escritura en `App_Data` a la identidad del pool.
4. Comprueba `https://<servidor>/formaciones/?key=<clave>` y, desde un PC del dominio, `https://<servidor>/formaciones/admin`.

**Entrar al panel sin que pida usuario:** Edge y Chrome envían el usuario de Windows automáticamente a los sitios de la zona **Intranet local**. Si el navegador pide usuario y contraseña, añade `https://<servidor>` a esa zona (Opciones de Internet > Seguridad > Intranet local > Sitios, o por directiva de grupo).

**Actualizar:** vuelve a publicar y ejecuta `.\install-iis.ps1 -SourcePath .\publish`. Conserva datos, imágenes, logs y configuración, y hace una copia de los datos. La tablet detecta la nueva versión y se recarga sola.

**Instalación manual (sin script):** crea un pool *Sin código administrado* con *Maximum Worker Processes = 1* y una aplicación `formaciones` que apunte a la carpeta publicada; en *Autenticación* de la aplicación habilita **Anónima** y **Windows**; da permiso de **Modificar** sobre `App_Data` a `IIS AppPool\<pool>`; y define en `appsettings.Production.json`:

```json
{ "Admin": { "Mode": "Windows", "Groups": "HCP\\Formacion-Gestores" }, "Kiosk": { "AccessKey": "<clave>" } }
```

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

## 4. Panel de gestión (`/formaciones/admin`)

![Panel de gestión: formulario con vista previa de la tarjeta](docs/admin.jpg)

- **Acceso:** con el usuario de Windows, sin contraseña, si pertenece al grupo configurado. Quien no esté en el grupo ve «Sin acceso» y a qué grupo pedir que le añadan. Cada formación guarda quién hizo el último cambio.
- **Nueva formación:** título, **empresa organizadora** (autocompleta las ya usadas), ponente, día, horario, sala (propone la habitual), plazas, descripción, **foto de portada**, **logo de la empresa** y si es visible en la tablet. A la derecha, una **vista previa** de cómo se verá la tarjeta.
- **Imágenes:** JPG, PNG o WebP. El navegador las **reduce antes de subirlas** (portada a 1920 px, logo a 800 px), así que se puede subir una foto del móvil sin más. Si la empresa ya tiene logo de otra formación, **se reutiliza** solo. Las imágenes que dejan de usarse se borran.
- **Detalle:** portada, datos, lista de inscritos (con fecha y si se apuntaron desde la tablet o el panel), **añadir** o **quitar** inscripciones (cancelación desde la plataforma), **exportar CSV** y **duplicar** (para repetir una formación en otra fecha con las mismas imágenes).
- **Exportar inscritos:** CSV de todas las formaciones (separador `;`, se abre directamente en Excel).
- No deja bajar las plazas por debajo de los inscritos ni guardar una hora de fin anterior a la de inicio.

## 5. Configuración (`appsettings.json` / `appsettings.Production.json`)

| Clave | Por defecto | Descripción |
|---|---|---|
| `App:Title` | Formaciones | Nombre en la cabecera |
| `App:Room` | Sala de formación | Sala habitual (se propone en cada formación nueva) |
| `App:TimeZone` | Romance Standard Time | Zona horaria de la oficina (Madrid) |
| `App:PastDays` | 30 | Días hacia atrás que se siguen mostrando formaciones realizadas |
| `App:IdleSeconds` | 60 | Sin tocar la pantalla, vuelve a la próxima formación |
| `App:AutoplaySeconds` | 10 | En reposo, pasa a la siguiente cada N segundos (0 = no) |
| `App:RefreshSeconds` | 60 | Cada cuánto consulta cambios al servidor |
| `App:EmailDomains` | vacío | Dominios de correo admitidos, p. ej. `hcp.es,hcp.com` (vacío = cualquiera) |
| `App:CloseMinutesBefore` | 0 | Minutos antes del inicio en que se cierran las inscripciones |
| `App:MaxImageMb` | 8 | Tamaño máximo de cada imagen subida |
| `App:DataFile` / `App:MediaDir` | App_Data/… | Archivo de datos y carpeta de imágenes (ruta relativa o absoluta) |
| `App:SeedSampleData` | true | Crear formaciones de ejemplo si no hay archivo de datos |
| `Admin:Mode` | Password | `Windows` (usuarios del dominio, lo que configura el instalador con `-AdminGroup`) o `Password` |
| `Admin:Groups` | vacío | Modo Windows: grupos con acceso, `DOMINIO\Grupo`, separados por comas |
| `Admin:Users` | vacío | Modo Windows: usuarios con acceso aunque no estén en los grupos |
| `Admin:Password` | vacío | Modo Password: contraseña del panel |
| `Kiosk:AccessKey` | vacío | Clave de la tablet. Si se define, solo los dispositivos que la hayan usado ven la pantalla, reservan y cancelan. Vacía = cualquiera en la red puede hacerlo desde el navegador |
| `RequireHttps` | true | Redirige HTTP a HTTPS |
| `PathBase` | vacío | Solo para ejecutar fuera de IIS bajo `/formaciones` |

## 6. Seguridad y comportamiento

- **Sin plazas de más:** todas las reservas y cancelaciones pasan por un único bloqueo y se vuelve a comprobar el aforo justo antes de guardar (probado con 20 reservas simultáneas para 18 plazas libres: entran 18). Por eso el pool usa **1 proceso**.
- **Cancelar desde la tablet** exige escribir el correo exacto de la reserva. Si no coincide, la respuesta tarda un poco más, para que no se puedan probar correos al azar. La tablet nunca muestra nombres ni correos de los inscritos, solo el número; esos datos solo se ven en el panel.
- **Imágenes:** se comprueba el contenido real del archivo (no la extensión); no se admite SVG. Se guardan con un nombre aleatorio y nunca se sobrescriben.
- Las horas se calculan con la **hora de la oficina** del servidor, no con el reloj de la tablet.
- Token antiforgery en cada reserva, cancelación y formulario del panel; cookies `HttpOnly`, `SameSite=Strict` y `Secure`; HTTPS + HSTS; cabeceras de seguridad. El CSV escapa las celdas que Excel podría interpretar como fórmulas.
- En modo contraseña, se compara en tiempo constante y con retardo ante intentos fallidos.

## 7. Problemas habituales

| Síntoma | Causa probable |
|---|---|
| La tablet muestra «Acceso no autorizado» | Abre una vez la URL con `?key=<clave>` |
| El panel pide usuario y contraseña de Windows | El servidor no está en la zona *Intranet local* del navegador (ver apartado 2) |
| «Sin acceso» en el panel | El usuario no está en `Admin:Groups`. Tras añadirlo al grupo, cierra y abre sesión en Windows |
| «La autenticación de Windows no está activa» | Habilita *Autenticación de Windows* en IIS para `/formaciones` o vuelve a ejecutar el instalador con `-AdminGroup` |
| Error al reservar o guardar; en el log, *Access denied* en `App_Data` | La identidad `IIS AppPool\Formaciones` no tiene permiso de Modificar en `App_Data` |
| No sube una foto grande | Supera `App:MaxImageMb` y el navegador no pudo reducirla: redúcela antes o sube el límite |
| Error HTTP 500.19 / 502.5 en IIS | Falta el Hosting Bundle o el pool no es *Sin código administrado* |
| Horas desplazadas | Revisa `App:TimeZone` |
| No se desliza con el dedo | Abre Chromium con `--touch-events=enabled` (ya lo hace `start-kiosk.sh`); con ratón también se puede arrastrar |
