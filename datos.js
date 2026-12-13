/* datos.js — lee los CSV de la carpeta "datos" y arma la lista de centros.
   No inventa nada: lo que no está en los CSV queda marcado como faltante. */
(function () {
  "use strict";

  // Compara textos sin importar mayúsculas, tildes, puntos ni espacios.
  const normalizar = (t) =>
    (t || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");

  // Lee CSV separado por coma o punto y coma (Excel en español usa punto y coma).
  function leerCSV(texto) {
    texto = texto.replace(/^﻿/, "");
    const cabecera = texto.split(/\r?\n/, 1)[0];
    const sep = (cabecera.match(/;/g) || []).length > (cabecera.match(/,/g) || []).length ? ";" : ",";
    const filas = [];
    let fila = [], campo = "", comillas = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (comillas) {
        if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
        else if (c === '"') comillas = false;
        else campo += c;
      } else if (c === '"') comillas = true;
      else if (c === sep) { fila.push(campo); campo = ""; }
      else if (c === "\n") { fila.push(campo); filas.push(fila); fila = []; campo = ""; }
      else if (c !== "\r") campo += c;
    }
    if (campo || fila.length) { fila.push(campo); filas.push(fila); }
    const nombres = filas.shift().map((n) => n.trim());
    return filas
      .filter((f) => f.some((v) => v.trim()))
      .map((f) => Object.fromEntries(nombres.map((n, i) => [n, (f[i] || "").trim()])));
  }

  async function bajar(nombre, columnas) {
    const r = await fetch("datos/" + nombre, { cache: "no-cache" });
    if (!r.ok) throw new Error(`No se encontró el archivo datos/${nombre}.`);
    const bytes = await r.arrayBuffer();
    let texto;
    try { texto = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch { texto = new TextDecoder("windows-1252").decode(bytes); }
    const filas = leerCSV(texto);
    const faltan = columnas.filter((c) => !filas.length || !(c in filas[0]));
    if (faltan.length) throw new Error(`A datos/${nombre} le faltan columnas o filas: ${faltan.join(", ")}.`);
    return filas;
  }

  const unicos = (lista) => [...new Set(lista.filter(Boolean))];

  // Solo se convierten en enlace los teléfonos de 9 dígitos bien formados.
  function telefonos(texto) {
    return (texto || "").split(/\s+/).filter(Boolean).flatMap((t) => {
      const partes = t.match(/9-\d{8}|2-\d{8}|\d{2}-\d{7}/g);
      if (partes && partes.join("") === t) return partes.map((p) => ({ texto: p, enlace: "tel:+56" + p.replace("-", "") }));
      if (/^[2-9]\d{8}$/.test(t)) return [{ texto: t, enlace: "tel:+56" + t }];
      return [{ texto: t, enlace: null }];
    });
  }

  function correosYWebs(texto) {
    return (texto || "").replace(/<[^>]+>/g, " ")
      .replace(/(www\.[^\s@]+?\.(?:cl|com))(?=[a-z0-9._-]+@)/gi, "$1 ")
      .split(/\s+/).filter((t) => /[.@]/.test(t)).map((t) => {
        if (/^www\.[a-z0-9.-]+\.[a-z]{2,}$/i.test(t)) return { texto: t, tipo: "web", enlace: "http://" + t };
        if (/^[a-z0-9_-]+(\.[a-z0-9_-]+)*@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(t))
          return { texto: t, tipo: "correo", enlace: "mailto:" + t };
        return { texto: t, tipo: "correo", enlace: null };
      });
  }

  function sinRepetir(lista) {
    const vistos = new Map();
    for (const x of lista) if (!vistos.has(x.texto.toLowerCase())) vistos.set(x.texto.toLowerCase(), x);
    return [...vistos.values()];
  }

  function actividades(textos) {
    const t = textos.join(" ");
    return [
      [/b[áa]sico/i, "Curso básico"], [/intermedio/i, "Curso intermedio"],
      [/avanzado/i, "Curso avanzado"], [/instructor/i, "Curso de instructor"],
      [/buceador deportivo apnea/i, "Curso de apnea"],
      [/aut[óo]nomo(?! nocturno)/i, "Buceo autónomo guiado"], [/nocturno/i, "Buceo nocturno guiado"],
      [/bautismo/i, "Bautismo submarino"],
      [/(buceo en|buceo recreativo en|bueco recreativo) apnea/i, "Buceo en apnea guiado"],
    ].filter(([re]) => re.test(t)).map(([, n]) => n);
  }

  const regionCorta = (r) => {
    const n = normalizar(r);
    const R = ["Arica y Parinacota", "Tarapacá", "Antofagasta", "Atacama", "Coquimbo", "Valparaíso", "Metropolitana",
      "O'Higgins", "Maule", "Ñuble", "Biobío", "La Araucanía", "Los Ríos", "Los Lagos", "Aysén", "Magallanes"];
    return R.find((x) => n.includes(normalizar(x))) || r.trim();
  };

  async function cargar() {
    const [filas, tablaEnt, tablaLug, tablaUbi] = await Promise.all([
      bajar("centros.csv", ["tipo_autorizacion", "n_dgtm", "region", "entidad_y_contacto", "cursos_o_actividades",
        "resolucion", "lugar_actividad", "direccion", "correo_web", "telefono"]),
      bajar("entidades.csv", ["texto_dgtm", "id", "nombre", "contacto"]),
      bajar("lugares.csv", ["id", "nombre", "latitud", "longitud", "region", "precision"]),
      bajar("ubicaciones.csv", ["texto_dgtm", "lugares", "sin_ubicar"]),
    ]);

    const entidades = new Map(tablaEnt.map((e) => [normalizar(e.texto_dgtm), e]));
    const ubicaciones = new Map(tablaUbi.map((u) => [normalizar(u.texto_dgtm), u]));
    const numero = (t) => { const s = (t || "").replace(",", "."); return s.trim() && isFinite(s) ? Number(s) : NaN; };
    const enChile = (a, o) => a < -17 && a > -57 && o < -66 && o > -110;
    const avisos = { entidadesNuevas: [], textosSinUbicar: [], lugaresMalos: [] };

    const lugares = new Map();
    for (const l of tablaLug) {
      const lat = numero(l.latitud), lon = numero(l.longitud);
      if (!enChile(lat, lon)) { avisos.lugaresMalos.push(l.id); continue; }
      lugares.set(l.id, { id: l.id, nombre: l.nombre, lat, lon, region: l.region, nota: l.nota || "",
        porVerificar: normalizar(l.precision) !== "exacta", fuente: l.fuente_osm || "", centros: [] });
    }

    // 1. Agrupar filas: una entidad puede estar en las dos listas.
    const centros = new Map();
    for (const f of filas) {
      const clave = normalizar(f.entidad_y_contacto);
      const e = entidades.get(clave);
      if (!e) avisos.entidadesNuevas.push(f);
      const id = e ? e.id : "nuevo-" + clave.slice(0, 50);
      if (!centros.has(id)) centros.set(id, { id, nombre: e ? e.nombre : f.entidad_y_contacto,
        contacto: e ? e.contacto : "", motivoUnion: e ? e.motivo_union || "" : "", avisoDireccion: "", registros: [] });
      const c = centros.get(id);
      const guiado = normalizar(f.tipo_autorizacion).includes("guiado");
      if (e && e.aviso_direccion && guiado) c.avisoDireccion = e.aviso_direccion;
      c.registros.push({ ...f, tipo: guiado ? "guiado" : "capacitacion", regionDGTM: regionCorta(f.region) });
    }

    // 2. Ubicar: primero el lugar de la actividad; si no hay, la dirección.
    for (const c of centros.values()) {
      const ids = [], menciones = [];
      const buscar = (texto) => {
        const u = ubicaciones.get(normalizar(texto));
        if (!u) return false;
        ids.push(...u.lugares.split(/\s+/).filter((i) => lugares.has(i)));
        if (u.sin_ubicar) menciones.push(u.sin_ubicar);
        return true;
      };
      c.registros.forEach((r, i) => {
        const lat = numero(r.latitud), lon = numero(r.longitud);
        if (enChile(lat, lon)) {           // coordenadas escritas en el propio CSV
          const id = `csv-${c.id}-${i}`;
          lugares.set(id, { id, nombre: r.lugar_actividad || r.direccion, lat, lon, region: r.regionDGTM,
            nota: "", porVerificar: false, fuente: "", centros: [] });
          ids.push(id);
        } else if (r.lugar_actividad && !buscar(r.lugar_actividad)) avisos.textosSinUbicar.push([c.nombre, r.lugar_actividad, "lugar"]);
      });
      c.segun = "lugar de la actividad";
      if (!ids.length) {
        c.segun = "dirección";
        const hallado = c.registros.map((r) => buscar(r.direccion)).some(Boolean);
        if (!hallado && !c.registros.some((r) => r.lugar_actividad))
          c.registros.forEach((r) => avisos.textosSinUbicar.push([c.nombre, r.direccion, "dirección"]));
      }
      c.lugares = unicos(ids).map((i) => lugares.get(i));
      c.sinUbicar = unicos(menciones).join("; ");
      c.lugares.forEach((l) => l.centros.push(c));
      c.tipos = unicos(c.registros.map((r) => r.tipo));
      c.regiones = c.lugares.length ? unicos(c.lugares.map((l) => l.region)) : unicos(c.registros.map((r) => r.regionDGTM));
      c.regionesDGTM = unicos(c.registros.map((r) => r.regionDGTM));
      c.actividades = actividades(c.registros.map((r) => r.cursos_o_actividades));
      c.telefonos = sinRepetir(c.registros.flatMap((r) => telefonos(r.telefono)));
      c.correos = sinRepetir(c.registros.flatMap((r) => correosYWebs(r.correo_web)));
      c.indice = normalizar([c.nombre, c.contacto, c.lugares.map((l) => l.nombre + l.region).join(" "),
        c.registros.map((r) => r.entidad_y_contacto + r.lugar_actividad + r.direccion).join(" ")].join(" "));
    }

    return { centros: [...centros.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
      lugares: [...lugares.values()].filter((l) => l.centros.length), filas, avisos,
      fuente: filas[0].fuente || "DGTM" };
  }

  window.Datos = { cargar, normalizar };
})();
