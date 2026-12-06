/*
 * exif-writer.js — Construye EXIF (GPS), XMP e IPTC desde cero e inyecta esos
 * segmentos en un JPEG ya comprimido, sin librerías externas.
 *
 * Por qué desde cero y no "copiar los metadatos originales": recomprimir una
 * imagen vía <canvas> siempre descarta cualquier metadato que traiga el
 * archivo original (es una limitación de la API de canvas, no un descuido).
 * Además, depender del GPS que la cámara del teléfono haya puesto en el
 * EXIF original es poco confiable — varía según el navegador, el permiso de
 * ubicación de la app de cámara, y si la foto se tomó por <input capture>.
 * Por eso este módulo toma la ubicación directamente con la API de
 * Geolocalización del navegador EN EL MOMENTO de procesar la foto, y escribe
 * un EXIF/XMP/IPTC propio, mínimo pero válido, con esos datos.
 *
 * Nota importante: IPTC-IIM no tiene un campo estándar para coordenadas GPS
 * (eso vive en EXIF y XMP). Aquí IPTC se usa para texto de contexto
 * (título/leyenda/palabras clave/autor), no para coordenadas.
 *
 * Funciona tanto en navegador (window.ExifWriter) como en Node (module.exports)
 * para poder probarse sin un teléfono real.
 */

