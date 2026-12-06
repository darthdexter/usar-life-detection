#!/usr/bin/env node
/*
 * Bitácora S3 — nodo central
 *
 * Servidor HTTP sin dependencias externas (solo módulos nativos de Node),
 * para que el único requisito en campo sea tener Node.js ya instalado —
 * nada de `npm install` durante una emergencia con conectividad intermitente.
 *
 * Uso: node bitacora-central.js [puerto]
 * Por defecto escucha en 0.0.0.0:8080, es decir, en todas las interfaces —
 * así cualquier dispositivo conectado al hotspot de este teléfono puede
 * llegar a http://<IP-de-este-telefono>:8080
 *
 * Ver docs/termux-hotspot-setup.md en la raíz del repo para la guía de
 * instalación y uso en campo.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.argv[2]) || Number(process.env.PORT) || 8080;
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'lecturas.json');
const MENSAJES_FILE = path.join(DATA_DIR, 'mensajes.json');
const FOTOS_DIR = path.join(DATA_DIR, 'fotos');
const FOTOS_INDICE_FILE = path.join(DATA_DIR, 'fotos.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

// Límite del cuerpo de una solicitud. Las fotos van en base64 dentro de un
// JSON (ver /api/fotos más abajo): una foto comprimida a ~1-1.5 MB pesa
// ~1.3-2 MB en base64. 12 MB da margen cómodo sin abrir la puerta a que un
// dispositivo tire abajo al nodo central con una subida gigante.
const LIMITE_CUERPO_BYTES = 12 * 1024 * 1024;

// --- Límite de dispositivos conectados y reserva para servidores maestros ---
//
// El techo real casi siempre es el hotspot del teléfono, no este servidor:
// el límite de clientes WiFi de un hotspot Android es del sistema operativo
// / fabricante (típicamente 8-10, a veces menos), no algo que este proceso
// pueda cambiar. Revisa Ajustes → Punto de acceso en el teléfono central
// para el límite real de ESE equipo. MAX_DISPOSITIVOS aquí es un límite de
// SOFTWARE, pensado para quedar en o por debajo de ese límite físico y
// evitar que el propio proceso Node (archivos JSON reescritos enteros en
// cada escritura, ver guardarLecturas) se degrade con demasiados
// dispositivos activos a la vez.
//
// RESERVA_MAESTROS son espacios APARTE del límite de dispositivos —
// reservados para que, en el futuro, varios nodos centrales (cada uno con
// su propio hotspot) puedan enlazarse entre sí y formar una red más amplia
// que el alcance de un solo hotspot. Ese enlace servidor-a-servidor (
// sincronizar lecturas/mensajes/fotos entre nodos) TODAVÍA NO ESTÁ
// CONSTRUIDO — por ahora esto solo reserva el espacio en el registro de
// presencia para que, cuando se construya, los dispositivos de uso normal
// no puedan ocupar esos espacios.
const MAX_DISPOSITIVOS = Number(process.env.MAX_DISPOSITIVOS) || 10;
const RESERVA_MAESTROS = Number(process.env.RESERVA_MAESTROS) || 3;
const TTL_PRESENCIA_MS = 90 * 1000; // sin heartbeat en 90s, se asume desconectado y se libera el espacio

// Registro de presencia en memoria (no se persiste a disco: al reiniciar el
// proceso es correcto que todos aparezcan como desconectados de nuevo).
const presencia = new Map(); // id -> {tipo, ultimoVisto, ip}

function purgarPresenciaVencida() {
  const ahora = Date.now();
  for (const [id, info] of presencia) {
    if (ahora - info.ultimoVisto > TTL_PRESENCIA_MS) presencia.delete(id);
  }
}

function contarPresencia() {
  let dispositivos = 0;
  let maestros = 0;
  for (const info of presencia.values()) {
    if (info.tipo === 'servidor-maestro') maestros++;
    else dispositivos++;
  }
  return { dispositivos, maestros };
}

// Misma lógica de quorum que tools/bitacora-s3-offline.html (modo un solo
// dispositivo). Aquí vive en el servidor para que todos los dispositivos
// conectados vean el mismo tablero calculado de la misma forma — una sola
// fuente de verdad en vez de que cada cliente calcule con datos parciales.
const PESO_MODALIDAD = { golpeteo: 3, voz: 4, respiracion: 1, perro: 4, otro: 1 };
const UMBRAL_PRIORIDAD = 6;
const UMBRAL_POSIBLE = 3;

function asegurarAlmacenamiento() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(FOTOS_DIR)) fs.mkdirSync(FOTOS_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]');
  if (!fs.existsSync(MENSAJES_FILE)) fs.writeFileSync(MENSAJES_FILE, '[]');
  if (!fs.existsSync(FOTOS_INDICE_FILE)) fs.writeFileSync(FOTOS_INDICE_FILE, '[]');
}

function leerJSONSeguro(archivo) {
  asegurarAlmacenamiento();
  try {
    return JSON.parse(fs.readFileSync(archivo, 'utf8'));
  } catch (e) {
    console.error(`No se pudo leer ${archivo}, se asume vacío:`, e.message);
    return [];
  }
}

function guardarJSON(archivo, datos) {
  fs.writeFileSync(archivo, JSON.stringify(datos, null, 2));
}

function leerMensajes() {
  return leerJSONSeguro(MENSAJES_FILE);
}

function guardarMensajes(mensajes) {
  guardarJSON(MENSAJES_FILE, mensajes);
}

function leerIndiceFotos() {
  return leerJSONSeguro(FOTOS_INDICE_FILE);
}

function guardarIndiceFotos(indice) {
  guardarJSON(FOTOS_INDICE_FILE, indice);
}

function siguienteId(lista) {
  return lista.reduce((max, item) => Math.max(max, item.id || 0), 0) + 1;
}

function leerLecturas() {
  asegurarAlmacenamiento();
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (e) {
    console.error('No se pudo leer el archivo de datos, se asume vacío:', e.message);
    return [];
  }
}

function guardarLecturas(lecturas) {
  // Escritura síncrona: con el volumen de un protocolo de quorum (decenas o
  // cientos de lecturas, no miles por segundo) esto es simple y suficiente,
  // y evita condiciones de carrera entre escrituras concurrentes.
  fs.writeFileSync(DATA_FILE, JSON.stringify(lecturas, null, 2));
}

function calcularSector(sectorLecturas) {
  const porObservadorModalidad = {};
  for (const l of sectorLecturas) {
    const clave = l.observador + '|' + l.modalidad;
    const pesoBase = PESO_MODALIDAD[l.modalidad] ?? 1;
    const pesoEfectivo = l.ciega ? pesoBase : pesoBase * 0.5;
    if (!(clave in porObservadorModalidad) || pesoEfectivo > porObservadorModalidad[clave]) {
      porObservadorModalidad[clave] = pesoEfectivo;
    }
  }
  const observadoresIndependientes = new Set(sectorLecturas.map((l) => l.observador)).size;
  const score = Object.values(porObservadorModalidad).reduce((a, b) => a + b, 0);
  let estado = 'none';
  if (score >= UMBRAL_PRIORIDAD && observadoresIndependientes >= 2) estado = 'priority';
  else if (score >= UMBRAL_POSIBLE) estado = 'possible';
  return { score: Math.round(score * 10) / 10, observadoresIndependientes, estado };
}

function construirTablero(lecturas) {
  const grupos = {};
  for (const l of lecturas) {
    if (!grupos[l.sector]) grupos[l.sector] = [];
    grupos[l.sector].push(l);
  }
  return Object.keys(grupos)
    .map((sector) => ({ sector, ...calcularSector(grupos[sector]) }))
    .sort((a, b) => {
      const orden = { priority: 0, possible: 1, none: 2 };
      return orden[a.estado] - orden[b.estado] || b.score - a.score;
    });
}

function aCSV(lecturas) {
  const encabezado = ['timestamp_iso', 'sector', 'modalidad', 'observador', 'confirmacion_ciega', 'nota'];
  const filas = lecturas.map((l) => [
    new Date(l.ts).toISOString(),
    l.sector,
    l.modalidad,
    l.observador,
    l.ciega ? 'si' : 'no',
    (l.nota || '').replace(/"/g, '""'),
  ]);
  return [encabezado.join(','), ...filas.map((f) => f.map((v) => `"${v}"`).join(','))].join('\n');
}

function enviarJSON(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
}

function tipoContenido(ext) {
  return (
    {
      '.html': 'text/html; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
    }[ext] || 'application/octet-stream'
  );
}

function servirArchivoEstatico(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('No encontrado');
      return;
    }
    res.writeHead(200, { 'Content-Type': tipoContenido(path.extname(filePath)) });
    res.end(data);
  });
}

function leerCuerpo(req, res, cb) {
  let body = '';
  let demasiadoGrande = false;
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > LIMITE_CUERPO_BYTES) {
      demasiadoGrande = true;
      req.destroy();
      enviarJSON(res, 413, { error: `Cuerpo demasiado grande (límite ${LIMITE_CUERPO_BYTES} bytes)` });
    }
  });
  req.on('end', () => {
    if (!demasiadoGrande) cb(body);
  });
}

function validarMensaje(m) {
  return m && typeof m.texto === 'string' && m.texto.trim() && typeof m.remitente === 'string' && m.remitente.trim();
}

function validarLectura(l) {
  return (
    l &&
    typeof l.sector === 'string' &&
    l.sector.trim() &&
    typeof l.modalidad === 'string' &&
    typeof l.observador === 'string' &&
    l.observador.trim()
  );
}

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch (e) {
    res.writeHead(400);
    res.end('Solicitud inválida');
    return;
  }

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    servirArchivoEstatico(res, path.join(PUBLIC_DIR, 'index.html'));
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/lecturas') {
    enviarJSON(res, 200, leerLecturas());
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/lecturas') {
    leerCuerpo(req, res, (body) => {
      let entrada;
      try {
        entrada = JSON.parse(body);
      } catch (e) {
        enviarJSON(res, 400, { error: 'JSON inválido' });
        return;
      }
      const nuevas = Array.isArray(entrada) ? entrada : [entrada];
      const lecturas = leerLecturas();
      let agregadas = 0;
      for (const l of nuevas) {
        if (!validarLectura(l)) continue;
        lecturas.push({
          sector: String(l.sector).slice(0, 80).trim(),
          modalidad: String(l.modalidad).slice(0, 40),
          observador: String(l.observador).slice(0, 40).trim(),
          ciega: !!l.ciega,
          nota: String(l.nota || '').slice(0, 300),
          ts: Number(l.ts) || Date.now(),
        });
        agregadas++;
      }
      if (agregadas > 0) guardarLecturas(lecturas);
      enviarJSON(res, 201, { ok: true, agregadas, total: lecturas.length });
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/tablero') {
    const lecturas = leerLecturas();
    enviarJSON(res, 200, {
      tablero: construirTablero(lecturas),
      total_lecturas: lecturas.length,
      servidor_ts: Date.now(),
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/export.csv') {
    const csv = aCSV(leerLecturas());
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="bitacora-s3-central.csv"',
    });
    res.end(csv);
    return;
  }

  // --- Mensajería: avisos (broadcast) y chat, sin terceros ---
  // Mismo patrón que /api/tablero: los clientes preguntan "¿hay algo nuevo
  // después del id X?" cada pocos segundos (ver public/index.html). No se
  // depende de ningún servicio externo — todo vive en este mismo proceso.
  if (req.method === 'GET' && url.pathname === '/api/mensajes') {
    const desde = Number(url.searchParams.get('desde')) || 0;
    const todos = leerMensajes();
    const nuevos = todos.filter((m) => m.id > desde);
    enviarJSON(res, 200, { mensajes: nuevos, ultimo_id: todos.reduce((max, m) => Math.max(max, m.id), 0) });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/mensajes') {
    leerCuerpo(req, res, (body) => {
      let entrada;
      try {
        entrada = JSON.parse(body);
      } catch (e) {
        enviarJSON(res, 400, { error: 'JSON inválido' });
        return;
      }
      if (!validarMensaje(entrada)) {
        enviarJSON(res, 400, { error: 'Falta remitente o texto' });
        return;
      }
      const mensajes = leerMensajes();
      const nuevo = {
        id: siguienteId(mensajes),
        tipo: entrada.tipo === 'aviso' ? 'aviso' : 'mensaje',
        remitente: String(entrada.remitente).slice(0, 40).trim(),
        texto: String(entrada.texto).slice(0, 1000).trim(),
        ts: Date.now(),
      };
      mensajes.push(nuevo);
      guardarMensajes(mensajes);
      enviarJSON(res, 201, { ok: true, mensaje: nuevo });
    });
    return;
  }

  // --- Fotos: captura comprimida con EXIF/XMP/IPTC ya incrustados por el cliente ---
  // El cliente (public/exif-writer.js) arma el JPEG final con metadatos antes
  // de subirlo; el servidor solo lo guarda y lo indexa. Se recibe en base64
  // dentro de un JSON (en vez de multipart) para no tener que implementar un
  // parser de multipart/form-data sin dependencias externas.
  if (req.method === 'GET' && url.pathname === '/api/fotos') {
    enviarJSON(res, 200, leerIndiceFotos());
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/fotos') {
    leerCuerpo(req, res, (body) => {
      let entrada;
      try {
        entrada = JSON.parse(body);
      } catch (e) {
        enviarJSON(res, 400, { error: 'JSON inválido' });
        return;
      }
      if (!entrada || typeof entrada.imagen_base64 !== 'string' || !entrada.imagen_base64) {
        enviarJSON(res, 400, { error: 'Falta imagen_base64' });
        return;
      }
      let bytes;
      try {
        bytes = Buffer.from(entrada.imagen_base64, 'base64');
      } catch (e) {
        enviarJSON(res, 400, { error: 'base64 inválido' });
        return;
      }
      if (bytes.length === 0) {
        enviarJSON(res, 400, { error: 'Imagen vacía' });
        return;
      }

      const indice = leerIndiceFotos();
      const id = siguienteId(indice);
      const nombreArchivo = `${id}.jpg`;
      fs.writeFileSync(path.join(FOTOS_DIR, nombreArchivo), bytes);

      const registro = {
        id,
        archivo: nombreArchivo,
        sector: String(entrada.sector || '').slice(0, 80),
        modalidad: String(entrada.modalidad || '').slice(0, 40),
        observador: String(entrada.observador || '').slice(0, 40),
        nota: String(entrada.nota || '').slice(0, 300),
        lat: typeof entrada.lat === 'number' ? entrada.lat : null,
        lon: typeof entrada.lon === 'number' ? entrada.lon : null,
        precision_m: typeof entrada.precision_m === 'number' ? entrada.precision_m : null,
        tamano_bytes: bytes.length,
        ts: Number(entrada.ts) || Date.now(),
      };
      indice.push(registro);
      guardarIndiceFotos(indice);
      enviarJSON(res, 201, { ok: true, foto: registro });
    });
    return;
  }

  if (req.method === 'GET' && url.pathname.startsWith('/api/fotos/')) {
    const idStr = url.pathname.slice('/api/fotos/'.length);
    const registro = leerIndiceFotos().find((f) => String(f.id) === idStr);
    if (!registro) {
      res.writeHead(404);
      res.end('Foto no encontrada');
      return;
    }
    const rutaArchivo = path.join(FOTOS_DIR, registro.archivo);
    fs.readFile(rutaArchivo, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end('Archivo de foto no encontrado en disco');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' });
      res.end(data);
    });
    return;
  }

  // --- Registro de presencia / límite de dispositivos ---
  if (req.method === 'GET' && url.pathname === '/api/estado-red') {
    purgarPresenciaVencida();
    const conteo = contarPresencia();
    enviarJSON(res, 200, {
      dispositivos: { conectados: conteo.dispositivos, maximo: MAX_DISPOSITIVOS },
      servidores_maestros: { conectados: conteo.maestros, reservados: RESERVA_MAESTROS },
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/presencia') {
    leerCuerpo(req, res, (body) => {
      let entrada;
      try {
        entrada = JSON.parse(body);
      } catch (e) {
        enviarJSON(res, 400, { error: 'JSON inválido' });
        return;
      }
      const id = String(entrada && entrada.id ? entrada.id : '').slice(0, 60).trim();
      const tipo = entrada && entrada.tipo === 'servidor-maestro' ? 'servidor-maestro' : 'dispositivo';
      if (!id) {
        enviarJSON(res, 400, { error: 'Falta id de dispositivo' });
        return;
      }

      purgarPresenciaVencida();
      const yaRegistrado = presencia.has(id);
      const conteo = contarPresencia();

      if (!yaRegistrado) {
        if (tipo === 'servidor-maestro' && conteo.maestros >= RESERVA_MAESTROS) {
          enviarJSON(res, 503, {
            ok: false,
            error: `Sin espacio reservado para servidores maestros (máximo ${RESERVA_MAESTROS})`,
          });
          return;
        }
        if (tipo === 'dispositivo' && conteo.dispositivos >= MAX_DISPOSITIVOS) {
          enviarJSON(res, 503, {
            ok: false,
            error: `Nodo central lleno (máximo ${MAX_DISPOSITIVOS} dispositivos conectados a la vez)`,
          });
          return;
        }
      }

      presencia.set(id, { tipo, ultimoVisto: Date.now() });
      const conteoFinal = contarPresencia();
      enviarJSON(res, 200, {
        ok: true,
        dispositivos: { conectados: conteoFinal.dispositivos, maximo: MAX_DISPOSITIVOS },
        servidores_maestros: { conectados: conteoFinal.maestros, reservados: RESERVA_MAESTROS },
      });
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/exif-writer.js') {
    servirArchivoEstatico(res, path.join(PUBLIC_DIR, 'exif-writer.js'));
    return;
  }

  res.writeHead(404);
  res.end('No encontrado');
});

asegurarAlmacenamiento();
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Bitácora S3 (nodo central) escuchando en el puerto ${PORT}, todas las interfaces.`);
  console.log('Otros dispositivos conectados al mismo hotspot deben abrir en su navegador:');
  console.log(`  http://<IP-de-este-telefono>:${PORT}`);
  console.log('Ver docs/termux-hotspot-setup.md para cómo encontrar esa IP.');
});

process.on('SIGINT', () => {
  console.log('\nCerrando nodo central. Los datos quedaron guardados en server/data/lecturas.json');
  process.exit(0);
});
