# Programación de horarios · Residentado Médico

Aplicación web que arma automáticamente los horarios semanales de un programa de Residentado Médico (segunda especialidad) **sin cruces de horario** entre grupos ni entre docentes, y exporta todo a Excel.

**Página en línea:** https://bparedes1993.github.io/bap-horarios-residentado/ (disponible una vez activado GitHub Pages; ver más abajo)

## Qué hace

- **Importa el plan de estudios** desde Excel (`.xlsx`, `.xls`, `.xlsm`, `.ods`), `.csv`, **PDF** (con texto, no escaneado) o **Word** (`.docx`, en tablas). Reconoce cada especialidad ("SEGUNDA ESPECIALIDAD EN …"), los años ("PRIMER AÑO", "SEGUNDO AÑO"…), los códigos, las horas teóricas y prácticas, y los días y horas que ya estén anotados ("lunes 8-12", "martes 12-4 pm").
- **Genera el horario automáticamente**:
  - ningún grupo (especialidad × año) tiene dos cursos a la vez;
  - ningún docente dicta dos sesiones a la vez;
  - respeta la disponibilidad y el máximo de bloques semanales de cada docente;
  - respeta los días sugeridos en el plan cuando es posible;
  - los cursos generales (Salud Mental, Metodología, Salud Pública) pueden dictarse en una sola sesión conjunta para todas las especialidades del mismo año.
- **Edición manual con control de cruces**: arrastra una sesión a otra celda (verde = libre, rojo = cruce) o ábrela para cambiar día, bloque y docente. Las sesiones bloqueadas no se mueven al regenerar. Tiene deshacer (Ctrl+Z).
- **Docentes**: registro manual o importación desde Excel/CSV/PDF/Word con plantilla descargable; áreas que dictan, programas, disponibilidad por bloque y carga máxima.
- **Reportes en Excel** con formato listo para imprimir y totales con fórmulas:
  - libro completo;
  - horarios por especialidad;
  - horarios y carga por docente;
  - listado de sesiones;
  - conflictos y pendientes.
- **Respaldo** del proyecto completo en `.json` y restauración.

## Versión comercial (cuentas y nube)

La página publicada funciona como un servicio en línea, sin costo de infraestructura (GitHub Pages + plan gratuito de Supabase):

- **Portada** con descripción del producto, planes y formulario de registro/ingreso.
- **Cuentas** con correo y contraseña, confirmación por correo y recuperación de contraseña.
- **Instituciones**: cada cliente registra la suya y recibe **30 días de prueba** con todas las funciones y hasta 3 usuarios.
- **Periodos**: cada institución guarda varios periodos académicos (2025-1, 2025-2…) en la nube; se pueden duplicar, renombrar y eliminar.
- **Equipo**: el administrador invita por correo a editores o usuarios de solo lectura, hasta el límite de su plan.
- **Licencias**: al vencer la prueba o el plan, la institución queda en solo lectura (puede ver y exportar, no editar) y ve tu texto de contacto.
- **Panel del dueño** (solo para `brparedes1993@gmail.com`): lista todas las instituciones, su uso y última edición; permite cambiar plan, fecha de vencimiento (+30 días, +1 año), máximo de usuarios y notas de pago, y editar el texto de contacto y el precio que muestra la portada.
- **Si no llega el correo de confirmación**: la página muestra qué revisar (spam, promociones), un botón para **reenviarlo** (cada 60 s) y avisa si el correo ya tenía cuenta. Como último recurso, en *Panel del dueño → Cuentas sin confirmar* activas la cuenta con un clic.
- **Guardado seguro**: si dos personas editan el mismo periodo a la vez, la segunda ve un aviso y elige qué versión conservar.
- **Modo demo** sin cuenta, que guarda en el navegador.

Los permisos se aplican en la base de datos (Row Level Security), no solo en la página: nadie puede ver datos de otra institución, cambiarse el plan o editar con la licencia vencida.

### Configuración pendiente en Supabase (una sola vez)

En el proyecto de Supabase **bap-apu-platform** → *Authentication → URL Configuration*, agrega en **Redirect URLs**:

```
https://bparedes1993.github.io/bap-horarios-residentado/
```