(function (root) {
  'use strict';

  const TIPO = { BYTE: 1, ASCII: 2, SHORT: 3, LONG: 4, RATIONAL: 5 };
  const TAMANO_TIPO = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8 };

  function concatUint8(partes) {
    const total = partes.reduce((s, p) => s + p.length, 0);
    const out = new Uint8Array(total);
    let o = 0;
    for (const p of partes) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }

  function utf8Bytes(str) {
    return new TextEncoder().encode(str);
  }

  function textoASCIIConNulo(str) {
    // EXIF ASCII siempre termina en NUL explícito, cuenta como parte del "count".
    return utf8Bytes(str + '\0');
  }

  function u16ArrPad4(valor) {
    const buf = new Uint8Array(4);
    new DataView(buf.buffer).setUint16(0, valor, true);
    return buf;
  }

  function racionalesABytes(pares) {
    // pares: [[numerador, denominador], ...] -> concatena como RATIONAL (u32,u32) little-endian
    const buf = new Uint8Array(pares.length * 8);
    const view = new DataView(buf.buffer);
    pares.forEach(([num, den], i) => {
      view.setUint32(i * 8, num, true);
      view.setUint32(i * 8 + 4, den, true);
    });
    return buf;
  }

  function decimalAGPSRacional(valorAbsoluto) {
    const grados = Math.floor(valorAbsoluto);
    const minutosDecimal = (valorAbsoluto - grados) * 60;
    const minutos = Math.floor(minutosDecimal);
    const segundosDecimal = (minutosDecimal - minutos) * 60;
    const denomSegundos = 10000;
    const segundos = Math.round(segundosDecimal * denomSegundos);
    return [[grados, 1], [minutos, 1], [segundos, denomSegundos]];
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatoEXIFFechaLocal(d) {
    return (
      `${d.getFullYear()}:${pad2(d.getMonth() + 1)}:${pad2(d.getDate())} ` +
      `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
    );
  }

  function formatoGPSFechaUTC(d) {
    return `${d.getUTCFullYear()}:${pad2(d.getUTCMonth() + 1)}:${pad2(d.getUTCDate())}`;
  }

  // --- Construcción genérica de un IFD TIFF (IFD0 o GPS IFD) ---
  // entradas: [{tag, tipo, count, datos: Uint8Array de longitud exacta count*TAMANO_TIPO[tipo]}]
  // offsetIFD: posición absoluta (desde el inicio del header TIFF) donde arranca este IFD.
  // Devuelve {bufFijo, bufExtra, finOffset, offsetsEntradas} — offsetsEntradas permite
  // parchar después el valor de una entrada concreta (lo usamos para el puntero GPSInfo).
  function construirIFD(entradas, offsetIFD, offsetSiguienteIFD) {
    const n = entradas.length;
    const tamFijo = 2 + 12 * n + 4;
    let offsetExtra = offsetIFD + tamFijo;
    const partesExtra = [];
    const bufFijo = new Uint8Array(tamFijo);
    const view = new DataView(bufFijo.buffer);
    view.setUint16(0, n, true);
    let pos = 2;
    const offsetsEntradas = [];
    for (const e of entradas) {
      const tamDatos = e.datos.length;
      view.setUint16(pos, e.tag, true);
      view.setUint16(pos + 2, e.tipo, true);
      view.setUint32(pos + 4, e.count, true);
      offsetsEntradas.push(pos + 8); // dónde vive el campo valor/offset de esta entrada
      if (tamDatos <= 4) {
        bufFijo.set(e.datos, pos + 8);
      } else {
        view.setUint32(pos + 8, offsetExtra, true);
        partesExtra.push({ offsetRelativo: offsetExtra - (offsetIFD + tamFijo), datos: e.datos });
        let avance = tamDatos;
        if (avance % 2 === 1) avance += 1; // alineación a palabra par, práctica estándar TIFF
        offsetExtra += avance;
      }
      pos += 12;
    }
    view.setUint32(pos, offsetSiguienteIFD || 0, true);

    const tamExtraTotal = offsetExtra - (offsetIFD + tamFijo);
    const bufExtra = new Uint8Array(tamExtraTotal);
    for (const p of partesExtra) bufExtra.set(p.datos, p.offsetRelativo);

    return { bufFijo, bufExtra, finOffset: offsetExtra, offsetsEntradas };
  }

  /**
   * Construye el payload completo del segmento EXIF (sin el marcador JPEG ni
   * la longitud — eso lo agrega envolverEnAPP1).
   * datos: {lat, lon, altitud, precisionM, fechaHoraLocal, fechaHoraUTC}
   *   lat/lon en grados decimales (null si no hay geolocalización disponible).
   */
  function construirPayloadEXIF(datos) {
    const HEADER_TIFF = 8;
    const entradasIFD0 = [
      { tag: 0x0112, tipo: TIPO.SHORT, count: 1, datos: u16ArrPad4(1) }, // Orientation=1: ya normalizada al redibujar
      {
        tag: 0x0131,
        tipo: TIPO.ASCII,
        datos: textoASCIIConNulo('Communitech USAR'),
        get count() { return this.datos.length; },
      },
      {
        tag: 0x0132,
        tipo: TIPO.ASCII,
        datos: textoASCIIConNulo(formatoEXIFFechaLocal(datos.fechaHoraLocal)),
        get count() { return this.datos.length; },
      },
    ];

    const hayGPS = datos.lat !== null && datos.lat !== undefined && datos.lon !== null && datos.lon !== undefined;
    if (hayGPS) {
      entradasIFD0.push({ tag: 0x8825, tipo: TIPO.LONG, count: 1, datos: new Uint8Array(4) }); // placeholder, se parcha abajo
    }

    const ifd0 = construirIFD(entradasIFD0, HEADER_TIFF, 0);

    let bufGPSFijo = new Uint8Array(0);
    let bufGPSExtra = new Uint8Array(0);

    if (hayGPS) {
      const offsetGPS = ifd0.finOffset;
      // Parchar el valor del puntero GPSInfo (última entrada agregada) con offsetGPS
      const posValorGPSInfo = ifd0.offsetsEntradas[ifd0.offsetsEntradas.length - 1];
      new DataView(ifd0.bufFijo.buffer).setUint32(posValorGPSInfo, offsetGPS, true);

      const entradasGPS = [
        { tag: 0x0000, tipo: TIPO.BYTE, count: 4, datos: new Uint8Array([2, 3, 0, 0]) }, // GPSVersionID
        { tag: 0x0001, tipo: TIPO.ASCII, count: 2, datos: textoASCIIConNulo(datos.lat >= 0 ? 'N' : 'S') },
        { tag: 0x0002, tipo: TIPO.RATIONAL, count: 3, datos: racionalesABytes(decimalAGPSRacional(Math.abs(datos.lat))) },
        { tag: 0x0003, tipo: TIPO.ASCII, count: 2, datos: textoASCIIConNulo(datos.lon >= 0 ? 'E' : 'W') },
        { tag: 0x0004, tipo: TIPO.RATIONAL, count: 3, datos: racionalesABytes(decimalAGPSRacional(Math.abs(datos.lon))) },
      ];
      if (datos.altitud !== null && datos.altitud !== undefined && !Number.isNaN(datos.altitud)) {
        entradasGPS.push({ tag: 0x0005, tipo: TIPO.BYTE, count: 1, datos: new Uint8Array([datos.altitud < 0 ? 1 : 0]) });
        entradasGPS.push({
          tag: 0x0006,
          tipo: TIPO.RATIONAL,
          count: 1,
          datos: racionalesABytes([[Math.round(Math.abs(datos.altitud) * 100), 100]]),
        });
      }
      entradasGPS.push({
        tag: 0x0007,
        tipo: TIPO.RATIONAL,
        count: 3,
        datos: racionalesABytes([
          [datos.fechaHoraUTC.getUTCHours(), 1],
          [datos.fechaHoraUTC.getUTCMinutes(), 1],
          [datos.fechaHoraUTC.getUTCSeconds(), 1],
        ]),
      });
      entradasGPS.push({ tag: 0x001d, tipo: TIPO.ASCII, count: 11, datos: textoASCIIConNulo(formatoGPSFechaUTC(datos.fechaHoraUTC)) });
      if (datos.precisionM !== null && datos.precisionM !== undefined && !Number.isNaN(datos.precisionM)) {
        entradasGPS.push({
          tag: 0x001f,
          tipo: TIPO.RATIONAL,
          count: 1,
          datos: racionalesABytes([[Math.round(Math.abs(datos.precisionM) * 100), 100]]),
        });
      }

      const gps = construirIFD(entradasGPS, offsetGPS, 0);
      bufGPSFijo = gps.bufFijo;
      bufGPSExtra = gps.bufExtra;
    }

    const header = new Uint8Array(8);
    const hv = new DataView(header.buffer);
    header[0] = 0x49; header[1] = 0x49; // 'II' = little-endian
    hv.setUint16(2, 0x002a, true);
    hv.setUint32(4, HEADER_TIFF, true);

    const tiff = concatUint8([header, ifd0.bufFijo, ifd0.bufExtra, bufGPSFijo, bufGPSExtra]);
    const marcaExif = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0x00, 0x00]); // "Exif\0\0"
    return concatUint8([marcaExif, tiff]);
  }

  function escaparXML(str) {
    return String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  }

  function formatoXMPCoordenada(valorDecimal, esLatitud) {
    const direccion = esLatitud ? (valorDecimal >= 0 ? 'N' : 'S') : (valorDecimal >= 0 ? 'E' : 'W');
    const abs = Math.abs(valorDecimal);
    const grados = Math.floor(abs);
    const minutos = (abs - grados) * 60;
    return `${grados},${minutos.toFixed(6)}${direccion}`;
  }

  /**
   * Construye el payload del segmento XMP (identificador Adobe + paquete XML).
   * campos: {lat, lon, fechaHoraUTC, sector, observador, nota, lecturaId}
   */
  function construirPayloadXMP(campos) {
    const partesGPS = campos.lat !== null && campos.lat !== undefined && campos.lon !== null && campos.lon !== undefined
      ? `
   <exif:GPSLatitude>${formatoXMPCoordenada(campos.lat, true)}</exif:GPSLatitude>
   <exif:GPSLongitude>${formatoXMPCoordenada(campos.lon, false)}</exif:GPSLongitude>
   <exif:GPSTimeStamp>${campos.fechaHoraUTC.toISOString().replace(/\.\d{3}Z$/, 'Z')}</exif:GPSTimeStamp>`
      : `
   <usar:geolocalizacion>no disponible</usar:geolocalizacion>`;

    const xml =
      `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>` +
      `<x:xmpmeta xmlns:x="adobe:ns:meta/">` +
      `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
      `<rdf:Description rdf:about="" ` +
      `xmlns:exif="http://ns.adobe.com/exif/1.0/" ` +
      `xmlns:usar="https://github.com/darthdexter/usar-life-detection/ns/1.0/">` +
      partesGPS +
      `
   <usar:sector>${escaparXML(campos.sector)}</usar:sector>
   <usar:observador>${escaparXML(campos.observador)}</usar:observador>
   <usar:nota>${escaparXML(campos.nota || '')}</usar:nota>
   <usar:lecturaId>${escaparXML(campos.lecturaId || '')}</usar:lecturaId>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

    const identificador = utf8Bytes('http://ns.adobe.com/xap/1.0/\0');
    return concatUint8([identificador, utf8Bytes(xml)]);
  }

  function datasetIPTC(numeroDataset, valorStr) {
    const valor = utf8Bytes(String(valorStr));
    const buf = new Uint8Array(5 + valor.length);
    buf[0] = 0x1c;
    buf[1] = 0x02; // registro 2 = Application
    buf[2] = numeroDataset;
    new DataView(buf.buffer).setUint16(3, valor.length, false); // longitud: big-endian en IPTC-IIM
    buf.set(valor, 5);
    return buf;
  }

  function bloqueRecurso8BIM(id, datos) {
    const marcador = utf8Bytes('8BIM');
    const idBytes = new Uint8Array(2);
    new DataView(idBytes.buffer).setUint16(0, id, false);
    const nombre = new Uint8Array([0x00, 0x00]); // PString vacío + relleno a longitud par
    const tamDatos = new Uint8Array(4);
    new DataView(tamDatos.buffer).setUint32(0, datos.length, false);
    const relleno = datos.length % 2 === 1 ? new Uint8Array([0]) : new Uint8Array(0);
    return concatUint8([marcador, idBytes, nombre, tamDatos, datos, relleno]);
  }

  /**
   * Construye el payload del segmento IPTC (Photoshop 3.0 + bloque 8BIM 0x0404).
   * IPTC no lleva coordenadas GPS — solo contexto textual, para que la foto
   * sea buscable por sector/observador/palabras clave en cualquier visor.
   */
  function construirPayloadIPTC(campos) {
    const datasets = [];
    if (campos.sector) datasets.push(datasetIPTC(5, campos.sector.slice(0, 64))); // Object Name
    if (campos.fechaHoraUTC) {
      const d = campos.fechaHoraUTC;
      const fecha = `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}`;
      const hora = `${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}+0000`;
      datasets.push(datasetIPTC(55, fecha)); // Date Created
      datasets.push(datasetIPTC(60, hora)); // Time Created
    }
    if (campos.observador) datasets.push(datasetIPTC(80, campos.observador.slice(0, 32))); // By-line
    if (campos.nota) datasets.push(datasetIPTC(120, campos.nota.slice(0, 2000))); // Caption/Abstract
    const palabrasClave = ['USAR', 'Communitech', campos.sector, campos.modalidad].filter(Boolean);
    for (const palabra of palabrasClave) datasets.push(datasetIPTC(25, String(palabra).slice(0, 64))); // Keywords (repetible)

    const iptcData = concatUint8(datasets);
    const encabezado = utf8Bytes('Photoshop 3.0\0');
    return concatUint8([encabezado, bloqueRecurso8BIM(0x0404, iptcData)]);
  }

  function envolverEnAPP(marcador, payload) {
    const longitudCampo = 2 + payload.length;
    if (longitudCampo > 0xffff) {
      throw new Error(`Segmento APP0x${marcador.toString(16)} demasiado grande (${longitudCampo} bytes) — IPTC/XMP deben mantenerse breves`);
    }
    const buf = new Uint8Array(4 + payload.length);
    buf[0] = 0xff;
    buf[1] = marcador;
    new DataView(buf.buffer).setUint16(2, longitudCampo, false); // longitud JPEG: siempre big-endian
    buf.set(payload, 4);
    return buf;
  }

  /**
   * Inserta los segmentos EXIF/XMP/IPTC en un JPEG ya codificado (p. ej. el
   * que produce canvas.toBlob), justo después del SOI (FFD8) y antes de
   * cualquier otro marcador que ya traiga.
   */
  function inyectarMetadatos(bytesJPEGOriginal, { lat, lon, altitud, precisionM, fechaHoraLocal, fechaHoraUTC, sector, observador, nota, modalidad, lecturaId }) {
    if (bytesJPEGOriginal[0] !== 0xff || bytesJPEGOriginal[1] !== 0xd8) {
      throw new Error('El archivo no empieza con el marcador SOI de JPEG (FFD8) — ¿es realmente un JPEG?');
    }
    const payloadExif = construirPayloadEXIF({ lat, lon, altitud, precisionM, fechaHoraLocal, fechaHoraUTC });
    const payloadXmp = construirPayloadXMP({ lat, lon, fechaHoraUTC, sector, observador, nota, lecturaId });
    const payloadIptc = construirPayloadIPTC({ sector, observador, nota, modalidad, fechaHoraUTC });

    const segExif = envolverEnAPP(0xe1, payloadExif);
    const segXmp = envolverEnAPP(0xe1, payloadXmp);
    const segIptc = envolverEnAPP(0xed, payloadIptc);

    const soi = bytesJPEGOriginal.slice(0, 2);
    const resto = bytesJPEGOriginal.slice(2);
    return concatUint8([soi, segExif, segXmp, segIptc, resto]);
  }

  const API = {
    inyectarMetadatos,
    // Expuestas para pruebas unitarias:
    _interno: { construirPayloadEXIF, construirPayloadXMP, construirPayloadIPTC, construirIFD, decimalAGPSRacional, formatoXMPCoordenada },
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.ExifWriter = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
