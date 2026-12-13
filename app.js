/* app.js — mapa, filtros, lista y fichas. Los datos vienen de datos.js */
(async function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const contenido = $("contenido"), grande = matchMedia("(min-width: 1000px)");
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const conteo = (n) => `${n} ${n === 1 ? "centro" : "centros"}`;
  const PV = '<span class="pv-texto">Ubicación por verificar</span>';
  const VOLVER = (clase = "") => `<button class="volver ${clase}" type="button">← Todos los centros</button>`;

  let datos;
  try { datos = await Datos.cargar(); }
  catch (e) {
    $("conteo").textContent = "No se pudieron cargar los datos";
    contenido.innerHTML = `<p>${esc(e.message)}</p><p>Si abriste el archivo con doble clic, usa la dirección web de la página.</p>`;
    return;
  }

  // ---------- Regiones ----------
  const REGIONES = ["Arica y Parinacota", "Tarapacá", "Antofagasta", "Atacama", "Coquimbo", "Valparaíso", "Metropolitana",
    "O'Higgins", "Maule", "Ñuble", "Biobío", "La Araucanía", "Los Ríos", "Los Lagos", "Aysén", "Magallanes"]
    .filter((r) => datos.centros.some((c) => c.regiones.includes(r)));
  const ISLAS = { "Rapa Nui": (l) => l.lon < -100, "Juan Fernández": (l) => l.lon < -76 && l.lon > -100 };
  const enZona = (l, z) => ISLAS[z] ? ISLAS[z](l) : l.region === z;
  const centroEnZona = (c, z) => c.lugares.length ? c.lugares.some((l) => enZona(l, z)) : c.regiones.includes(z);
  [...REGIONES, ...Object.keys(ISLAS)].forEach((r) => $("region").add(new Option(r, r)));
  [...new Set(datos.centros.flatMap((c) => c.actividades))].sort().forEach((a) => $("actividad").add(new Option(a, a)));

  // ---------- Mapa ----------
  const CHILE = [[-17.8, -75], [-54.2, -68]];
  const mapa = L.map("mapa", { zoomControl: false, zoomSnap: .25, minZoom: 3, maxZoom: 18 });
  const verChile = (animate) => mapa.fitBounds(CHILE, { animate, paddingTopLeft: [0, 16], paddingBottomRight: [0, grande.matches ? 70 : 46] });
  verChile(false);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19,
    attribution: '© colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa);
  L.control.zoom({ position: "topleft", zoomInTitle: "Acercar", zoomOutTitle: "Alejar" }).addTo(mapa);
  const capa = L.layerGroup().addTo(mapa);
  const enfocar = (puntos, zoom = 13) => mapa.fitBounds(L.latLngBounds(puntos), { paddingTopLeft: [60, 50], paddingBottomRight: [50, grande.matches ? 110 : 60], maxZoom: zoom, animate: !quieto });
  const clase = (centros) => { const t = new Set(centros.flatMap((c) => c.tipos)); return t.size > 1 ? "amb" : t.has("guiado") ? "gui" : "cap"; };

  let visibles = datos.centros, puntos = [], yo = null, marcaYo = null, vista = "lista", abierta = null;

  // Las boyas que se tocarían se juntan en una sola, con el total de centros. Al acercar el mapa se separan.
  function dibujar() {
    const grupos = [];
    for (const p of puntos) {
      const xy = mapa.latLngToContainerPoint([p.lugar.lat, p.lugar.lon]);
      const g = mapa.getZoom() < 15 && grupos.find((x) => x.xy.distanceTo(xy) < 30);
      if (g) g.puntos.push(p); else grupos.push({ xy, puntos: [p] });
    }
    capa.clearLayers();
    for (const g of grupos) {
      const centros = [...new Set(g.puntos.flatMap((p) => p.centros))], l = g.puntos[0].lugar, solo = g.puntos.length === 1;
      const n = centros.length, t = n === 1 ? 22 : Math.min(42, 25 + Math.sqrt(n) * 2.4), pv = g.puntos.every((p) => p.lugar.porVerificar);
      const titulo = solo ? l.nombre : `${g.puntos.length} lugares`, texto = n === 1 ? centros[0].nombre : conteo(n);
      const m = L.marker([l.lat, l.lon], { alt: `${titulo}: ${texto}`, riseOnHover: true, zIndexOffset: centros.includes(abierta) ? 99999 : n * 300,
        icon: L.divIcon({ className: abierta && !centros.includes(abierta) ? "marca tenue" : "marca", iconSize: [Math.max(t, 30), Math.max(t, 30)], html: `<div class="boya ${clase(centros)} ${pv ? "pv" : ""}" style="width:${t}px;height:${t}px">${n > 1 ? n : ""}</div>` }) });
      m.bindTooltip(`<b>${esc(titulo)}</b><br>${esc(texto)}${solo ? (pv ? "<br>Ubicación por verificar" : "") : "<br>Toca para acercar"}`, { direction: "top", offset: [0, -14] });
      m.on("click", () => {
        if (!solo) return enfocar(g.puntos.map((p) => [p.lugar.lat, p.lugar.lon]), 16);
        if (n === 1) ir(centros[0].id); else mostrarLugar(l, centros);
      });
      capa.addLayer(m); m.getElement().setAttribute("aria-label", m.options.alt);
    }
  }
  mapa.on("zoomend", dibujar);

  // ---------- Filtros ----------
  const tipoElegido = () => document.querySelector("[name=tipo]:checked").value;
  const dist = (l) => mapa.distance([l.lat, l.lon], yo);
  const masCerca = (c) => [...c.lugares].sort((a, b) => dist(a) - dist(b))[0];
  const km = (l) => { const m = dist(l); return `a ${m < 1000 ? "menos de 1" : (m / 1000).toLocaleString("es-CL", { maximumFractionDigits: m < 10000 ? 1 : 0 })} km en línea recta${l.porVerificar ? " (aproximado)" : ""}`; };

  function filtrar(encuadrar) {
    const palabras = $("buscar").value.split(/\s+/).map(Datos.normalizar).filter(Boolean);
    const zona = $("region").value, tipo = tipoElegido(), actividad = $("actividad").value;
    const base = datos.centros.filter((c) => palabras.every((p) => c.indice.includes(p)) &&
      (!tipo || (tipo === "ambas" ? c.tipos.length === 2 : c.tipos.includes(tipo))) && (!actividad || c.actividades.includes(actividad)));
    visibles = zona ? base.filter((c) => centroEnZona(c, zona)) : base;
    if (yo) visibles = [...visibles].sort((a, b) => (a.lugares.length ? dist(masCerca(a)) : 1e9) - (b.lugares.length ? dist(masCerca(b)) : 1e9));

    const si = new Set(visibles);
    puntos = datos.lugares.filter((l) => !zona || enZona(l, zona)).map((lugar) => ({ lugar, centros: lugar.centros.filter((c) => si.has(c)) }))
      .filter((p) => p.centros.length).sort((a, b) => b.centros.length - a.centros.length);
    const hay = zona || palabras.length || tipo || actividad;
    $("limpiar").hidden = !hay;
    $("conteo").innerHTML = `<b>${visibles.length}</b> ${visibles.length === 1 ? "centro" : "centros"} en ${puntos.length} ${puntos.length === 1 ? "lugar" : "lugares"}`;
    regla(base, zona);
    if (encuadrar) {
      const todos = puntos.map((p) => [p.lugar.lat, p.lugar.lon]), continente = todos.filter((p) => p[1] > -76);
      if (!zona && !palabras.length) verChile(!quieto); else if (todos.length) enfocar(continente.length ? continente : todos);
    }
    dibujar();
    completa = false;
    mostrarLista();
  }

  // Regiones de norte a sur, con el total según los demás filtros
  function regla(base, zona) {
    const total = (z) => base.filter((c) => centroEnZona(c, z)).length;
    const max = Math.max(1, ...REGIONES.map(total));
    const boton = (z) => { const n = total(z); return `<li><button type="button" class="${n ? "" : "cero"}" data-zona="${esc(z)}" aria-pressed="${z === zona}" style="--w:${n / max * 100}%"><span>${esc(z)}</span><b>${n}</b></button></li>`; };
    const foco = document.activeElement?.dataset?.zona;
    $("regiones").innerHTML = REGIONES.map(boton).join("");
    $("islas").innerHTML = Object.keys(ISLAS).map(boton).join("");
    document.querySelectorAll("[data-zona]").forEach((b) => {
      b.onclick = () => { $("region").value = b.dataset.zona === $("region").value ? "" : b.dataset.zona; cambiar(); };
      if (b.dataset.zona === foco) b.focus({ preventScroll: true });
    });
  }

  // ---------- Lista ----------
  const TIPO = { capacitacion: "Capacitación", guiado: "Buceo guiado" };
  const tipos = (c) => c.tipos.length === 2 ? "Capacitación y buceo guiado" : TIPO[c.tipos[0]];
  const item = (c) => {
    const z = $("region").value, l = yo && c.lugares.length ? masCerca(c) : c.lugares.find((x) => z && enZona(x, z)) || c.lugares[0];
    return `<li><button type="button" data-id="${esc(c.id)}"><i class="boya ${clase([c])}"></i><span><strong>${esc(c.nombre)}</strong>
      <small>${l ? esc(l.nombre) : "Sin ubicación en el mapa"}${c.lugares.length > 1 ? ` y ${c.lugares.length - 1} más` : ""}${yo && l ? `, ${km(l)}` : ""}</small><small>${tipos(c)}</small></span></button></li>`;
  };
  let completa = false;   // en celular la lista parte corta, para llegar fácil a las cifras
  let altura = 0, encuadre = null;   // dónde iban la lista y el mapa, para volver al mismo punto
  history.scrollRestoration = "manual";
  function volver() {
    mostrarLista();
    if (encuadre) mapa.setView(...encuadre, { animate: false });
    if (grande.matches) contenido.scrollTop = altura; else scrollTo(0, altura);
  }
  function pintar(nombre, html) {
    if (vista === "lista" && nombre !== "lista") { altura = grande.matches ? contenido.scrollTop : scrollY; encuadre = [mapa.getCenter(), mapa.getZoom()]; }
    vista = nombre; contenido.innerHTML = html; contenido.scrollTop = 0;
    contenido.querySelectorAll("[data-id]").forEach((b) => (b.onclick = () => ir(b.dataset.id)));
    const v = contenido.querySelector(".volver"); if (v) v.onclick = () => ir("");
    const detalle = nombre !== "lista";
    $("filtros").hidden = detalle; document.querySelector(".cuenta").hidden = document.querySelector(".nota-cel").hidden = detalle;
  }
  function mostrarLista() {
    if (abierta) { abierta = null; dibujar(); }
    const corta = !grande.matches && !completa && visibles.length > 15;
    pintar("lista", visibles.length ? `<ul class="lista">${(corta ? visibles.slice(0, 12) : visibles).map(item).join("")}</ul>${corta ? `<button id="todos" type="button">Ver los ${visibles.length} centros</button>` : ""}` : "<p>Ningún centro coincide. Prueba con otra palabra o quita un filtro.</p>");
    if (corta) $("todos").onclick = () => { completa = true; mostrarLista(); contenido.querySelectorAll("[data-id]")[12].focus({ preventScroll: true }); };
  }
  function mostrarLugar(l, centros) {
    sinFicha();
    if (abierta) { abierta = null; dibujar(); }
    pintar("lugar", `${VOLVER("suelto")}<h3 class="titulo">${esc(l.nombre)}</h3><p>${conteo(centros.length)}${l.porVerificar ? `. ${PV}. ${esc(l.nota)}` : ""}</p><ul class="lista">${centros.map(item).join("")}</ul>`);
    subir();
  }
  // En celular, deja el mapa arriba y el comienzo del panel a la vista
  const subir = () => { if (!grande.matches) scrollTo(0, $("cabecera").offsetHeight); };

  // ---------- Ficha ----------
  const LISTA = { capacitacion: ["Capacitación", "A-41/012", "cap"], guiado: ["Buceo recreativo guiado", "A-41/010", "gui"] };
  const dato = (x) => x.enlace ? `<a href="${esc(x.enlace)}"${x.tipo === "web" ? ' target="_blank" rel="noopener"' : ""}>${esc(x.texto)}</a>`
    : `${esc(x.texto)}<small class="dudoso">${x.caido ? `Figura en el listado, pero ${x.tipo === "web" ? "el sitio" : "el dominio del correo"} ya no existe (revisado ${esc(x.caido)})` : "Así figura en el listado; parece incompleto"}</small>`;
  const unir = (l) => l.map(dato).join("<br>");
  // Primero lo que sirve; lo mal escrito solo se muestra arriba si no hay otro dato
  const mejores = (l) => l.some((x) => x.enlace) ? l.filter((x) => x.enlace) : l;
  const tabla = (filas) => `<dl>${filas.filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;

  function autorizacion(r) {
    const [nombre, codigo, color] = LISTA[r.tipo], guiado = r.tipo === "guiado";
    return `<section class="autorizacion"><h5><i class="boya ${color}"></i>${nombre}</h5>
      <small>Listado ${codigo}, registro n.º ${esc(r.n_dgtm)}${r.pagina_pdf ? `, página ${esc(r.pagina_pdf)} del PDF` : ""}</small>
      ${tabla([["Resolución", esc(r.resolucion)], ["Entidad", esc(r.entidad || r.entidad_y_contacto)], ["Contacto", esc(r.contacto || "")],
        [guiado ? "Actividades" : "Cursos", r.hace.length ? r.hace.map(esc).join("<br>") : esc(r.cursos_o_actividades)],
        ["Lugar", guiado ? esc(r.lugar_actividad || "No indica") : "Esta lista no lo indica"], ["Dirección", esc(r.direccion || "No indica")],
        ["Correo y web", unir(r.correos) || "No indica"], ["Teléfono", unir(r.telefonos) || "No indica"], ["Región", esc(r.region)]])}</section>`;
  }

  function mostrarFicha(c) {
    abierta = c; dibujar();
    const tel = mejores(c.telefonos), correos = mejores(c.correos.filter((x) => x.tipo === "correo")), webs = mejores(c.correos.filter((x) => x.tipo === "web"));
    const llamar = tel.find((x) => x.enlace && x.enlace.startsWith("tel:+569")) || tel.find((x) => x.enlace), escribir = correos.find((x) => x.enlace);
    const otra = c.regionesDGTM.filter((r) => !c.regiones.includes(r));
    const avisos = [c.avisoDireccion, c.motivoUnion && `Esta ficha reúne más de un registro. ${c.motivoUnion}.`,
      c.sinUbicar && `El listado también menciona lugares que no están en el mapa: ${c.sinUbicar}.`, otra.length && `El listado también lo publica bajo: ${otra.join(", ")}.`].filter(Boolean);
    pintar("ficha", `<article class="ficha">${VOLVER()}<h3>${esc(c.nombre)}</h3><p class="tipo"><i class="boya ${clase([c])}"></i>${tipos(c)}</p>
      <div class="acciones">${llamar ? `<a href="${esc(llamar.enlace)}">Llamar</a>` : ""}${escribir ? `<a href="${esc(escribir.enlace)}">Escribir</a>` : ""}<button type="button" id="compartir">Compartir</button></div>
      ${tabla([["Contacto", c.contacto && c.contacto !== c.nombre ? esc(c.contacto).replace(/; /g, "<br>") : ""], ["Teléfono", unir(tel)], ["Correo", unir(correos)], ["Sitio web", unir(webs)], ["Ofrece", c.actividades.map(esc).join("<br>")]])}
      <h4>${c.segun === "dirección" ? "Ubicación según la dirección" : "Dónde realiza la actividad"}</h4>
      ${c.lugares.map((l) => `<div class="sitio"><div><strong>${esc(l.nombre)}</strong><small>${esc(l.region)}${yo ? `, ${km(l)}` : ""}</small>${l.porVerificar ? `<small>${PV}${l.nota ? `. ${esc(l.nota)}` : ""}</small>` : l.nota ? `<small>${esc(l.nota)}</small>` : ""}</div>
        <a target="_blank" rel="noopener" aria-label="Cómo llegar a ${esc(l.nombre)}" href="https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lon}">Cómo llegar</a></div>`).join("") || "<p>Este centro aún no tiene ubicación en el mapa.</p>"}
      ${avisos.length ? `<h4>Ten en cuenta</h4>${avisos.map((a) => `<p class="aviso">${esc(a)}</p>`).join("")}` : ""}
      <h4>${c.registros.length > 1 ? "Autorizaciones" : "Autorización"} de la DGTM</h4>${c.registros.map(autorizacion).join("")}
      <small>${esc(datos.fuente)}. <a href="https://www.directemar.cl/directemar/intereses-maritimos/buceo-y-deportes-nauticos/buceo-deportivo/entidades-de-buceo-deportivo" target="_blank" rel="noopener">Ver el listado oficial</a></small></article>`);
    $("compartir").onclick = async (e) => {
      const b = e.currentTarget;
      try {
        if (navigator.share) await navigator.share({ title: `${c.nombre} | Mapa de Buceo Chile`, url: location.href });
        else { await navigator.clipboard.writeText(location.href); b.textContent = "Enlace copiado"; setTimeout(() => (b.textContent = "Compartir"), 2000); }
      } catch (err) { if (err.name !== "AbortError") b.textContent = "Copia el enlace del navegador"; }
    };
    subir();
    if (c.lugares.length) enfocar(c.lugares.map((l) => [l.lat, l.lon]));
    contenido.focus({ preventScroll: true });
  }

  // Cada ficha tiene su propia dirección (#id), para compartirla y usar "Atrás"
  const idRuta = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ""; } };
  const sinFicha = () => { if (location.hash) history.pushState(null, "", location.pathname + location.search); };
  function ir(id) {
    if (id && idRuta() !== id) { location.hash = id; return; }   // "popstate" abre la ficha
    if (id) return ruta();
    sinFicha(); volver();
  }
  function ruta() {
    const c = datos.centros.find((x) => x.id === idRuta());
    if (c) { if (c !== abierta) mostrarFicha(c); } else if (vista !== "lista") volver();
  }
  addEventListener("popstate", ruta);

  // ---------- Cerca de mí ----------
  $("cerca").onclick = () => {
    const b = $("cerca"), listo = () => { b.disabled = false; b.textContent = "Cerca de mí"; };
    const fallo = (t) => { listo(); pintar("aviso", `${VOLVER("suelto")}<p>${t}</p>`); };
    if (!navigator.geolocation) return fallo("Este navegador no permite obtener tu ubicación. Elige tu región.");
    b.disabled = true; b.textContent = "Buscando…";
    navigator.geolocation.getCurrentPosition((p) => {
      listo(); sinFicha();
      yo = L.latLng(p.coords.latitude, p.coords.longitude);
      if (marcaYo) marcaYo.remove();
      marcaYo = L.circleMarker(yo, { radius: 8, color: "#fff", weight: 3, fillColor: "#0a2a4a", fillOpacity: 1 }).addTo(mapa).bindTooltip("Tu ubicación");
      filtrar(false);
      enfocar([yo, ...visibles.filter((c) => c.lugares.length).slice(0, 5).map((c) => { const l = masCerca(c); return [l.lat, l.lon]; })]);
      subir();
    }, (e) => fallo(e.code === 1 ? "No diste permiso para usar tu ubicación. Puedes activarlo en los ajustes del navegador o elegir tu región."
      : "No se pudo obtener tu ubicación. Inténtalo de nuevo o elige tu región."), { timeout: 12000, maximumAge: 60000 });
  };

  // ---------- Eventos ----------
  let espera;
  const cambiar = () => { sinFicha(); filtrar(true); };
  $("buscar").oninput = () => { clearTimeout(espera); espera = setTimeout(cambiar, 250); };
  $("region").onchange = $("actividad").onchange = cambiar;
  document.querySelectorAll("[name=tipo]").forEach((r) => (r.onchange = cambiar));
  $("limpiar").onclick = () => { $("buscar").value = $("region").value = $("actividad").value = ""; document.querySelector("[name=tipo]").checked = true; cambiar(); $("buscar").focus({ preventScroll: true }); };
  $("filtros").onsubmit = (e) => { e.preventDefault(); clearTimeout(espera); cambiar(); $("buscar").blur(); };
  $("abrir-info").onclick = () => $("info").showModal();
  $("info").onclick = (e) => { if (e.target === $("info")) $("info").close(); };

  $("fuente-cel").textContent = $("fuente").textContent = `Datos ${datos.fuente}`;
  $("resumen-datos").textContent = `Esta página reúne ${datos.filas.length} autorizaciones de ${conteo(datos.centros.length)}, tomadas de los dos listados de buceo deportivo de la DGTM (${datos.fuente.replace(/^DGTM,?\s*/, "")}).`;

  // ---------- Cifras del final: siempre de todo Chile, sin filtros ----------
  function cifras() {
    const todos = datos.centros, cuantos = (f) => todos.filter(f).length;
    const regiones = REGIONES.map((r) => [r, cuantos((c) => centroEnZona(c, r))]), max = Math.max(...regiones.map((r) => r[1]));
    $("g-regiones").innerHTML = regiones.map(([r, n]) => `<li><button type="button" data-ver="region" data-valor="${esc(r)}" aria-label="${esc(r)}: ${conteo(n)}" style="--p:${n / max}"><span>${esc(r)}</span><i>${n}</i></button></li>`).join("");

    const ambas = cuantos((c) => c.tipos.length === 2), gui = cuantos((c) => c.tipos.includes("guiado")) - ambas, cap = cuantos((c) => c.tipos.includes("capacitacion")) - ambas;
    const partes = [["Solo buceo guiado", gui, "gui"], ["Ambas", ambas, "amb"], ["Solo capacitación", cap, "cap"]];
    $("t-tipos").textContent = `Cada uno de los ${todos.length} centros cuenta una vez.`;
    $("g-tipos").innerHTML = `<div class="franja" aria-hidden="true">${partes.map(([, n, c]) => `<i class="${c}" style="--n:${n}"></i>`).join("")}</div>
      <div class="partes">${partes.map(([t, n]) => `<span style="--n:${n}"><b>${n}</b>${t}</span>`).join("")}</div>`;

    const act = [...new Set(todos.flatMap((c) => c.actividades))].map((a) => [a, cuantos((c) => c.actividades.includes(a))]).sort((a, b) => b[1] - a[1]);
    const tope = act[0][1], curso = (a) => /^Curso/.test(a[0]);
    const barras = (filas) => filas.map(([a, n]) => `<li><button type="button" data-ver="actividad" data-valor="${esc(a)}" style="--p:${n / tope}"><span>${esc(a)}</span><b>${n}</b></button></li>`).join("");
    $("g-guiado").innerHTML = barras(act.filter((a) => !curso(a)));
    $("g-cursos").innerHTML = barras(act.filter(curso));

    // Solo los lugares que superan al noveno, para no cortar un empate
    const ls = [...datos.lugares].sort((a, b) => b.centros.length - a.centros.length), corte = ls[8].centros.length;
    $("g-lugares").innerHTML = ls.filter((l) => l.centros.length > corte).map((l) => `<li><button type="button" data-lugar="${datos.lugares.indexOf(l)}" aria-label="${esc(l.nombre)}: ${conteo(l.centros.length)}"><span class="agua"><i class="boya ${clase(l.centros)}" style="--d:${Math.round(25 * Math.sqrt(l.centros.length))}px;font-style:normal">${l.centros.length}</i></span><span>${esc(l.nombre)}</span></button></li>`).join("");
    $("pie-datos").textContent = `Fuente: ${datos.fuente}. Cifras referenciales: un centro que trabaja en varias regiones, actividades o lugares se cuenta en cada uno. Página no oficial.`;

    const limpiar = () => { $("buscar").value = $("region").value = $("actividad").value = ""; document.querySelector("[name=tipo]").checked = true; };
    document.querySelectorAll("[data-ver]").forEach((b) => (b.onclick = () => { limpiar(); $(b.dataset.ver).value = b.dataset.valor; cambiar(); scrollTo(0, 0); }));
    document.querySelectorAll("#g-lugares button").forEach((b) => (b.onclick = () => {
      const l = datos.lugares[b.dataset.lugar]; limpiar(); cambiar(); mostrarLugar(l, l.centros); enfocar([[l.lat, l.lon]]); if (grande.matches) scrollTo(0, 0);
    }));
    document.querySelectorAll("[data-cifras]").forEach((b) => (b.onclick = () => { $("cifras").scrollIntoView({ behavior: quieto ? "auto" : "smooth" }); $("cifras").focus({ preventScroll: true }); }));
  }
  cifras();

  filtrar(false);
  if (location.hash) ruta();
})();
