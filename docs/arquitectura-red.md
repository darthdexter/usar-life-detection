# Límites de dispositivos y reserva para red de varios nodos

## Límite de dispositivos conectados

El techo real casi siempre es el **hotspot del teléfono**, no el servidor:
el límite de clientes WiFi de un hotspot Android lo define el sistema
operativo / fabricante, típicamente **8 a 10 dispositivos**, a veces menos.
Este software no puede cambiar ese límite — revísalo en el teléfono central,
en *Ajustes → Punto de acceso móvil* (en equipos Samsung suele mostrarse
explícitamente; en otros fabricantes puede no aparecer y simplemente dejar
de aceptar conexiones nuevas al llegar al tope).

El nodo central (`server/bitacora-central.js`) además aplica su propio
límite de **software**, pensado para quedar en o por debajo de ese límite
físico: por defecto **10 dispositivos**. La razón de tener un límite propio,
y no confiar solo en el del hotspot: cada lectura/mensaje/foto se guarda
reescribiendo un archivo JSON completo (ver `guardarLecturas` en el
servidor) — con demasiados dispositivos activos a la vez, muy
probablemente el hotspot ya cortó antes de que esto sea un problema, pero
el límite de software es la segunda línea de defensa.

Un dispositivo que deja de mandar señales de presencia durante 90 segundos
(típicamente porque se alejó del alcance del hotspot o se apagó) libera su
espacio automáticamente — no hace falta reiniciar nada ni hacer algo manual.

Para ajustar el límite al hotspot real de un teléfono específico:
```
MAX_DISPOSITIVOS=8 node bitacora-central.js
```

## Reserva para servidores maestros (red de varios nodos)

Se reservan, aparte del límite de dispositivos, **3 espacios** (configurable
con `RESERVA_MAESTROS`) para que en el futuro varios nodos centrales —
cada uno con su propio hotspot, cubriendo una zona física distinta del sitio
de derrumbe — puedan enlazarse entre sí y formar una red más amplia que el
alcance de un solo hotspot (p. ej. un edificio grande con varios puntos de
acceso, cada uno con su propio equipo de rescate).

```
RESERVA_MAESTROS=3 node bitacora-central.js
```

**Importante — qué existe hoy y qué no:**

- ✅ El registro de presencia distingue entre `dispositivo` (un teléfono
  normal) y `servidor-maestro` (un futuro nodo central actuando como par),
  y nunca deja que los dispositivos normales ocupen los espacios reservados
  para servidores maestros.
- ✅ Esto ya se puede probar: `POST /api/presencia` con
  `{"tipo":"servidor-maestro"}` ocupa uno de esos 3 espacios en vez de los
  10 de dispositivos normales.
- ❌ **Lo que falta construir:** el protocolo real de sincronización entre
  nodos — que dos nodos centrales que se conectan entre sí (por ejemplo,
  uno con su hotspot alcanzando al otro, o ambos conectados a un tercer
  punto de acceso común) se pasen entre sí las lecturas, mensajes y fotos
  que cada uno recibió de sus propios dispositivos, sin duplicar ni perder
  nada, y resolviendo qué pasa si el mismo sector aparece reportado en dos
  nodos distintos. Eso es un cambio de alcance real (requiere decidir cómo
  se identifican los nodos entre sí, cómo evitar IDs duplicados entre
  lecturas de distintos nodos, y qué tan seguido se sincronizan) — no se
  construyó todavía porque el pedido original fue "reservar los espacios",
  no implementar la sincronización completa.

**Siguiente paso, si se necesita de verdad en campo:** construir ese
protocolo de sincronización nodo-a-nodo antes del día en que haga falta,
no durante una emergencia — igual que el resto del nodo central, esto se
prueba en un simulacro.
