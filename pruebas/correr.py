# Corre todas las pruebas que se mantienen al día y muestra un resumen.
# Uso (desde la raíz del repo o desde pruebas/):  python3 pruebas/correr.py [filtro]
#   filtro: solo las pruebas cuyo nombre lo contenga (ej. "bit" o "servidor").
# Sirve la app en http://localhost:8765/ si no hay nada sirviéndola.
# Corre de a 4 a la vez; cada prueba termina con "N ok M fallas" (o "FIN N ok M fallas").
import os, re, sys, subprocess, socket, time
from concurrent.futures import ThreadPoolExecutor

AQUI = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(AQUI)

PRUEBAS = [
    # Python (Playwright)
    'test_020.py', 'test_inicio_pc.py', 'test_widget_ventana.py',
    'test_bit.py', 'test_bit3.py', 'test_bit4.py', 'test_carpeta.py', 'test_espejo.py', 'test_ordenar.py',
    'test_revisar_lateral.py', 'test_sin_analizar.py', 'test_visor_zoom.py',
    'test_fondo_futuro.py', 'test_fondo_sobra.py', 'test_hist_pres.py',
    'test_credito_mes.py', 'test_cuotas_ajuste.py', 'test_futuros.py', 'test_no_lo_uso.py', 'test_tarjeta_mes.py', 'test_022.py',
    'servidor/t_sync.py', 'servidor/t_cuenta.py', 'servidor/t_drive.py',
    # Node (Playwright)
    'tareas-pc/interaccion.js',
]


def servidor_arriba():
    try:
        socket.create_connection(('localhost', 8765), timeout=1).close()
        return True
    except OSError:
        return False


def correr(nombre):
    ruta = os.path.join(AQUI, nombre)
    env = dict(os.environ, TZ='America/Argentina/Buenos_Aires')
    if nombre.endswith('.js'):
        env['NODE_PATH'] = subprocess.run(['npm', 'root', '-g'], capture_output=True, text=True).stdout.strip()
        cmd = ['node', ruta]
    else:
        cmd = [sys.executable, ruta]
    inicio = time.time()
    try:
        r = subprocess.run(cmd, cwd=os.path.dirname(ruta), env=env, capture_output=True, text=True, timeout=420)
        salida = r.stdout + r.stderr
    except subprocess.TimeoutExpired:
        salida = 'TIEMPO AGOTADO'
    m = re.findall(r'(\d+) ok,? (\d+) fallas', salida)
    if m:
        ok, mal = map(int, m[-1])
        estado = 'OK   ' if mal == 0 else 'FALLA'
        detalle = f'{ok} ok, {mal} fallas'
    else:
        estado, ok, mal = 'ERROR', 0, 1
        detalle = (salida.strip().splitlines() or ['sin salida'])[-1][:120]
    return nombre, estado, detalle, mal, round(time.time() - inicio), salida


def main():
    filtro = sys.argv[1] if len(sys.argv) > 1 else ''
    lista = [p for p in PRUEBAS if filtro in p]
    os.makedirs(os.path.join(AQUI, 'capturas'), exist_ok=True)
    web = None
    if not servidor_arriba():
        web = subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1)
    try:
        with ThreadPoolExecutor(4) as ex:
            resultados = list(ex.map(correr, lista))
    finally:
        if web: web.terminate()
    fallaron = 0
    for nombre, estado, detalle, mal, seg, salida in resultados:
        print(f'{estado}  {nombre:28} {detalle}  ({seg} s)')
        if mal:
            fallaron += 1
            for linea in salida.splitlines():
                if linea.startswith('FALLA'): print('        ', linea)
    print(f'\n{len(resultados) - fallaron} de {len(resultados)} pruebas sin fallas.')
    sys.exit(1 if fallaron else 0)


if __name__ == '__main__':
    main()
