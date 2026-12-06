# Metodología de búsqueda por grid (sectorización) para voluntarios

**Borrador para simulacro — no es doctrina validada.** Este documento
adapta y simplifica conceptos ya publicados internacionalmente para
operaciones USAR (INSARAG Guidelines de la ONU, y el US&R Field Operations
Guide de FEMA) a un vocabulario simple para voluntarios sin entrenamiento
USAR formal, y los conecta con la bitácora de cuórum de este repo
(`tools/bitacora-s3-offline.html` / `server/`). **No sustituye el
entrenamiento, la autorización ni el juicio de un equipo USAR certificado,
Protección Civil o Cruz Roja.** Antes de usarse para coordinar un
simulacro o una respuesta real, necesita revisión y ajuste por un socio
institucional — es el mismo requisito que ya aplica al resto del proyecto
(ver `README.md`, sección "Why this is practitioner-gated").

## Bottom line

Un "grid" es simplemente dividir el sitio del derrumbe en sectores con
nombre único, para que (a) nadie busque dos veces el mismo lugar pensando
que es nuevo, (b) nadie deje un lugar sin revisar pensando que ya lo cubrió
otro equipo, y (c) cuando dos equipos distintos reportan algo en el mismo
sector, el sistema sepa que es el mismo lugar y no dos hallazgos distintos.
El grid es la base física; la bitácora de cuórum (ya construida) es la capa
digital que combina lo que cada sector reporta.

## 1. Por qué hace falta un grid (y qué pasa sin él)

Sin sectores con nombre, un sitio de derrumbe grande con varios equipos
trabajando a la vez tiene dos fallas típicas:

- **Huecos:** cada equipo asume que "alguien más ya revisó esa esquina" —
  nadie la revisó.
- **Duplicados costosos:** dos equipos reportan lo mismo en lenguaje
  distinto ("la zona del estacionamiento", "el ala sur") y la coordinación
  cree que son dos hallazgos — se manda doble equipo de extracción a
  confirmar lo mismo, mientras otro sector espera sin revisar.

El grid resuelve ambos con una regla simple: **todo sector tiene un
identificador único, acordado antes de empezar, y todo reporte se etiqueta
con ese identificador** — es literalmente el campo "Sector" que ya pide
la bitácora al registrar una lectura.

## 2. Cómo trazar el grid en el sitio

1. **Reconocimiento y seguridad primero.** Antes de asignar un solo
   sector, el responsable de seguridad estructural del equipo institucional
   presente recorre el perímetro y marca zonas de acceso prohibido o
   inestable. El grid nunca incluye una zona que no haya sido autorizada
   para entrar.
2. **Divide por geometría real del sitio, no por un cuadriculado abstracto
   encima de un mapa.** Usa los límites que el edificio/escombro ya tiene:
   alas, niveles, lados cardinales, zonas de estacionamiento, patios. Un
   sector debe ser lo bastante chico para que un equipo lo cubra en un
   turno razonable (orientativo: 20–40 min de barrido sistemático; ajustar
   con el socio institucional según visibilidad y riesgo del lugar).
3. **Nombra cada sector con una convención fija, acordada por todos los
   equipos antes de empezar** — esto es obligatorio si hay más de un nodo
   central de la bitácora enlazado (ver `docs/arquitectura-red.md`), porque
   el sistema combina reportes por coincidencia exacta de nombre de sector.
   Convención recomendada: `<Zona>-<Nivel><Letra>`, por ejemplo:
   - `Norte-PB-A` (ala norte, planta baja, cuadrante A)
   - `Estacionamiento-C`
   - `Sur-N2-B` (ala sur, nivel 2, cuadrante B)
4. **Dibuja o escribe el grid en una hoja física también**, no solo en la
   app — el puesto de mando necesita un mapa en papel que no dependa de
   batería. La app es la capa de combinación y prioridad; el papel es el
   respaldo si todo lo demás falla.
5. **Marca físicamente la entrada de cada sector** con cinta, gis o spray,
   igual que un equipo USAR certificado marcaría con el cuadro de búsqueda
   INSARAG simplificado:
   ```
   entrando: hora + identificador del equipo
   -----------------------------------------
                 (sector en blanco mientras
                    se está trabajando)
   -----------------------------------------
   saliendo: hora + "SD" (sin detección) o
             "1+ OBS" (una o más observaciones
             registradas — nunca "despejado")
   ```
   Esto evita que dos equipos entren al mismo sector a la vez sin saberlo,
   y deja constancia física de cuándo se trabajó, para cualquiera que
   llegue después (incluido un relevo de turno).

## 3. Roles mínimos por equipo de grid (ajustar al tamaño real del equipo)

- **Jefe de equipo / seguridad:** decide si el sector es seguro para
  entrar, cuándo evacuar, y tiene la última palabra sobre cualquier
  decisión que contradiga esta guía.
- **1–2 buscadores:** ejecutan el barrido (sección 4). Nunca entran solos —
  mínimo en pareja, con contacto visual o de voz constante entre sí.
- **Registrador (loggist):** es quien usa la bitácora — anota cada
  observación en la app (o en papel si no hay dispositivo), apenas ocurre,
  con el sector correcto. No necesita ser buscador también, pero si el
  equipo es pequeño puede ser la misma persona que uno de los buscadores.

## 4. Secuencia de barrido dentro de un sector

