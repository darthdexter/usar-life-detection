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
  normal) y `servidor-maestro` (un nodo central actuando como par), y nunca
  deja que los dispositivos normales ocupen los espacios reservados.
- ✅ **La sincronización nodo-a-nodo ya está construida y probada.** Desde
  el panel "Red de nodos" en la interfaz (o `POST /api/sync/vincular`), un
  nodo central puede enlazarse con la dirección de otro. Cada nodo jala
  (pull) periódicamente las lecturas, mensajes y fotos del otro — incluidos
  los bytes de las fotos, no solo su índice — y las fusiona con las
  propias sin duplicar, usando un identificador estable por registro
  (`origen` + `id_origen`, el nodo que lo creó originalmente y su número
  ahí). El tablero de cada nodo termina reflejando la suma de lo que vieron
  todos los nodos enlazados: si un observador reporta en el nodo A y otro
  observador independiente reporta el mismo sector en el nodo B, ambos
  nodos convergen a "Prioridad" con 2 observadores — exactamente el
  comportamiento que se busca al ampliar la cobertura más allá de un solo
  hotspot.
  - Para enlazar dos nodos **ambos lados** deben vincularse entre sí (A
    agrega a B como peer, y B agrega a A) — un enlace de un solo lado
    sincroniza en una sola dirección.
  - Un nodo caído o fuera de alcance simplemente no sincroniza ese ciclo
    (se ve como "⚠ sin contacto" en el panel) y lo reintenta solo — ningún
    dato se pierde mientras tanto, cada nodo sigue funcionando de forma
    autónoma para sus propios dispositivos.
  - Probado con dos nodos reales en paralelo: lecturas de distinto
    observador fusionándose en el mismo sector, un aviso de chat
    propagándose, una foto con sus bytes íntegros llegando al otro nodo, y
    ningún duplicado tras varios ciclos de sincronización repetidos.

**Qué sigue siendo responsabilidad del operador, no del software:**

- Cómo se conectan físicamente dos hotspots entre sí (uno de los dos
  equipos debe poder alcanzar al otro por WiFi — por ejemplo, el teléfono
  del nodo B se une como cliente normal al hotspot del nodo A, o ambos
  comparten un punto de acceso común). Esto no es algo que el software
  resuelva solo; alguien tiene que decidir la topología física en el sitio.
- Validar con el socio institucional qué significa, en la práctica de
  campo, que el mismo sector aparezca marcado por dos equipos en dos
  puntos de acceso distintos (¿son el mismo sector físico visto desde dos
  ángulos, o sectores distintos con nombres coincidentes por accidente?)
  — el software fusiona por nombre de sector tal cual se escribió, así
  que una convención de nombres acordada entre equipos (p. ej. prefijo por
  zona: "Norte-A1", "Sur-A1") evita confusiones antes de que importe.
