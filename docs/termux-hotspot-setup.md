# Nodo central en hotspot (Android + Termux)

Esta guía monta el teléfono de alguien del equipo como **nodo central**:
hace de hotspot WiFi local (sin internet) y corre el servidor de
`server/bitacora-central.js`, para que los demás celulares conectados a ese
WiFi vean el mismo tablero de la bitácora S3 en tiempo (casi) real, incluso
con la conexión entre dispositivos intermitente.

**Solo funciona bien en Android.** En iPhone, Apple no permite correr un
servidor de forma confiable en segundo plano sin una app nativa dedicada —
si el equipo es 100% iPhone, usa en cambio la app de un solo dispositivo
([`tools/bitacora-s3-offline.html`](../tools/bitacora-s3-offline.html)) y
consolida por CSV al final del turno.

## Antes de la emergencia (requiere internet, una sola vez)

Esto **no se puede hacer durante la emergencia** — instala y prueba esto en
un simulacro, con anticipación.

1. Instala **Termux** desde F-Droid (no la versión de Play Store, que está
   desactualizada y sin soporte): https://f-droid.org/packages/com.termux/
2. Abre Termux y corre:
   ```
   pkg update && pkg upgrade
   pkg install nodejs git
   ```
3. Clona (o copia por USB/Bluetooth/AirDrop-equivalente) este repositorio al
   teléfono:
   ```
   git clone https://github.com/darthdexter/usar-life-detection
   cd usar-life-detection/server
   ```
4. Prueba que arranca:
   ```
   node bitacora-central.js
   ```
   Debe imprimir `Bitácora S3 (nodo central) escuchando en el puerto 8080…`.
   Detén la prueba con `Ctrl+C`.
5. (Opcional, recomendado) Instala `Termux:API` y usa
   `termux-wake-lock` para que Android no mate el proceso ni apague la
   pantalla mientras el servidor corre en segundo plano.
6. Deja el teléfono elegido como nodo central con batería cargada y la app
   lista — no necesita hacer nada más hasta el día de la emergencia.

## Durante la emergencia (sin internet)

**En el teléfono central:**

1. Activa el hotspot WiFi: *Ajustes → Conexiones → Punto de acceso móvil*.
   No necesita datos móviles ni internet — el hotspot funciona como red
   local aunque no tenga señal de datos.
2. Anota o ten a la vista la IP del teléfono en esa pantalla de ajustes
   (normalmente algo como `192.168.43.1`, pero varía por fabricante).
3. Abre Termux y corre:
   ```
   cd usar-life-detection/server
   node bitacora-central.js
   ```
4. Mantén la pantalla encendida o usa `termux-wake-lock` — si Android pone
   el teléfono a dormir, el servidor se puede detener.
5. (Opcional) Abre tú mismo `http://localhost:8080` en el navegador del
   mismo teléfono para usarlo también como un nodo más.

**En cada teléfono del equipo (incluido el central si quiere otro
dispositivo abierto):**

1. Conéctate al WiFi del hotspot del teléfono central (no a datos móviles).
2. Abre el navegador y ve a `http://<IP-del-teléfono-central>:8080`
   (ej. `http://192.168.43.1:8080`).
3. Registra lecturas normalmente. El tablero que ves se actualiza cada
   pocos segundos con lo que registran todos los dispositivos conectados.

## Qué pasa si se corta la conexión

Cada teléfono guarda sus propias lecturas en el navegador antes de
intentar enviarlas. Si pierde la señal del hotspot (típico entre
escombros o si alguien se aleja), sigue reintentando solo cada pocos
segundos — no se pierde ninguna lectura, y el panel "Pendientes de
sincronizar" muestra cuántas están en espera. No hace falta reiniciar
nada ni reintentar manualmente (aunque el botón "Reintentar sincronización
ahora" existe por si acaso).

El tablero mostrado puede quedarse desactualizado mientras un dispositivo
está desconectado — el aviso de estado en la parte superior lo indica
("Sin conexión al nodo central — mostrando último tablero conocido").

## Respaldo de los datos

- Desde el teléfono central: botón **"Exportar CSV"** en la app, o abrir
  directamente `http://localhost:8080/api/export.csv`.
- Los datos también quedan en `server/data/lecturas.json` en el teléfono
  central mientras el proceso siga vivo — respáldalo (copiarlo a otro medio)
  al terminar el turno, antes de cerrar la app.

## Cuántos dispositivos caben

El hotspot del teléfono central normalmente acepta entre 8 y 10
dispositivos (límite del propio Android/fabricante, no de esta app). El
servidor además aplica su propio límite de software (10 por defecto) y
reserva 3 espacios aparte para una futura red de varios nodos centrales —
ver [`docs/arquitectura-red.md`](./arquitectura-red.md) para el detalle y
cómo ajustar esos números (`MAX_DISPOSITIVOS`, `RESERVA_MAESTROS`). Si el
nodo está lleno, cada dispositivo lo ve en un aviso y sigue guardando sus
lecturas/mensajes/fotos localmente hasta que haya espacio — no se pierde
nada, solo se retrasa la sincronización.

## Recordatorio de las reglas del repo

Esta herramienta sigue siendo practitioner-gated: nunca produce un
resultado de "despejado", los pesos/umbrales no están validados hasta
hacer pruebas de simulacro con un socio institucional, y no debe usarse
para decisiones de campo reales sin ese partner. Ver
[`docs/acoustic-detection.md`](./acoustic-detection.md) y el
[marco de seguridad de Communitech](https://github.com/darthdexter/communitech/blob/main/docs/safety-regulatory-framework.md).
