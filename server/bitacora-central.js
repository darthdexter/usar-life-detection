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
const PUBLIC_DIR = path.join(__dirname, 'public');

// Misma lógica de quorum que tools/bitacora-s3-offline.html (modo un solo
// dispositivo). Aquí vive en el servidor para que todos los dispositivos
// conectados vean el mismo tablero calculado de la misma forma — una sola
// fuente de verdad en vez de que cada cliente calcule con datos parciales.
const PESO_MODALIDAD = { golpeteo: 3, voz: 4, respiracion: 1, perro: 4, otro: 1 };
const UMBRAL_PRIORIDAD = 6;
const UMBRAL_POSIBLE = 3;

function asegurarAlmacenamiento() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]');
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

function leerCuerpo(req, cb) {
  let body = '';
  let demasiadoGrande = false;
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 1e6) {
      demasiadoGrande = true;
      req.destroy();
    }
  });
  req.on('end', () => {
    if (!demasiadoGrande) cb(body);
  });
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
    leerCuerpo(req, (body) => {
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