Así los enlaces de confirmación de cuenta y de recuperación de contraseña vuelven a esta página.

### Cómo cobrar

1. El cliente crea su cuenta y usa la prueba de 30 días.
2. Cuando decide contratar, te paga por el medio que prefieras (transferencia, Yape, Plin, factura).
3. En **Panel del dueño**, eliges su plan, pulsas **+1 año** y **Guardar**. Queda activo al instante.

### Base de datos

El esquema está en `supabase/001_horarios_esquema.sql`. Las tablas llevan el prefijo `rh_` y conviven con las de otra app en el mismo proyecto de Supabase sin mezclar datos.

## Cómo se usa

1. Abre la página.
2. En **Cursos**, pulsa *Importar plan* y elige el archivo del plan de estudios. Si no importas nada, la página trae cargado el plan 2025-1 de ejemplo.
3. En **Docentes**, descarga la *Plantilla*, llénala e impórtala.
4. Pulsa **Generar horario automático**.
5. Revisa **Tablero** y **Horarios**, ajusta lo necesario y descarga los reportes desde **Reportes**.

## Dónde se guardan los datos

- **Con cuenta**: en Supabase, por institución y periodo.
- **Modo demo**: en el navegador (`localStorage`).
- **Respaldo manual**: *Reportes → Descargar respaldo* genera un `.json` que se restaura en cualquier modo.

## Estructura del repositorio

| Ruta | Contenido |
|---|---|
| `index.html` | La aplicación completa ya armada (es lo que publica GitHub Pages). |
| `src/core.js` | Motor: lector del plan, lector de PDF, generador de horarios y detector de conflictos. |
| `src/app.js` | Interfaz, importaciones y reportes Excel. |
| `src/app.html` | Portada, plantilla HTML y estilos. |
| `src/nube.js` | Cuentas, instituciones, periodos, equipo, licencias y guardado en Supabase. |
| `supabase/001_horarios_esquema.sql` | Tablas, permisos y funciones de la base de datos. |
| `datos/cursos.json` | Plan de estudios precargado (14 especialidades, 327 cursos). |
| `build.py` | Une `src/` y `datos/` en `index.html`. |
| `pruebas/` | Pruebas en Node del lector de Excel/PDF y del generador. |

### Modificar y volver a publicar

```bash
python3 build.py          # regenera index.html
git add -A && git commit -m "…" && git push
```

### Pruebas

```bash
npm install
node pruebas/prueba-excel.js ruta/al/plan.xlsx      # lee el plan y genera horarios
node pruebas/prueba-pdf.js ruta/al/plan.pdf         # compara la lectura del PDF con datos/cursos.json
python3 pruebas/prueba-nube.py                      # recorre registro, periodos, equipo, licencia y panel con un Supabase simulado (requiere Playwright)
```

## Activar la página en línea (GitHub Pages)

1. En GitHub, entra a **Settings → Pages** de este repositorio.
2. En *Build and deployment → Source*, elige **Deploy from a branch**.
3. En *Branch*, elige **main** y la carpeta **/ (root)**, y pulsa **Save**.
4. En uno o dos minutos la página queda en `https://bparedes1993.github.io/bap-horarios-residentado/`.

## Librerías (se cargan desde CDN)

- [ExcelJS](https://github.com/exceljs/exceljs): exportación con formato.
- [SheetJS](https://sheetjs.com): lectura de `.xls`, `.ods` y `.csv`.
- [PDF.js](https://mozilla.github.io/pdf.js/): lectura de PDF.
- [Mammoth](https://github.com/mwilliamson/mammoth.js): lectura de Word.
- [supabase-js](https://github.com/supabase/supabase-js): cuentas y base de datos.

## Límites del plan gratuito de Supabase

- 500 MB de base de datos, suficiente para cientos de instituciones (cada periodo ocupa unos 150 KB).
- 50 000 usuarios activos al mes.
- El correo de confirmación integrado tiene un límite bajo de envíos por hora. Si crecen los registros, conecta un SMTP gratuito (por ejemplo Brevo o Resend) en *Authentication → SMTP Settings*.
- Un proyecto gratuito se **pausa tras 7 días sin actividad**. Se reactiva desde el panel de Supabase; con clientes usándolo a diario no ocurre.
