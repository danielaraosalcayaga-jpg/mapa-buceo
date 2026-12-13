/* app.js — mapa, filtros, cifras, lista, ficha y gráficos. Los datos vienen de datos.js */
(async function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const ancho = matchMedia("(min-width: 1000px)");
  const TIPOS = { capacitacion: "Capacitación", guiado: "Buceo guiado" };
  const PV = '<span class="pv-texto">Ubicación por verificar</span>';
  const contenido = $("contenido"), panel = $("panel");
  // En celular el panel está bajo el mapa: al elegir algo, la página baja hasta él.
  const suave = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  const verPanel = () => { if (!ancho.matches) panel.scrollIntoView({ behavior: suave, block: "start" }); };

  let datos;
  try { datos = await Datos.cargar(); }
  catch (e) {
    $("conteo").textContent = "No se pudieron cargar los datos";
    contenido.innerHTML = `<p>${esc(e.message)}</p><p>Si abriste el archivo con doble clic, usa la dirección web de la página.</p>`;
    return;
  }

  // ---------- Mapa ----------
  const CHILE = [[-18.3, -74], [-53.9, -68]];
  const mapa = L.map("mapa", { zoomControl: false, scrollWheelZoom: false, zoomSnap: 0.5, minZoom: 3 }).fitBounds(CHILE);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19,
    attribution: '&copy; colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa);
  L.control.zoom({ position: "topleft", zoomInTitle: "Acercar", zoomOutTitle: "Alejar" }).addTo(mapa);
  // La rueda del mouse acerca el mapa solo después de hacer clic en él; así no estorba al bajar por la página.
  mapa.on("click", () => mapa.scrollWheelZoom.enable());
  mapa.getContainer().addEventListener("mouseleave", () => mapa.scrollWheelZoom.disable());
  $("base").onchange = () => $("mapa").classList.toggle("oscuro", $("base").value === "oscuro");

  // Color según lo que se ofrece en el lugar; hueco si la ubicación está por verificar.
  const claseTipo = (tipos) => tipos.size > 1 ? "amb" : tipos.has("guiado") ? "gui" : "cap";
  const tamano = (n) => n === 1 ? 14 : Math.min(30, 18 + n);
  const icono = (l, cs) => {
    const t = tamano(cs.length), c = claseTipo(new Set(cs.flatMap((x) => x.tipos)));
    return L.divIcon({ className: "marca", iconSize: [Math.max(t, 28), Math.max(t, 28)],
      html: `<div class="punto ${l.porVerificar ? "pv" : ""}" style="--c:var(--${c});width:${t}px;height:${t}px">${cs.length > 1 ? cs.length : ""}</div>` });
  };
  const grupo = L.layerGroup().addTo(mapa);
  let marcas = [];

  const aKm = (l) => `a ${km(dist(l))} en línea recta${l.porVerificar ? " (aproximado)" : ""}`;
  const enfocar = (puntos) => mapa.fitBounds(L.latLngBounds(puntos), { paddingTopLeft: [55, 40], paddingBottomRight: [40, 40], maxZoom: 14 });

  // Si hay puntos encimados, primero acerca el mapa para separarlos.
  function tocar(m) {
    const p = mapa.latLngToContainerPoint(m.getLatLng());
    const juntos = marcas.filter((x) => mapa.latLngToContainerPoint(x.getLatLng()).distanceTo(p) < 22);
    if (juntos.length > 1 && mapa.getZoom() < 14) {
      const b = L.latLngBounds(juntos.map((x) => x.getLatLng()));
      return mapa.flyTo(b.getCenter(), Math.min(15, Math.max(mapa.getZoom() + 2, mapa.getBoundsZoom(b.pad(.3)))), { duration: .6 });
    }
    if (m.centros.length === 1) ir(m.centros[0].id); else mostrarLugar(m.lugar, m.centros);
  }

  // ---------- Filtros ----------
  // Las islas se pueden elegir aparte, como en el listado DGTM.
  const ISLAS = { "Rapa Nui": (l) => l.lon < -100, "Juan Fernández": (l) => l.lon < -76 && l.lon > -100 };
  const enZona = (l, z) => ISLAS[z] ? ISLAS[z](l) : l.region === z;
  const ordenRegion = ["Arica y Parinacota", "Tarapacá", "Antofagasta", "Atacama", "Coquimbo", "Valparaíso", "Metropolitana",
    "O'Higgins", "Maule", "Ñuble", "Biobío", "La Araucanía", "Los Ríos", "Los Lagos", "Aysén", "Magallanes"];
  const pos = (r) => (ordenRegion.indexOf(r) + 1) || 99;
  [...new Set(datos.centros.flatMap((c) => c.regiones))].sort((a, b) => pos(a) - pos(b))
    .forEach((r) => {
      $("region").add(new Option(r, r));
      if (r === "Valparaíso") for (const i in ISLAS) if (datos.lugares.some(ISLAS[i])) $("region").add(new Option(i, i));
    });

  const ACTIVIDADES = [...new Set(datos.centros.flatMap((c) => c.actividades))];
  ACTIVIDADES.sort().forEach((a) => $("actividad").add(new Option(a, a)));

  let visibles = datos.centros, yo = null, puntoYo = null, vista = { tipo: "lista" };

  const dist = (l) => mapa.distance([l.lat, l.lon], yo);
  const lugarCercano = (c) => [...c.lugares].sort((a, b) => dist(a) - dist(b))[0];
  const km = (m) => m < 1000 ? "menos de 1 km" : (m / 1000).toLocaleString("es-CL", { maximumFractionDigits: m < 10000 ? 1 : 0 }) + " km";

  function filtrar(encuadrar) {
    const palabras = $("buscar").value.split(/\s+/).map(Datos.normalizar).filter(Boolean);
    const region = $("region").value, tipo = $("tipo").value, actividad = $("actividad").value;
    visibles = datos.centros.filter((c) =>
      palabras.every((p) => c.indice.includes(p)) && (!region || (c.lugares.length ? c.lugares.some((l) => enZona(l, region)) : c.regiones.includes(region))) &&
      (!tipo || (tipo === "ambas" ? c.tipos.length === 2 : c.tipos.includes(tipo))) &&
      (!actividad || c.actividades.includes(actividad)));
    if (yo) visibles = [...visibles].sort((a, b) =>
      (a.lugares.length ? dist(lugarCercano(a)) : Infinity) - (b.lugares.length ? dist(lugarCercano(b)) : Infinity));

    const ids = new Set(visibles.map((c) => c.id));
    grupo.clearLayers();
    marcas = [];
    for (const l of datos.lugares) {
      const cs = l.centros.filter((c) => ids.has(c.id));
      if (!cs.length || (region && !enZona(l, region))) continue;
      const m = L.marker([l.lat, l.lon], { icon: icono(l, cs), keyboard: true, riseOnHover: true,
        zIndexOffset: cs.length * 20, alt: `${l.nombre}: ${conteo(cs.length)}` });
      m.centros = cs; m.lugar = l;
      m.bindTooltip(`<strong>${esc(l.nombre)}</strong><br>${cs.length === 1 ? esc(cs[0].nombre) : conteo(cs.length)}${l.porVerificar ? "<br>Ubicación por verificar" : ""}`, { direction: "top", offset: [0, -10] });
      m.on("click", () => tocar(m));
      marcas.push(m);
    }
    marcas.forEach((m) => { grupo.addLayer(m); m.getElement().setAttribute("aria-label", m.options.alt); });
    $("limpiar").hidden = !(region || palabras.length || tipo || actividad);
    if (encuadrar) {
      if (region || palabras.length || tipo || actividad) {
        const todos = marcas.map((m) => m.getLatLng()), continente = todos.filter((p) => p.lng > -76);
        if (todos.length) enfocar(continente.length ? continente : todos);
      } else mapa.fitBounds(CHILE);
    }
    resumen(region);
    if (vista.tipo === "lugares") mostrarLugares(); else mostrarLista();
  }

  // ---------- Cifras, gráficos y notas (siempre según el filtro) ----------
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const contar = (listas) => { const m = new Map(); listas.flat().forEach((x) => m.set(x, (m.get(x) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es")); };
  const lideres = (r) => r.filter((x) => x[1] === r[0][1]);
  const lugaresVisibles = () => marcas.map((m) => [m.lugar, m.centros]).sort((a, b) => b[1].length - a[1].length || a[0].nombre.localeCompare(b[0].nombre, "es"));

  function resumen(zona) {
    const n = visibles.length, ambas = visibles.filter((c) => c.tipos.length === 2).length;
    const cap = visibles.filter((c) => c.tipos.includes("capacitacion")).length, gui = visibles.filter((c) => c.tipos.includes("guiado")).length;
    const regiones = contar(visibles.map((c) => {
      const ls = zona ? c.lugares.filter((l) => enZona(l, zona)) : c.lugares;
      return ls.length ? [...new Set(ls.map((l) => l.region))] : c.regiones;
    }));
    const lugares = lugaresVisibles(), ranking = lugares.map(([l, cs]) => [l.nombre, cs.length]);
    const pv = lugares.filter(([l]) => l.porVerificar).length;
    const cifra = (rotulo, valor, nota, palabra) => `<div><span class="rotulo">${rotulo}</span><b class="${palabra ? "palabra" : ""}">${valor}</b><span>${nota}</span></div>`;
    const primero = (r) => { if (!r.length) return ["Sin datos", "con este filtro"]; const k = lideres(r).length; return [esc(r[0][0]), conteo(r[0][1]) + (k > 1 ? `, igual que ${k - 1} más` : "")]; };
    $("conteo").textContent = `${n} de ${conteo(datos.centros.length)}`;
    $("cifras").innerHTML = cifra("Centros autorizados", n, "bajo el filtro actual") +
      cifra("Capacitación", `${pct(cap, n)}<small>%</small>`, conteo(cap)) +
      cifra("Buceo guiado", `${pct(gui, n)}<small>%</small>`, conteo(gui)) +
      cifra("Región con más centros", ...primero(regiones), true) +
      cifra("Lugar con más centros", ...primero(ranking), true);

    const barras = (filas, campo) => {
      const max = Math.max(1, ...filas.map((f) => f[1]));
      return filas.length ? filas.map(([t, v]) => `<button type="button" class="fila" data-campo="${campo}" data-valor="${esc(t)}" aria-pressed="${$(campo).value === t}" title="${esc(t)}: ${conteo(v)}, ${pct(v, n)}%"><span>${esc(t)}</span><i style="width:${v / max * 100}%"></i><b>${v}</b></button>`).join("") : "<p>Sin datos con este filtro.</p>";
    };
    $("g-region").innerHTML = barras(regiones, "region");
    $("g-actividad").innerHTML = barras(contar(visibles.map((c) => c.actividades)), "actividad");
    document.querySelectorAll(".fila").forEach((b) => (b.onclick = () => {
      const s = $(b.dataset.campo), campo = b.dataset.campo, valor = b.dataset.valor;
      s.value = s.value === valor ? "" : valor; cambiar();
      [...document.querySelectorAll(".fila")].find((x) => x.dataset.campo === campo && x.dataset.valor === valor)?.focus({ preventScroll: true });
    }));

    // Anillo: cada centro cuenta una sola vez
    const partes = [["Solo capacitación", cap - ambas, "cap"], ["Solo buceo guiado", gui - ambas, "gui"], ["Ambas autorizaciones", ambas, "amb"]];
    const R = 62, C = 2 * Math.PI * R, llenas = partes.filter((p) => p[1]).length; let ini = 0;
    $("g-tipo").innerHTML = `<svg viewBox="0 0 160 160" role="img" aria-label="${partes.map((p) => `${p[0]}: ${p[1]}`).join("; ")}">
      <circle cx="80" cy="80" r="${R}" fill="none" stroke="var(--linea)" stroke-width="${n ? 0 : 22}"/>
      ${partes.map(([t, v, c]) => { if (!v) return ""; const largo = v / n * C, hueco = llenas > 1 ? 2 : 0;
        const s = `<circle cx="80" cy="80" r="${R}" fill="none" stroke="var(--${c})" stroke-width="22" stroke-dasharray="${Math.max(1, largo - hueco)} ${C}" stroke-dashoffset="${-ini}" transform="rotate(-90 80 80)"><title>${t}: ${v} (${pct(v, n)}%)</title></circle>`;
        ini += largo; return s; }).join("")}
      <text x="80" y="86">${n}</text><text x="80" y="103">${n === 1 ? "centro" : "centros"}</text></svg>
      <ul class="claves">${partes.map(([t, v, c]) => `<li class="tipo" style="--c:var(--${c})">${t}: <b>${v}</b> (${pct(v, n)}%)</li>`).join("")}</ul>`;

    const dos = regiones.slice(0, 2), enDos = visibles.filter((c) => c.lugares.some((l) => dos.some((d) => d[0] === l.region))).length;
    const nota = (t, x) => `<div><h2>${t}</h2><p>${x}</p></div>`;
    $("notas").innerHTML = !n ? "" :
      nota("Dónde se concentran", dos.length > 1 ? `<b>${esc(dos[0][0])}</b> y <b>${esc(dos[1][0])}</b> reúnen <b>${pct(enDos, n)}%</b> de los centros bajo este filtro.` : `Todos los centros bajo este filtro están en <b>${esc(dos[0][0])}</b>.`) +
      nota("Lugares con más centros", ranking.length ? ranking.slice(0, 3).map(([t, v]) => `<b>${esc(t)}</b> (${v})`).join(", ") + "." : "Sin lugares en el mapa.") +
      nota("Ubicaciones por verificar", `<b>${pv}</b> de <b>${lugares.length}</b> lugares tienen una posición aproximada. Llama al centro antes de viajar.`);
  }

  // ---------- Vistas del panel ----------
  const conteo = (n) => `${n} ${n === 1 ? "centro" : "centros"}`;
  function pintar(titulo, html) {
    $("t-panel").textContent = titulo;
    document.querySelectorAll("[data-vista]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.vista === vista.tipo));
    contenido.innerHTML = html; contenido.scrollTop = 0;
    contenido.querySelectorAll("[data-id]").forEach((b) => (b.onclick = () => ir(b.dataset.id)));
    const v = contenido.querySelector(".volver");
    if (v) v.onclick = () => ir("");
  }
  const PUNTO = (c) => `<span class="tipo" style="--c:var(--${claseTipo(new Set(c.tipos))})">${c.tipos.map((t) => TIPOS[t]).join(" y ")}</span>`;
  const num = (i) => `<span class="num">${String(i + 1).padStart(2, "0")}</span>`;
  const item = (c, i) => {
    const z = $("region").value;
    const l = c.lugares.length && (yo ? lugarCercano(c) : c.lugares.find((x) => z && enZona(x, z)) || c.lugares[0]);
    const donde = !l ? "Sin ubicación en el mapa" : l.nombre + (c.lugares.length > 1 ? ` y ${c.lugares.length - 1} más` : "");
    return `<li><button type="button" data-id="${esc(c.id)}">${num(i)}<span><strong>${esc(c.nombre)}</strong>
      <small>${esc(donde)}${yo && l ? `, ${aKm(l)}` : ""}</small>
      <small>${PUNTO(c)}${l && l.porVerificar ? `<br>${PV}` : ""}</small></span></button></li>`;
  };

  function mostrarLista() {
    vista = { tipo: "lista" };
    pintar(yo ? "Por cercanía" : "Centros", visibles.length
      ? `<ul class="lista">${visibles.map(item).join("")}</ul>`
      : "<p>Ningún centro coincide. Prueba con otra palabra o quita un filtro.</p>");
  }
  function mostrarLugares() {
    vista = { tipo: "lugares" };
    const ls = lugaresVisibles(), max = ls.length ? ls[0][1].length : 1;
    pintar("Ranking", ls.length ? `<ul class="lista">${ls.map(([l, cs], i) => `<li><button type="button" data-lugar="${i}">${num(i)}<span><strong>${esc(l.nombre)}</strong>
      <small>${esc(l.region)}</small><span class="barra"><i style="width:${cs.length / max * 100}%"></i></span>${l.porVerificar ? `<small>${PV}</small>` : ""}</span><span class="valor">${cs.length}</span></button></li>`).join("")}</ul>`
      : "<p>Ningún lugar coincide. Prueba con otra palabra o quita un filtro.</p>");
    contenido.querySelectorAll("[data-lugar]").forEach((b) => (b.onclick = () => { const [l, cs] = ls[b.dataset.lugar]; enfocar([[l.lat, l.lon]]); mostrarLugar(l, cs); }));
  }
  document.querySelectorAll("[data-vista]").forEach((b) => (b.onclick = () => {
    if (location.hash) history.pushState(null, "", location.pathname + location.search);
    if (b.dataset.vista === "lugares") mostrarLugares(); else mostrarLista();
  }));
  function mostrarLugar(l, cs) {
    if (location.hash) history.pushState(null, "", location.pathname + location.search);
    vista = { tipo: "lugar" };
    pintar(conteo(cs.length), `<button class="volver" type="button">← Volver a la lista</button><h3 class="nombre">${esc(l.nombre)}</h3>
      ${l.porVerificar ? `<p>${PV}. ${esc(l.nota)}</p>` : ""}<ul class="lista">${cs.map(item).join("")}</ul>`);
    verPanel();
  }
  // Nombre oficial de cada lista y texto de un dato de contacto
  const LISTA = { capacitacion: ["Capacitación", "A-41/012"], guiado: ["Buceo recreativo guiado", "A-41/010"] };
  const dato = (x) => x.enlace ? `<a href="${esc(x.enlace)}"${x.tipo === "web" ? ' target="_blank" rel="noopener"' : ""}>${esc(x.texto)}</a>`
    : `${esc(x.texto)} <small class="dudoso">${x.caido ? `figura en el listado, pero ${x.tipo === "web" ? "el sitio" : "el dominio del correo"} ya no existe (revisado ${esc(x.caido)})` : "así figura en el listado; parece incompleto"}</small>`;
  const unir = (lista) => lista.map(dato).join("<br>");

  function mostrarFicha(c) {
    vista = { tipo: "ficha" };
    // Arriba van los datos utilizables; los mal escritos quedan abajo, en su autorización, si hay otro del mismo tipo que sirva.
    const mejores = (l) => l.some((x) => x.enlace) ? l.filter((x) => x.enlace) : l;
    const correos = mejores(c.correos.filter((x) => x.tipo === "correo")), webs = mejores(c.correos.filter((x) => x.tipo === "web"));
    const resumen = [["Contacto", c.contacto && c.contacto !== c.nombre ? esc(c.contacto).replace(/; /g, "<br>") : ""], ["Teléfono", unir(mejores(c.telefonos))],
      ["Correo", unir(correos)], ["Sitio web", unir(webs)]].filter(([, v]) => v);
    const sitios = c.lugares.map((l) => `<div class="sitio"><div><strong>${esc(l.nombre)}</strong>
      <span class="meta">${esc(l.region)}${yo ? `, ${aKm(l)}` : ""}</span>
      ${l.porVerificar ? `<span class="meta">${PV}${l.nota ? ". " + esc(l.nota) : ""}</span>` : `<span class="meta">Lugar identificado en OpenStreetMap${l.nota ? ". " + esc(l.nota) : ""}</span>`}</div>
      <a class="ir" target="_blank" rel="noopener" aria-label="Cómo llegar a ${esc(l.nombre)}" href="https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lon}">Cómo llegar</a></div>`).join("");
    const otraRegion = c.regionesDGTM.filter((r) => !c.regiones.includes(r));
    const notas = [c.avisoDireccion, c.motivoUnion && `Esta ficha reúne más de un registro. ${c.motivoUnion}.`,
      c.sinUbicar && `El listado también menciona lugares que no están en el mapa: ${c.sinUbicar}.`,
      otraRegion.length && `El listado también lo publica bajo: ${otraRegion.join(", ")}.`].filter(Boolean);
    const tarjeta = (r) => {
      const filas = [["Entidad", esc(r.entidad || r.entidad_y_contacto)], ["Persona de contacto", esc(r.contacto || "")],
        [r.tipo === "guiado" ? "Actividades" : "Cursos", r.hace.length ? r.hace.map(esc).join("<br>") : esc(r.cursos_o_actividades)],
        ["Resolución", esc(r.resolucion)], ["Lugar de la actividad", r.tipo === "guiado" ? esc(r.lugar_actividad || "No indica") : "La lista de capacitación no lo indica"],
        ["Dirección", esc(r.direccion || "No indica")], ["Correo y web", unir(r.correos) || "No indica"], ["Teléfono", unir(r.telefonos) || "No indica"],
        ["Región en el listado", esc(r.region)]].filter(([, v]) => v);
      return `<section class="autorizacion" style="--c:var(--${r.tipo === "guiado" ? "gui" : "cap"})"><h5>${LISTA[r.tipo][0]}</h5>
        <p class="meta">Listado ${LISTA[r.tipo][1]}, registro n.º ${esc(r.n_dgtm)}${r.pagina_pdf ? `, página ${esc(r.pagina_pdf)} del PDF` : ""}</p>
        <dl>${filas.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl></section>`;
    };
    pintar("Ficha", `<button class="volver" type="button">← Volver a la lista</button>
      <h3 class="nombre">${esc(c.nombre)}</h3>
      <p>${PUNTO(c)}</p>
      <dl class="resumen">${resumen.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
      <h4>${c.segun === "dirección" ? "Ubicación según la dirección" : "Dónde realiza la actividad"}</h4>
      ${sitios || "<p>Este centro aún no tiene ubicación en el mapa.</p>"}
      ${notas.length ? `<h4>Ten en cuenta</h4>${notas.map((n) => `<p class="aviso">${esc(n)}</p>`).join("")}` : ""}
      <h4>${c.registros.length > 1 ? "Autorizaciones" : "Autorización"} según la DGTM</h4>
      ${c.registros.map(tarjeta).join("")}
      <p class="meta">Datos: ${esc(datos.fuente)}. <a href="https://www.directemar.cl/directemar/intereses-maritimos/buceo-y-deportes-nauticos/buceo-deportivo/entidades-de-buceo-deportivo" target="_blank" rel="noopener">Ver el listado oficial</a></p>`);
    verPanel();
    if (c.lugares.length) enfocar(c.lugares.map((l) => [l.lat, l.lon]));
    contenido.focus({ preventScroll: true });
  }

  // Cada ficha tiene su propia dirección (#id), para compartirla y usar "Atrás".
  function ir(id) {
    if (decodeURIComponent(location.hash.slice(1)) === id) return id ? ruta() : mostrarLista();
    if (id) location.hash = id;
    else { history.pushState(null, "", location.pathname + location.search); mostrarLista(); }
  }
  function ruta() {
    const c = datos.centros.find((x) => x.id === decodeURIComponent(location.hash.slice(1)));
    if (c) mostrarFicha(c); else if (vista.tipo === "ficha" || vista.tipo === "lugar") mostrarLista();
  }
  addEventListener("popstate", ruta);

  // ---------- Cerca de mí ----------
  $("cerca").onclick = () => {
    const b = $("cerca");
    const fallo = (t) => { b.disabled = false; b.textContent = "◎ Cerca de mí"; vista = { tipo: "aviso" }; pintar("Sin ubicación", `<button class="volver" type="button">← Volver a la lista</button><p>${t}</p>`); verPanel(); };
    if (!navigator.geolocation) return fallo("Este navegador no permite obtener tu ubicación.");
    b.disabled = true; b.textContent = "Buscando…";
    navigator.geolocation.getCurrentPosition((p) => {
      b.disabled = false; b.textContent = "◎ Cerca de mí";
      yo = L.latLng(p.coords.latitude, p.coords.longitude);
      if (puntoYo) puntoYo.remove();
      puntoYo = L.circleMarker(yo, { radius: 8, color: "#fff", weight: 3, fillColor: "#3b8ff0", fillOpacity: 1 }).addTo(mapa).bindTooltip("Tu ubicación");
      if (location.hash) history.pushState(null, "", location.pathname + location.search);
      vista = { tipo: "lista" };
      filtrar(false);
      const cerca = visibles.filter((c) => c.lugares.length).slice(0, 5).map((c) => { const l = lugarCercano(c); return [l.lat, l.lon]; });
      verPanel();
      enfocar([yo, ...cerca]);
    }, (e) => fallo(e.code === 1 ? "No diste permiso para usar tu ubicación. Puedes activarlo en los ajustes del navegador, o elegir tu región en el filtro."
      : "No se pudo obtener tu ubicación. Inténtalo de nuevo o elige tu región en el filtro."), { timeout: 12000, maximumAge: 60000 });
  };

  let espera;
  const cambiar = () => { if (location.hash) history.pushState(null, "", location.pathname + location.search); filtrar(true); };
  $("buscar").oninput = () => { clearTimeout(espera); espera = setTimeout(cambiar, 250); };
  $("region").onchange = $("tipo").onchange = $("actividad").onchange = cambiar;
  $("limpiar").onclick = () => { $("buscar").value = $("region").value = $("tipo").value = $("actividad").value = ""; cambiar(); $("buscar").focus({ preventScroll: true }); };
  $("filtros").onsubmit = (e) => { e.preventDefault(); clearTimeout(espera); cambiar(); $("buscar").blur(); verPanel(); };

  // Textos del encabezado, tomados de los datos
  const nReg = new Set(datos.centros.flatMap((c) => c.regiones)).size;
  $("etiqueta").textContent = `Chile · ${datos.fuente}`;
  $("bajada").textContent = `Los ${datos.centros.length} centros autorizados para capacitación y buceo guiado a lo largo de Chile: dónde están, qué ofrecen y cómo contactarlos.`;
  $("cobertura").textContent = `${nReg} regiones · ${datos.lugares.length} lugares`;
  $("pie-fuente").textContent = `Fuente: ${datos.fuente}. ${datos.filas.length} autorizaciones reunidas en ${datos.centros.length} centros. Ubicaciones: OpenStreetMap.`;

  filtrar(false);
  if (location.hash) ruta();
})();
