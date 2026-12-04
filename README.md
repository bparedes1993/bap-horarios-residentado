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

## Cómo se usa

1. Abre la página.
2. En **Cursos**, pulsa *Importar plan* y elige el archivo del plan de estudios. Si no importas nada, la página trae cargado el plan 2025-1 de ejemplo.
3. En **Docentes**, descarga la *Plantilla*, llénala e impórtala.
4. Pulsa **Generar horario automático**.
5. Revisa **Tablero** y **Horarios**, ajusta lo necesario y descarga los reportes desde **Reportes**.

## Dónde se guardan los datos

En la versión de GitHub Pages los datos se guardan en el navegador de cada usuario (`localStorage`). No hay servidor ni cuentas: cada persona o institución trabaja con su propia copia. Para pasar el trabajo a otra computadora, usa **Reportes → Descargar respaldo** y luego **Restaurar** en la otra.

## Estructura del repositorio

| Ruta | Contenido |
|---|---|
| `index.html` | La aplicación completa ya armada (es lo que publica GitHub Pages). |
| `src/core.js` | Motor: lector del plan, lector de PDF, generador de horarios y detector de conflictos. |
| `src/app.js` | Interfaz, importaciones y reportes Excel. |
| `src/app.html` | Plantilla HTML y estilos. |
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