1. **Barrido primario (rápido):** recorrido inicial del sector completo,
   priorizando zonas con mayor probabilidad de huecos sobrevivibles
   (debajo de vigas caídas en ángulo, cerca de columnas, baños/escaleras —
   estructuras que suelen formar bolsas de aire). Durante el barrido:
   - **Búsqueda por llamado ("hailing search"):** detenerse, pedir
     silencio total de todo el equipo (incluida la propia respiración y
     pasos), llamar en voz alta, esperar y escuchar la respuesta antes de
     continuar. Repetir cada pocos metros.
   - Cualquier indicio (golpeteo, voz, olor, marca de perro, lo que sea)
     se registra de inmediato en la bitácora con el sector y la modalidad
     correctas — no se espera a terminar el barrido completo.
2. **Barrido secundario (lento, solo si hay indicio o el tiempo lo
   permite):** recorrido más lento y detallado de la misma zona, con
   herramientas de escucha si están disponibles, cubriendo lo que el
   barrido rápido pudo pasar por alto.
3. **Confirmación ciega cuando sea posible:** si un segundo equipo revisa
   el mismo sector más tarde, que no sepa de antemano qué reportó el
   primero antes de registrar su propia observación — así la app puede
   contar ambas como independientes (casilla "confirmación ciega" en el
   formulario). Si el segundo observador ya sabía lo que encontró el
   primero, marcar la casilla como NO confirmación ciega — cuenta con
   menos peso, correctamente, porque no es evidencia independiente.
4. **Cierre del sector:** el registrador anota la hora de salida en la
   marca física del sector (sección 2) y en la app si aplica. El sector
   queda en uno de dos estados posibles — nunca un tercero:
   - **Sin detección** (no se registró ninguna observación) — significa
     que ese equipo, en ese barrido, no encontró evidencia. **No significa
     que el sector esté confirmado vacío** — otro equipo, otra modalidad,
     u otro momento puede encontrar algo que este barrido no detectó.
   - **Una o más observaciones registradas** — el sector entra al tablero
     de prioridad de la bitácora con el puntaje que corresponda.

## 5. Qué anotar en la bitácora y cómo

Para cada observación, el registrador necesita (son los mismos campos que
ya pide el formulario de la app):

| Campo | Qué poner |
|---|---|
| Sector | El identificador acordado (sección 2.3) — exacto, sin variaciones |
| Modalidad | golpeteo / voz / respiración / perro / otro |
| Observador | Iniciales de quien hizo la observación (no de quien la escribe, si son personas distintas) |
| Confirmación ciega | Marcada solo si el observador no conocía otros reportes del mismo sector |
| Nota | Breve, factual — "3 golpes regulares, repetidos", no interpretación ("probablemente sobreviviente") |

**La bitácora nunca muestra "despejado".** Esto es intencional y no es un
defecto a corregir: la ausencia de evidencia en un barrido no es evidencia
de ausencia. El tablero solo distingue Prioridad / Posible / Sin detección.

## 6. Comunicación entre equipos durante el grid

- Usar el **chat/aviso** de la bitácora (`server/`, si hay nodo central
  enlazado) para avisos que todo el sitio necesita ver de inmediato —
  "Prioridad confirmada en Norte-PB-A, enviar equipo de extracción" — y el
  chat normal para coordinación de rutina.
- Un **aviso de evacuación** siempre se da también por voz/silbato/radio,
  nunca solo por la app — la app es respaldo de coordinación, no el canal
  de seguridad de vida.
- **Fotos:** al tomar una foto de un hallazgo o de daño estructural,
  etiquetarla con el mismo identificador de sector que las lecturas — la
  app ya georreferencia automáticamente con el GPS del dispositivo al
  momento de la toma.
- **Relevo de turno:** el equipo saliente informa al entrante, sector por
  sector, cuáles están "sin detección" (y desde cuándo) y cuáles tienen
  observaciones activas — nunca asumir que un sector "sin detección" sigue
  así después de varias horas o de más remoción de escombro.

## 7. Reglas de seguridad que el grid nunca debe saltarse

- Ningún sector se agrega al grid sin autorización de seguridad
  estructural del responsable institucional presente.
- Nadie entra solo a un sector.
- Límite de tiempo por turno acordado de antemano con el jefe de equipo;
  salir y reevaluar si se excede, no "uno o dos minutos más".
- Reevaluar estructuralmente el sector si hay un aftershock, remoción de
  escombro cercana, o cualquier cambio audible/visible en la estructura —
  el estado "sin detección" de antes del cambio no es válido después.
- Ante cualquier conflicto entre esta guía y la instrucción del jefe de
  equipo o del socio institucional en el sitio, manda la instrucción del
  jefe de equipo — este documento es una referencia de apoyo, no una
  autoridad por encima de la cadena de mando real.

## 8. Qué NO resuelve esta metodología ni la app

- No reemplaza el juicio de un ingeniero estructural sobre si un sector es
  seguro para entrar.
- No reemplaza el juicio de un guía canino sobre lo que su perro indicó.
- No decide por sí sola cuándo excavar — el tablero de prioridad es un
  insumo para que el equipo institucional decida, no una orden automática.
- Los pesos y umbrales del cuórum (ver `docs/acoustic-detection.md`) son un
  punto de partida razonado, no un estándar validado — igual que el resto
  del protocolo en este documento, necesitan ajuste con el socio
  institucional antes de cualquier uso real.

## Referencias

- INSARAG Guidelines (Naciones Unidas) — marco internacional de
  sectorización, marcado de búsqueda y clasificación de equipos USAR.
- FEMA US&R Field Operations Guide — tácticas de búsqueda sistemática
  (hailing, física, canina, técnica) usadas como base para la sección 4.
- `docs/acoustic-detection.md` — protocolo de cuórum y por qué nunca marca
  "despejado".
- `docs/arquitectura-red.md` — por qué la convención de nombres de sector
  (sección 2.3) es obligatoria al enlazar varios nodos centrales.
