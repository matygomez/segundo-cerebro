# Pruebas (Playwright)

**Todas de una:** `python3 pruebas/correr.py` (sirve la app sola en el puerto 8765, corre de a 4 y muestra un resumen).
**Algunas:** `python3 pruebas/correr.py bit` (solo las que tengan "bit" en el nombre), o una suelta:
`cd pruebas && TZ=America/Argentina/Buenos_Aires python3 test_020.py` con la app servida (`python3 -m http.server 8765` en la raíz).
Corré la lista completa antes de cada versión y si tocaste `js/core/`. Las capturas quedan en `capturas/` (no se suben).
Si falta Playwright: `pip install playwright --break-system-packages` (la versión de Python tiene que usar el mismo Chromium que trae el entorno).

| Módulo | Pruebas |
|---|---|
| Servidor (Firebase falso en `servidor/fake/`) | servidor/t_sync (entrar, subir, traer, en vivo, registro muy grande), servidor/t_cuenta (perfil, salir), servidor/t_drive (orden de Drive, copia del día, salir borrando) |
| Tareas | tareas-pc/interaccion.js (tildar, detalle, plegar, filtros, agregar, arrastrar), test_widget_ventana |
| Inicio | test_inicio_pc |
| Hábitos y metas + Planificador | test_020 |
| Bitácora | test_bit, test_bit3, test_bit4, test_carpeta, test_espejo, test_ordenar, test_revisar_lateral, test_sin_analizar, test_visor_zoom |
| Finanzas | test_fondo_futuro, test_fondo_sobra, test_hist_pres, test_credito_mes, test_cuotas_ajuste, test_futuros, test_no_lo_uso, test_tarjeta_mes, test_022 (controlar resumen) |

Ojo: `tareas-pc/interaccion.js` usa tareas con hora de hoy (tarde y noche); corrida después de las ~18 h falla "Hoy: momentos sin número" porque esas tareas ya pasaron a Vencidas. No es un error de la app (pasa igual en 0.48).

Datos de ejemplo compartidos: `semilla_tareas.py` (Tareas, `U`, `chk`) y `semilla_resumen.py` (Resumen). `fake_drive.py` hace de Google Drive.

## Pruebas viejas (`viejas/`)
Dejaron de andar antes de 0.48 porque buscan pantallas que cambiaron (Finanzas PC 0.39, Inicio y celular 0.41–0.42,
Calendario en Semana) o un archivo que nunca se subió (`test_080.py`). Quedan como referencia de qué revisaban:
al pasar cada módulo al molde nuevo, se reescriben sus pruebas y salen de `viejas/`.
Compras (test_compras) quedó acá porque el módulo está apagado. Las de Finanzas ya se rehicieron (0.49). Las que quedan prueban pantallas que ya no existen (botones rápidos del Inicio, Inicio y hojas viejas de Tareas, avisos viejos del Resumen, Bitácora vieja del celular) o dependen de `test_080.py`, que se perdió: se reescriben cuando se toque cada parte.
