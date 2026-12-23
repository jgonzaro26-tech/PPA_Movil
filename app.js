// Las pantallas. Todo sale de las fichas; lo que no está apuntado dice "no consta".
import { enlace, dia, esFecha, FORMATOS, PRIORIDADES, TEJADOS, seccion, leerExcel, perdidos, pareja } from './nucleo.js?v=3d54b3886a';
{
const $ = s => document.querySelector(s), main = $('#main'), caja = $('#caja');
const h = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const llave = $('meta[name=llave]')?.content;
const api = window.PPA_DEMO ?? window.PPA_MOVIL ?? (async (accion, datos) => {
  const r = await fetch('api/' + accion, datos ? { method: 'POST', headers: { 'x-ppa': llave }, body: JSON.stringify(datos) } : { headers: { 'x-ppa': llave } })
    .catch(() => { throw Error('El programa se ha cerrado. Ábrelo otra vez desde su icono.'); });
  const d = await r.json(); if (!r.ok) throw Object.assign(Error(d.mensaje || 'No ha funcionado.'), d); return d;
});
const guarda = { lee(k) { try { return localStorage.getItem('ppa-' + k); } catch { return null; } }, pon(k, v) { try { localStorage.setItem('ppa-' + k, v); } catch {} } };

// ---------- Datos ----------
const NOMBRE = { D: 'Digna', Hermano: 'Max', Padre: 'Dani' }, llama = n => NOMBRE[n] ?? n;   // de CLAUDE.md, "quién habla"
let B = null, yo = guarda.lee('quien'), ver = null, abierto = new Set(), cliF = { q: '', toca: '', agente: '', estado: '', marca: '', orden: 'toca', baja: 1 };
const de = tipo => B.por[tipo] ?? [], norma = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ref = s => 'c-' + norma(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const clase = c => norma(c), prio = t => norma(t.campos.prioridad);
function monta(d) {
  const por = {}, existe = new Set();
  for (const f of d.fichas) { (por[f.tipo] ??= []).push(f); existe.add(f.nombre); }
  B = { ...d, por, existe }; const suyas = {};
  const apunta = (n, k, f) => n && ((suyas[n] ??= { tareas: [], contactos: [], pedidos: [], incidencias: [] })[k].push(f));
  for (const f of de('tarea')) apunta(enlace(f.campos.cliente), 'tareas', f);
  for (const f of de('conversación')) apunta(enlace(f.campos.con_quien), 'contactos', f);
  for (const f of de('pedido')) apunta(enlace(f.campos.cliente), 'pedidos', f);
  for (const f of de('incidencia')) apunta(enlace(f.campos.cliente), 'incidencias', f);
  B.clientes = de('cliente').map(f => {
    const x = leerExcel(f.cuerpo);
    const s = suyas[f.nombre] ?? { tareas: [], contactos: [], pedidos: [], incidencias: [] }, c = f.campos;
    const toques = [...s.contactos.map(x => [x.campos.fecha, x.campos.formato]), ...s.pedidos.map(x => [x.campos.fecha, 'pedido']), ...s.incidencias.map(x => [x.campos.fecha_entrada, 'incidencia'])].filter(x => esFecha(x[0]) && x[0] <= B.hoy).sort((a, b) => b[0].localeCompare(a[0]));
    return { ...f, ...s, ref: ref(f.nombre), excel: x.datos, ventas: x.marcas.map(m => ({ marca: limpio(m[0]), antes: cent(m[1]), ahora: cent(m[2]) })), persona: x.datos.Contacto || '', pend: s.tareas.filter(pendiente).sort(orden), ultimo: toques[0], antes: cent(c.ventas_anterior), ahora: cent(c.ventas_actual), agente: enlace(c.agente), marcas: [c.marcas ?? []].flat().map(enlace).filter(Boolean) };
  }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  B.tejado = de('tarea').some(t => 'tejado' in t.campos);
  for (const c of B.clientes) c.ideas = siguiente(c);
  B.cliente = Object.fromEntries(B.clientes.map(c => [c.nombre, c]));
}
const tejado = t => { const v = norma(t.campos.tejado); return Object.hasOwn(TEJADOS, v) ? v : 'ppa'; };   // sin apuntar: la tarea es de PPA
const EN = { ppa: 'En nuestro tejado', cliente: 'En el tejado del cliente', marca: 'En el tejado de la marca' }, DEL = { ppa: 'de PPA', cliente: 'del cliente', marca: 'de la marca' };
const TOCA = { ppa: 'En nuestro tejado', cliente: 'Esperan al cliente', marca: 'Esperan a la marca', nadie: 'Sin nada en marcha' };
const toca = (c, k) => k === 'nadie' ? !c.pend.length : c.pend.some(t => tejado(t) === k);
// Propuestas de siguiente acción. Son reglas fijas sobre lo apuntado; cada una dice su porqué. No propone marcas concretas nuevas.
function siguiente(c) {
  const l = [], k = c.campos, h0 = B.hoy, pers = c.persona || 'el cliente', a = pers === 'el cliente' ? 'al cliente' : 'a ' + pers;
  const conF = c.pend.filter(t => esFecha(t.campos.fecha_limite)), mia = conF.filter(t => tejado(t) === 'ppa'), suya = conF.filter(t => tejado(t) === 'cliente'), marca = conF.filter(t => tejado(t) === 'marca'), dias = c.ultimo ? entre(c.ultimo[0], h0) : null;
  const t0 = t => ({ que: titulo(t), ruta: t.ruta }), nueva = (que, porque, prioridad = 'media') => l.push({ que, porque, prioridad });
  for (const t of mia.filter(t => t.campos.fecha_limite < h0)) l.push({ ...t0(t), porque: `${B.tejado ? "Está en nuestro tejado" : "Está pendiente"} y venció ${hace(t.campos.fecha_limite)}.` });
  for (const t of suya.filter(t => t.campos.fecha_limite < h0)) nueva(`Recordar ${a}: ${titulo(t).replace(/^./, x => x.toLowerCase())}`, `Está en su tejado y venció ${hace(t.campos.fecha_limite)}.`);
  for (const t of marca.filter(t => t.campos.fecha_limite < h0)) nueva(`Insistir a la marca: ${titulo(t).replace(/^./, x => x.toLowerCase())}`, `Está en el tejado de la marca y venció ${hace(t.campos.fecha_limite)}.`, 'alta');
  const prox = c.excel['Próxima acción'], para = c.excel['Fecha próxima acción'];
  if (prox && !/^(-|–|ninguna)$/i.test(prox)) nueva(prox, `Es la próxima acción que pone el Excel de clientes${esFecha(para) ? `, para el ${larga(para)}` : ''}.`);
  for (const t of mia.filter(t => t.campos.fecha_limite >= h0 && t.campos.fecha_limite <= suma(h0, 7)).slice(0, 1)) l.push({ ...t0(t), porque: `${B.tejado ? "Está en nuestro tejado" : "Está pendiente"} y es para ${t.campos.fecha_limite === h0 ? 'hoy' : 'el ' + larga(t.campos.fecha_limite)}.` });
  if (!c.ultimo) nueva(k.etapa === 'Recuperar' ? `Llamar ${a} para retomar el contacto` : `Hacer el primer contacto con ${pers}`, k.etapa === 'Recuperar' ? 'Está por recuperar y no consta ningún contacto.' : 'No consta ningún contacto.');
  else if (dias > 60) nueva(`Llamar ${a}`, `Lleva ${dias} días sin contacto.`);
  const baja = c.ventas.filter(m => m.antes > 0 && m.ahora != null && m.ahora < m.antes).sort((x, y) => (x.ahora - x.antes) - (y.ahora - y.antes))[0];
  if (baja) nueva(`Preguntar ${a} qué pasa con ${baja.marca}`, `El año pasado compró ${euros(baja.antes)} y este año lleva ${euros(baja.ahora)}, hasta la última carga del Excel.`);
  if (k.estado === 'activo' && c.marcas.length === 1) nueva(`Enseñar ${a} otra marca`, `Solo compra ${c.marcas[0]}. Cuál enseñarle lo decidís vosotros.`, 'baja');
  if (!l.length && mia[0]) l.push({ ...t0(mia[0]), porque: `${B.tejado ? "Está en nuestro tejado" : "Está pendiente"} y es para el ${larga(mia[0].campos.fecha_limite)}.` });
  return l;
}
const cent = v => v === '' || v == null || isNaN(+v) ? null : Math.round(+v * 100);
const euros = c => c == null ? 'no consta' : new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' }).format(c / 100);
const difer = c => c.antes == null || c.ahora == null ? null : c.ahora - c.antes, mas = v => v == null ? 'no consta' : (v > 0 ? '+' : '') + euros(v);
const pendiente = t => t.campos.estado === 'pendiente';
const orden = (a, b) => (a.campos.fecha_limite || '9').localeCompare(b.campos.fecha_limite || '9') || (PRIORIDADES.indexOf(prio(a)) + 9) % 9 - (PRIORIDADES.indexOf(prio(b)) + 9) % 9 || (a.campos.hora || '99').localeCompare(b.campos.hora || '99');
const D = f => new Date(f + 'T12:00:00'), suma = (f, n) => { const d = D(f); d.setDate(d.getDate() + n); return dia(d); }, entre = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const larga = f => D(f).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const corta = f => esFecha(f) ? D(f).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', ...(f.slice(0, 4) !== B.hoy.slice(0, 4) && { year: 'numeric' }) }) : 'sin fecha';
const hace = f => { const n = entre(f, B.hoy); return n === 0 ? 'hoy' : n === 1 ? 'ayer' : n > 1 ? `hace ${n} días` : n === -1 ? 'mañana' : corta(f); };
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const titulo = t => { const c = enlace(t.campos.cliente), f = ' - ' + c; return c && t.nombre.replace(/ \(\d+\)$/, '').endsWith(f) ? t.nombre.replace(/ \(\d+\)$/, '').slice(0, -f.length) : t.nombre; };
const aCliente = n => !n ? '' : B.cliente[n] ? `<a href="#${ref(n)}">${h(n)}</a>` : h(n);

// ---------- Piezas ----------
const cuando = t => { const f = t.campos.fecha_limite; return !esFecha(f) ? 'sin fecha' : f < B.hoy ? 'venció ' + hace(f) : hace(f); };
const rapida = t => pendiente(t) && !t.campos.auditoria && t.campos.clase !== 'decidir' && enlace(t.campos.responsable) === yo;   // se marca con un toque
const fila = (t, { cli = true, franja, dia = true } = {}) => {
  const c = t.campos, tarde = pendiente(t) && esFecha(c.fecha_limite) && c.fecha_limite < B.hoy, q = enlace(c.responsable);
  const datos = [cli && h(enlace(c.cliente)), c.clase === 'decidir' && 'por decidir', c.hora && `a las ${h(c.hora)}`, cli && tejado(t) !== 'ppa' && `espera ${tejado(t) === 'marca' ? 'a la marca' : 'al cliente'}`, q !== yo && h(llama(q) || 'sin responsable'), dia && `<span class="${tarde && !franja ? 'rojo' : ''}">${cuando(t)}</span>`].filter(Boolean).join(' · ');
  return `<li class="t"><button class="o" data-${rapida(t) ? 'rapida' : 'tarea'}="${h(t.ruta)}" aria-label="${rapida(t) ? 'Marcar como hecha' : 'Abrir'}: ${h(titulo(t))}"><i></i></button><button class="v" data-tarea="${h(t.ruta)}"><strong>${h(titulo(t))}</strong><span class="soft">${datos}</span></button></li>`;
};
const pliega = (id, titulo, html) => `<details class="pliegue" data-id="${id}" ${abierto.has(id) ? 'open' : ''}><summary>${titulo}</summary>${html}</details>`;
const lista = (l, o, nada) => l.length ? `<ul>${l.map(t => fila(t, o)).join('')}</ul>` : `<p class="vacio">${nada}</p>`;
const elige = (id, opciones, puesto, extra = '') => `<select id="${id}" ${extra}>${opciones.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${h(v)}" ${v === puesto ? 'selected' : ''}>${h(t)}</option>`; }).join('')}</select>`;
const equipo = () => de('persona').filter(p => p.campos.estado === 'activa').map(p => p.nombre).sort((a, b) => (a === 'Jaime') - (b === 'Jaime') || llama(a).localeCompare(llama(b)));
const mias = q => de('tarea').filter(t => !q || enlace(t.campos.responsable) === q);
const dosBotones = () => `<div class="dosb" role="group" aria-label="De quién son las tareas"><button data-ver="${h(yo)}" aria-pressed="${!!ver}">Lo mío</button><button data-ver="" aria-pressed="${!ver}">Todo el equipo</button></div>`;

// ---------- Pantallas ----------
function hoy() {
  const t = mias(ver).filter(pendiente).sort(orden), con = t.filter(x => esFecha(x.campos.fecha_limite)), sin = t.filter(x => !esFecha(x.campos.fecha_limite)), tarde = con.filter(x => x.campos.fecha_limite < B.hoy), dehoy = con.filter(x => x.campos.fecha_limite === B.hoy), luego = [...con.filter(x => x.campos.fecha_limite > B.hoy), ...sin], raro = noCuadra();
  const franja = (k, l, n) => `<section class="franja ${k}"><h2><b class="num">${l.length}</b> ${n}</h2>${lista(l, { franja: 1, dia: k === 'tarde' }, '')}</section>`;
  return `<section class="cabeza"><h1>${larga(B.hoy).replace(/^./, x => x.toUpperCase())}</h1>${dosBotones()}</section>
${tarde.length ? franja('tarde', tarde, tarde.length === 1 ? 'atrasada' : 'atrasadas') : ''}${dehoy.length ? franja('dehoy', dehoy, 'para hoy') : ''}${tarde.length + dehoy.length ? '' : '<section><p>Nada atrasado y nada para hoy.</p></section>'}
<section>${luego.length ? pliega('luego', `Más adelante <span class="soft num">${luego.length}</span>`, lista(luego, {}, '')) : '<p class="soft">Nada más adelante.</p>'}${raro.length ? pliega('raro', `Fichas por revisar <span class="soft num">${raro.length}</span>`, `<ul>${raro.map(([f, q]) => `<li><strong>${h(f.nombre)}</strong><br>${h(q)}</li>`).join('')}</ul>`) : ''}</section>`;
}
function noCuadra() {
  const l = [...perdidos(B.fichas).map(x => [x.ficha, `Un cambio del ${larga(x.fecha)} está en la Bitácora, pero no en la ficha. Alguien la ha guardado encima: revísala.`]), ...de('tarea').filter(t => / \(1\)$/.test(t.nombre) && de('tarea').some(o => o.nombre === pareja(t.nombre))).map(t => [t, 'Hay dos copias de esta tarea.'])];
  for (const t of de('tarea')) {
    for (const c of ['cliente', 'origen', 'responsable']) { const n = enlace(t.campos[c]); if (n && !B.existe.has(n) && !['comisión'].includes(c)) l.push([t, `Su ${c} lleva a una nota que no existe: ${n}.`]); }
    if (pendiente(t)) for (const c of ['responsable', 'fecha_limite', 'prioridad']) if (!t.campos[c]) l.push([t, `Le falta ${c}.`]);
    if (t.campos.prioridad && !PRIORIDADES.includes(t.campos.prioridad)) l.push([t, `Su prioridad dice «${t.campos.prioridad}», y en el modelo es alta, media o baja.`]);
  }
  for (const c of de('conversación')) { if (/^\d{4}-\d\d-\d\d/.test(c.nombre) && c.nombre.slice(0, 10) !== c.campos.fecha) l.push([c, `Su nombre dice ${c.nombre.slice(0, 10)} y su campo fecha, ${c.campos.fecha || 'nada'}.`]); }
  for (const f of B.fichas) { if (f.campos.revisar) l.push([f, 'Por revisar: ' + f.campos.revisar]); }
  return l;
}
const COLS = [['nombre', 'Cliente'], ['agente', 'Agente'], ['antes', 'Año pasado', 1], ['ahora', 'Este año', 1], ['dif', 'Diferencia', 1]];
const valorDe = { nombre: c => norma(c.nombre), agente: c => norma(c.agente), antes: c => c.antes ?? -1e12, ahora: c => c.ahora ?? -1e12, dif: c => difer(c) ?? -1e12, ultimo: c => c.ultimo?.[0] ?? '', toca: c => { const f = k => c.pend.find(t => tejado(t) === k)?.campos.fecha_limite || '9'; return toca(c, 'ppa') ? '1' + f('ppa') : c.pend.length ? '2' + c.pend[0].campos.fecha_limite : '3'; } };
const filtrados = () => B.clientes.filter(c => (!cliF.q || norma([c.nombre, c.campos.ciudad, c.campos.sector].join(' ')).includes(norma(cliF.q))) && (!cliF.toca || toca(c, cliF.toca)) && (!cliF.agente || c.agente === cliF.agente) && (!cliF.estado || c.campos.estado === cliF.estado) && (!cliF.marca || c.marcas.includes(cliF.marca)))
  .sort((a, b) => { const x = valorDe[cliF.orden](a), y = valorDe[cliF.orden](b); return (x < y ? -1 : x > y ? 1 : 0) * cliF.baja; });
// Lo primero de cada tejado, y cuántas más hay
const porTejado = c => [['PPA', 'ppa'], ['Cliente', 'cliente'], ['Marca', 'marca']].map(([n, k]) => [n, c.pend.filter(t => tejado(t) === k)]).filter(x => x[1].length).map(([n, l]) => { const f = l[0].campos.fecha_limite, tarde = esFecha(f) && f < B.hoy; return `<div><b>${n}</b><span>${h(titulo(l[0]))} <span class="${tarde ? 'rojo' : 'soft'}">· ${tarde ? 'venció ' : ''}${esFecha(f) ? hace(f) : 'sin fecha'}</span>${l.length > 1 ? `<span class="soft"> · y ${l.length - 1} más</span>` : ''}</span></div>`; }).join('');
let cuantos = 100;
function tabla() {
  const l = filtrados(), s = k => l.reduce((a, c) => a + (c[k] ?? 0), 0);
  return `<p class="soft num">${l.length} de ${plural(B.clientes.length, 'cliente', 'clientes')}</p>${l.length ? `<table class="stack"><thead><tr>${COLS.map(([k, n, d]) => `<th class="${d ? 'd' : ''}" ${cliF.orden === k ? `aria-sort="${cliF.baja > 0 ? 'ascending' : 'descending'}"` : ''}><button data-orden="${k}">${n}${cliF.orden === k ? (cliF.baja > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}</tr></thead><tbody>${l.slice(0, cuantos).map(c => { const f = difer(c);
    return `<tr><td><a href="#${c.ref}"><strong>${h(c.nombre)}</strong></a><br><span class="soft">${h([c.campos.ciudad, c.campos.estado].filter(Boolean).join(' · '))}</span></td><td data-l="Agente">${h(c.agente || 'no consta')}</td><td class="d" data-l="Año pasado">${euros(c.antes)}</td><td class="d" data-l="Este año">${euros(c.ahora)}</td><td class="d" data-l="Diferencia">${mas(f)}</td></tr>`; }).join('')}</tbody><tfoot><tr><td>Total</td><td class="no"></td><td class="d" data-l="Año pasado">${euros(s('antes'))}</td><td class="d" data-l="Este año">${euros(s('ahora'))}</td><td class="d" data-l="Diferencia">${mas(s('ahora') - s('antes'))}</td></tr></tfoot></table>` : '<p class="vacio">Ningún cliente con estos filtros.</p>'}`;
}
const paso = c => { const t = c.pend.find(x => tejado(x) === 'ppa') ?? c.pend[0]; if (!t) return `<span class="soft">Nada en marcha</span>`;
  const tarde = esFecha(t.campos.fecha_limite) && t.campos.fecha_limite < B.hoy; return `${{ ppa: 'Nos toca', cliente: 'Le toca al cliente', marca: 'Le toca a la marca' }[tejado(t)]}: ${h(titulo(t))} <span class="${tarde ? 'rojo' : 'soft'}">· ${cuando(t)}</span>`; };
const filas = () => { const l = filtrados(); return l.length ? `<ul class="clis">${l.slice(0, cuantos).map(c => `<li><a href="#${c.ref}"><strong>${h(c.nombre)}</strong><span class="soft ciu">${h(c.campos.ciudad)}</span><span class="paso">${paso(c)}</span></a></li>`).join('')}</ul>${l.length > cuantos ? '<p class="vacio"><button id="mas">Ver más</button></p>' : ''}` : '<p class="vacio">Ningún cliente con eso.</p>'; };
const pon = () => { $('#filas').innerHTML = filas(); if ($('#tabla')) $('#tabla').innerHTML = tabla(); };
function clientes() {
  const u = f => [...new Set(B.clientes.flatMap(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), CH = { '': 'Todos', ppa: 'Nos toca', cliente: 'Toca al cliente', marca: 'Toca a la marca', nadie: 'Nada en marcha' };
  return `<section class="cabeza"><h1>Clientes</h1></section><section class="pegado"><input id="c-q" type="search" value="${h(cliF.q)}" placeholder="Busca por nombre, ciudad o sector" aria-label="Busca por nombre, ciudad o sector"><div class="chips">${Object.entries(CH).map(([k, n]) => `<button data-toca="${k}" aria-pressed="${cliF.toca === k}">${n} <span class="num">${k ? B.clientes.filter(c => toca(c, k)).length : B.clientes.length}</span></button>`).join('')}</div>
<div id="filas">${filas()}</div>${pliega('ventas', 'Ventas y más filtros', `<div class="filtros"><label><span>Agente</span>${elige('c-agente', [['', 'Todos'], ...u(c => c.agente)], cliF.agente)}</label><label><span>Estado</span>${elige('c-estado', [['', 'Todos'], ...u(c => c.campos.estado)], cliF.estado)}</label><label><span>Marca que compra</span>${elige('c-marca', [['', 'Todas'], ...u(c => c.marcas)], cliF.marca)}</label></div><div id="tabla">${tabla()}</div><p class="soft">Este año llega hasta la última carga del Excel. El año pasado es entero.</p>`)}</section>`;
}
const limpio = t => String(t ?? '').replace(/!\[\[[^\]]*\]\]/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/^\\#/gm, '#').trim();
const hablado = f => limpio(seccion(f.cuerpo, 'Resumen') ?? f.cuerpo.split(/^## /m)[0]) || 'No consta qué se habló.';
// Lo hecho con el cliente, en una línea cada cosa: contactos, tareas cerradas, pedidos e incidencias
// Cuándo se cerró: su fecha_hecha o, si se canceló, la línea del Historial que lo dice
const cerrada = t => t.campos.fecha_hecha || (seccion(t.cuerpo, 'Historial') ?? '').split('\n').filter(l => /cancelad/i.test(l)).map(l => /^-\s*(\d{4}-\d\d-\d\d)/.exec(l)?.[1]).filter(Boolean).at(-1) || '';
const historia = c => [
  ...c.contactos.map(x => [x.campos.fecha, x.campos.formato, corto(hablado(x)), llama(enlace([x.campos.quien ?? []].flat()[0]))]),
  ...c.tareas.filter(t => !pendiente(t)).map(t => [cerrada(t), t.campos.estado === 'hecha' ? 'hecho' : 'cancelado', titulo(t) + (t.campos.resultado ? `: ${t.campos.resultado}` : ''), llama(enlace(t.campos.responsable))]),
  ...c.pedidos.map(p => [p.campos.fecha, 'pedido', `${enlace(p.campos.marca) || 'marca que no consta'}, ${euros(cent(p.campos.importe))}, ${p.campos.estado}`]),
  ...c.incidencias.map(i => [i.campos.fecha_entrada, 'incidencia', `${enlace(i.campos.marca) || 'marca que no consta'}, ${i.campos.estado}`]),
].sort((a, b) => (b[0] || '').localeCompare(a[0] || ''));
const corto = t => t.split('\n')[0].replace(/^Qué se habló:\s*/i, '').replace(/^./, x => x.toUpperCase());
const hitos = c => [...(seccion(c.cuerpo, 'Hitos') ?? '').split('\n').map(l => /^-\s*(\d{4}-\d\d-\d\d):\s*(.+)$/.exec(l.trim())).filter(Boolean).map(m => [m[1], limpio(m[2])]), ...(esFecha(c.campos.cliente_desde) ? [[c.campos.cliente_desde, 'Empieza a ser cliente']] : [])].sort((a, b) => b[0].localeCompare(a[0]));
const dondeFecha = f => D(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
function ficha(c) {
  const k = c.campos, f = difer(c), emails = [k.emails ?? []].flat().filter(Boolean), ex = c.ventas, x0 = c.excel, tel = [x0['Teléfono'], x0['Teléfono 2']].filter(Boolean), NOM = { ppa: 'Nos toca', cliente: 'Le toca al cliente', marca: 'Le toca a la marca' };
  const todo = [...historia(c), ...hitos(c).map(x => [x[0], 'hito', x[1].replace(/^./, y => y.toUpperCase()) + (x[0] > B.hoy ? ' (por llegar)' : '')])].sort((a, b) => (b[0] || '').localeCompare(a[0] || ''));
  const linea = x => `<li class="${x[1] === 'hito' ? 'hito' : ''}"><span class="soft num">${esFecha(x[0]) ? dondeFecha(x[0]) : 'fecha: no consta'}</span><span><b>${h(x[1].replace(/^./, y => y.toUpperCase()))}</b>${x[3] ? ` <span class="soft">· ${h(x[3])}</span>` : ''}<br>${h(x[2])}</span></li>`, dato = (n, v) => `<dt>${n}</dt><dd>${v || 'no consta'}</dd>`;
  const idea = (x, i) => `<div class="idea"><strong>${h(x.que)}</strong><p>${h(x.porque)}</p>${x.ruta ? `<button data-tarea="${h(x.ruta)}">Abrir la tarea</button>` : `<button data-idea="${h(c.ref)}|${i}">Crear esta tarea</button>`}</div>`, [una, ...otras] = c.ideas.slice(0, 3);
  return `<section class="cabeza"><div><p><a class="vuelve" href="#clientes">‹ Clientes</a></p><h1>${h(c.nombre)}</h1><p>${h(c.persona) || '<span class="soft">Persona de contacto: no consta</span>'}</p><p class="toques">${tel.map(t => `<a href="tel:${h(t.replace(/[^\d+]/g, ''))}">${h(t)}</a>`).join('')}${emails.map(e => `<a href="mailto:${h(e)}">${h(e)}</a>`).join('')}</p></div></section>
<section class="propuesta"><h2>Siguiente paso <span class="soft">sugerido</span></h2>${una ? idea(una, 0) + (otras.length ? pliega('ideas', `Otras ideas <span class="soft num">${otras.length}</span>`, otras.map((x, i) => idea(x, i + 1)).join('')) : '') : '<p class="vacio">Con lo apuntado, nada que proponer.</p>'}</section>
<section><h2>Pendiente</h2>${c.pend.length ? Object.keys(NOM).map(q => { const l = c.pend.filter(t => tejado(t) === q); return l.length ? `<h3 class="tej">${NOM[q]}</h3>${lista(l, { cli: false })}` : ''; }).join('') : '<p class="vacio">No consta nada pendiente.</p>'}</section>
<section>${pliega('historia', `Historia e hitos <span class="soft">${c.ultimo ? 'último contacto ' + hace(c.ultimo[0]) : 'no consta ningún contacto'}</span>`, todo.length ? `<ul class="tiempo">${todo.map(linea).join('')}</ul>` : '<p class="vacio">No consta nada.</p>')}
${pliega('marcas', `Marcas y ventas <span class="soft num">${c.ahora == null ? 'no consta' : euros(c.ahora) + ' este año'}</span>`, ex.length ? `<table><thead><tr><th>Marca</th><th class="d">Año pasado</th><th class="d">Este año</th></tr></thead><tbody>${ex.map(r => `<tr><td>${h(r.marca)}</td><td class="d">${euros(r.antes)}</td><td class="d">${euros(r.ahora)}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td class="d">${euros(c.antes)}</td><td class="d">${euros(c.ahora)}</td></tr></tfoot></table><p class="soft">${f == null ? '' : `Diferencia: ${mas(f)}. `}Este año llega hasta la última carga del Excel. El año pasado es entero.</p>` : `<p class="vacio">${h(c.marcas.join(', ')) || 'No consta que compre ninguna.'}</p>`)}
${pliega('datos', `Datos del cliente <span class="soft">${h(k.ciudad)}</span>`, `<dl class="datos">${dato('Dirección', x0['Dirección'] && h([x0['Dirección'], [x0.CP, k.ciudad].filter(Boolean).join(' ')].filter(Boolean).join(', ')))}${dato('Sector', h(k.sector))}${dato('Estado', h(k.estado))}${dato('Etapa', h(k.etapa))}${dato('Agente', h(c.agente))}${dato('Lo lleva', h(llama(enlace(k.responsable))))}${dato('Cómo llegó', h(k.origen))}${dato('Número', h(k.numero_cliente))}${dato('Por revisar', h(k.revisar) || 'nada')}</dl>`)}</section>`;
}

// ---------- Cajas ----------
let borrador = null;
const abre = (html, alAbrir) => { caja.innerHTML = html; if (!caja.open) caja.showModal(); alAbrir?.(); };
const cab = t => `<div class="cab"><h2 id="caja-t">${t}</h2><button type="button" data-cierra>Cerrar</button></div>`;
function verTarea(ruta) {
  const t = B.fichas.find(f => f.ruta === ruta); if (!t) return caja.close();
  const c = t.campos, lleva = enlace(c.responsable), otro = lleva && lleva !== yo, dec = c.clase === 'decidir', p = pendiente(t) && !c.auditoria, lunes = suma(B.hoy, (8 - D(B.hoy).getDay()) % 7 || 7);
  const que = limpio(seccion(t.cuerpo, 'Qué hay que hacer') ?? t.cuerpo.split(/^## /m)[0]).replace(/^Qué hay que hacer:\s*/i, '').replace(/^./, x => x.toUpperCase()), dato = (n, v) => v ? `<dt>${n}</dt><dd>${v}</dd>` : '';
  abre(`<form id="f-tarea">${cab(h(titulo(t)))}${que ? `<p style="white-space:pre-line">${h(que)}</p>` : ''}<dl class="datos" style="margin:0">${dato('Cliente', aCliente(enlace(c.cliente)))}${dato('Para', esFecha(c.fecha_limite) ? `${larga(c.fecha_limite)}${c.hora ? ` a las ${h(c.hora)}` : ''}` : 'sin fecha')}${dato('Quién', h(llama(lleva)) || 'no consta')}${dato('Prioridad', h(prio(t)))}${dato('En qué tejado', 'tejado' in c && pendiente(t) ? (c.tejado ? `En el ${DEL[tejado(t)]}` : 'no consta') : '')}${dato('Sale de', h(enlace(c.origen)) || 'no consta')}${dato('Resultado', h(c.resultado))}</dl>
${c.auditoria ? '<p class="ojo">Es de la auditoría: se cierra sola cuando se corrige.</p>' : ''}${otro && (p || c.estado === 'hecha') && !c.auditoria ? `<label class="ojo"><input type="checkbox" id="otro"><span>La lleva ${h(llama(lleva))}. Está de acuerdo con este cambio.</span></label>` : ''}
${p ? `<div class="parte"><label class="campo"><span>${dec ? 'Qué se ha decidido' : 'Qué se hizo (si hace falta)'}</span><textarea id="resultado"></textarea></label><div><button class="si">${dec ? 'Guardar la decisión' : 'Marcar como hecha'}</button></div></div>
<div class="parte"><div><p class="soft" style="margin-bottom:6px">Dejarla para</p><div class="botones"><button type="button" data-f="${suma(B.hoy, 1)}">Mañana</button><button type="button" data-f="${lunes}">El lunes</button><button type="button" id="otrodia">Otro día</button></div><div class="linea" id="dia" hidden style="margin-top:10px"><label class="campo"><span>Qué día</span><input type="date" id="fecha" value="${h(c.fecha_limite)}"></label><button type="button" id="mueve">Guardar</button></div></div></div>${'tejado' in c && enlace(c.cliente) ? `<div class="parte"><div><p class="soft" style="margin-bottom:6px">Le toca a</p><div class="botones">${Object.entries(TEJADOS).filter(([q]) => q !== tejado(t)).map(([q, n]) => `<button type="button" data-pasa="${q}">${n.replace(/^./, y => y.toUpperCase())}</button>`).join('')}</div></div></div>` : ''}` : c.estado === 'hecha' && !c.auditoria ? '<div><button type="button" id="reabre">Volver a dejarla pendiente</button></div>' : ''}<p class="mal" role="alert"></p></form>`);
  const manda = (accion, extra, dicho) => envia($('#f-tarea'), accion, { ruta: t.ruta, version: t.version, quien: yo, deOtro: !!$('#otro')?.checked, ...extra }, dicho);
  const mueve = f => manda('mover', { fecha: f }, () => [`${titulo(t)}: ahora es para el ${larga(f)}.`]);
  $('#f-tarea').onsubmit = e => { e.preventDefault(); if (p) manda('hecha', { resultado: $('#resultado').value }, () => [`Hecha: ${titulo(t)}.`, () => deshaz(ruta)]); };
  caja.querySelectorAll('[data-f]').forEach(b => b.onclick = () => mueve(b.dataset.f));
  if ($('#otrodia')) $('#otrodia').onclick = () => { $('#dia').hidden = false; $('#fecha').focus(); };
  if ($('#mueve')) $('#mueve').onclick = () => mueve($('#fecha').value);
  caja.querySelectorAll('[data-pasa]').forEach(b => b.onclick = () => manda('tejado', { a: b.dataset.pasa }, () => [`${titulo(t)}: ahora está en el tejado ${DEL[b.dataset.pasa]}.`]));
  if ($('#reabre')) $('#reabre').onclick = () => manda('reabrir', {}, () => [`Pendiente otra vez: ${titulo(t)}.`]);
}
async function deshaz(ruta) {
  const t = B.fichas.find(f => f.ruta === ruta);
  try { await api('reabrir', { ruta, version: t.version, quien: yo, deOtro: true }); await carga(); di(`Pendiente otra vez: ${titulo(t)}.`); } catch (e) { await carga(); di(e.message); }
}
async function marca(b) {
  const t = B.fichas.find(f => f.ruta === b.dataset.rapida); b.disabled = true;
  try { await api('hecha', { ruta: t.ruta, version: t.version, quien: yo }); await carga(); di(`Hecha: ${titulo(t)}.`, () => deshaz(t.ruta)); } catch (e) { await carga(); di(e.message); }
}
async function envia(f, accion, datos, dicho) {
  const b = [...f.querySelectorAll('button')], mal = f.querySelector('.mal'); mal.textContent = ''; b.forEach(x => x.disabled = true);
  try { const r = await api(accion, datos); if (accion === 'contacto') borrador = null; caja.close(); await carga(); di(...dicho(r)); }
  catch (e) { mal.textContent = e.message; b.forEach(x => x.disabled = false); if (e.codigo === 'cambiada') { await carga(); verTarea(datos.ruta); caja.querySelector('.mal').textContent = e.message; } if (e.codigo === 'a-medias') await carga(); }
}
const promesa = (t = {}) => `<div class="prom"><label class="campo"><span>Qué hay que hacer</span><input data-k="que" value="${h(t.que)}" maxlength="110"></label><div class="linea"><label class="campo"><span>Quién</span>${elige('', [['', 'Elige'], ...equipo().filter(p => p !== 'Jaime').map(p => [p, llama(p)])], t.responsable ?? (yo === 'Jaime' ? '' : yo), 'data-k="responsable"')}</label><label class="campo"><span>Para cuándo</span><input type="date" data-k="fecha" value="${h(t.fecha ?? suma(B.hoy, 7))}"></label><label class="campo"><span>Prioridad</span>${elige('', PRIORIDADES, t.prioridad ?? 'media', 'data-k="prioridad"')}</label>${B.tejado ? `<label class="campo"><span>En qué tejado</span>${elige('', [['ppa', 'El nuestro'], ['cliente', 'El del cliente'], ['marca', 'El de la marca']], t.tejado ?? 'ppa', 'data-k="tejado"')}</label>` : ''}</div><div><button type="button" data-quita>Quitar</button></div></div>`.replace(/id="" /g, '');
function nuevaTarea(r, i) {
  const c = B.clientes.find(x => x.ref === r), x = c.ideas[+i], suyo = enlace(c.campos.responsable);
  abre(`<form id="f-nueva">${cab('Crear una tarea')}<p class="soft">${h(c.nombre)} · ${h(x.porque)}</p>${promesa({ que: x.que, prioridad: x.prioridad, responsable: yo === 'Jaime' ? suyo : yo })}<p class="mal" role="alert"></p><div><button class="si">Crear</button></div></form>`);
  const f = $('#f-nueva'); f.querySelector('[data-quita]').parentElement.remove();
  f.onsubmit = e => { e.preventDefault(); const d = Object.fromEntries([...f.querySelectorAll('[data-k]')].map(y => [y.dataset.k, y.value])); envia(f, 'nueva', { quien: yo, cliente: c.nombre, porque: x.porque, ...d }, () => [`Creada: ${d.que}.`]); };
}
function contacto(cliente) {
  const d = borrador && (!cliente || !borrador.cliente || borrador.cliente === cliente) ? borrador : { cliente, fecha: B.hoy, formato: 'visita', hablo: yo === 'Jaime' ? '' : yo, hablado: '', tareas: [] };
  const doble = { Digna: 'D', Max: 'Hermano', Dani: 'Padre' }, hablan = [...equipo().filter(p => p !== 'Jaime'), ...de('agente').filter(a => a.campos.estado === 'activo' && !doble[a.nombre]).map(a => a.nombre)];
  abre(`<form id="f-con">${cab('Apuntar un contacto')}<label class="campo"><span>Cliente</span>${elige('k-cliente', [['', 'Elige un cliente'], ...B.clientes.map(c => c.nombre)], d.cliente || cliente)}</label>
<div class="linea"><label class="campo"><span>Qué fue</span>${elige('k-formato', FORMATOS, d.formato)}</label><label class="campo"><span>Qué día</span><input type="date" id="k-fecha" max="${B.hoy}" value="${h(d.fecha)}"></label><label class="campo"><span>Quién habló</span>${elige('k-hablo', [['', 'Elige'], ...hablan.map(p => [p, llama(p)])], d.hablo)}</label></div>
<label class="campo"><span>Qué se habló. Solo hechos: qué pidieron y qué se prometió</span><textarea id="k-hablado">${h(d.hablado)}</textarea></label>
<div class="parte"><h3>Lo que se ha prometido</h3><div id="proms" style="display:grid;gap:12px">${d.tareas.map(promesa).join('')}</div><div><button type="button" id="otra">Añadir una tarea</button></div></div><p class="mal" role="alert"></p><div><button class="si">Apuntar</button></div></form>`);
  const f = $('#f-con'), lee = () => ({ cliente: $('#k-cliente').value, formato: $('#k-formato').value, fecha: $('#k-fecha').value, hablo: $('#k-hablo').value, hablado: $('#k-hablado').value, tareas: [...f.querySelectorAll('.prom')].map(p => Object.fromEntries([...p.querySelectorAll('[data-k]')].map(x => [x.dataset.k, x.value]))) });
  const guardaB = () => { borrador = lee(); }; f.oninput = guardaB;
  $('#otra').onclick = () => { $('#proms').insertAdjacentHTML('beforeend', promesa()); $('#proms').lastElementChild.querySelector('input').focus(); guardaB(); };
  f.onclick = e => { if (e.target.matches('[data-quita]')) { e.target.closest('.prom').remove(); guardaB(); } };
  f.onsubmit = e => { e.preventDefault(); const x = lee(); envia(f, 'contacto', { quien: yo, ...x }, () => [`Apuntado: ${x.formato} con ${x.cliente}${x.tareas.length ? ` y ${plural(x.tareas.length, 'tarea', 'tareas')}` : ''}.`]); };
}
let reloj; function di(texto, deshacer) {
  const d = $('#dicho'); clearTimeout(reloj); d.textContent = texto;
  if (deshacer) { const b = document.createElement('button'); b.textContent = 'Deshacer'; b.onclick = () => { d.textContent = ''; deshacer(); }; d.append(b); }
  reloj = setTimeout(() => d.textContent = '', 9000);
}

// ---------- Marcha ----------
function pinta(arriba) {
  if (!B) return;
  if (!yo || !equipo().includes(yo)) return quienEres();
  const r = location.hash.slice(1) || 'hoy', c = B.clientes.find(x => x.ref === r), y = scrollY;
  main.innerHTML = c ? ficha(c) : r === 'clientes' ? clientes() : hoy();
  document.querySelectorAll('nav a').forEach(a => { const s = a.hash.slice(1), si = s === (c ? 'clientes' : r === 'clientes' ? r : 'hoy'); si ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  $('#quien').innerHTML = equipo().map(p => `<option value="${h(p)}" ${p === yo ? 'selected' : ''}>${h(llama(p))}</option>`).join('');
  $('#apunta').dataset.contacto = c?.nombre ?? '';
  scrollTo(0, arriba ? 0 : y);
}
function quienEres() { main.innerHTML = `<section><h1>¿Quién eres?</h1><p class="vacio">Se queda guardado en este aparato. Tus cambios se apuntan con tu nombre.</p><div class="botones">${equipo().map(p => `<button class="si" data-soy="${h(p)}">${h(llama(p))}</button>`).join('')}</div></section>`; }
const soy = p => { yo = ver = p; guarda.pon('quien', p); pinta(true); };
async function carga() {
  const d = await api('brain');
  if (d.sinCarpeta) { B = null; main.innerHTML = '<section><h1>¿Dónde está el brain?</h1><form id="f-dir" style="display:grid;gap:12px;max-width:640px;margin-top:16px"><label class="campo"><span>Pega aquí la ruta de la carpeta</span><input id="dir" placeholder="G:\\Mi unidad\\brain_ppa_desarrollo"></label><p class="mal" role="alert"></p><div><button class="si">Abrir</button></div></form></section>'; $('#f-dir').onsubmit = async e => { e.preventDefault(); try { await api('carpeta', { carpeta: $('#dir').value }); await carga(); pinta(true); } catch (x) { $('#f-dir .mal').textContent = x.message; } }; return; }
  monta(d); if (ver === null) ver = yo; pinta();
  $('#pie').innerHTML = `<span>${window.PPA_DEMO ? 'Demo con clientes ficticios, parada en el 22 de diciembre de 2026. Lo que cambies aquí no llega al brain. Inventado para la demo: los datos de contacto, la próxima acción del Excel, los hitos, el tejado y las cuatro tareas que esperan al cliente.' : `Carpeta: ${h(d.carpeta)}`}</span><span class="num">Leído a las ${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</span>`;
}
const sola = () => carga().catch(e => { if (!B) main.innerHTML = `<p class="vacio">${h(e.message)}</p>`; else di(e.message); });
document.addEventListener('click', e => {
  const b = e.target.closest('button,a'); if (!b) return;
  if (b.dataset.rapida) return marca(b);
  if ('ver' in b.dataset) { ver = b.dataset.ver; return pinta(); }
  if (b.dataset.tarea) verTarea(b.dataset.tarea); else if ('contacto' in b.dataset) contacto(b.dataset.contacto); else if ('cierra' in b.dataset) caja.close(); else if (b.dataset.soy) soy(b.dataset.soy);
  else if (b.dataset.orden) { const k = b.dataset.orden; cliF.baja = cliF.orden === k ? -cliF.baja : ['nombre', 'agente', 'toca'].includes(k) ? 1 : -1; cliF.orden = k; $('#tabla').innerHTML = tabla(); $(`[data-orden=${k}]`).focus(); }
  else if ('toca' in b.dataset) { cliF.toca = b.dataset.toca; document.querySelectorAll('[data-toca]').forEach(x => x.setAttribute('aria-pressed', x.dataset.toca === cliF.toca)); pon(); }
  else if (b.dataset.idea) nuevaTarea(...b.dataset.idea.split('|'));
  else if (b.id === 'mas') { cuantos += 100; pon(); }
  if (b.matches('a[href^="#"]')) { caja.close(); }
});
main.addEventListener('input', e => { if (e.target.id === 'c-q') { cliF.q = e.target.value; cuantos = 100; pon(); } });
main.addEventListener('change', e => { const { id, value: v } = e.target; if (/^c-(agente|estado|marca)$/.test(id)) { cliF[id.slice(2)] = v; cuantos = 100; pon(); } });
main.addEventListener('toggle', e => { const { id } = e.target.dataset; if (id) e.target.open ? abierto.add(id) : abierto.delete(id); }, true);
$('#quien').onchange = e => soy(e.target.value);
addEventListener('hashchange', () => { abierto.clear(); Object.assign(cliF, { agente: '', estado: '', marca: '' }); pinta(true); main.focus({ preventScroll: true }); });
const quieto = () => !caja.open && !main.contains(document.activeElement?.closest('input,select'));   // no repinta mientras se escribe
addEventListener('focus', () => quieto() && sola()); setInterval(() => !document.hidden && quieto() && sola(), 60000);
addEventListener('claude:export', e => { if (B && $('#tabla')) e.detail.setRows('#tabla table', B.clientes.map(c => ({ Cliente: c.nombre, Ciudad: c.campos.ciudad, Estado: c.campos.estado, Agente: c.agente, 'Año pasado': euros(c.antes), 'Este año': euros(c.ahora), 'Último contacto': c.ultimo?.[0] ?? 'no consta', 'Qué toca': Object.keys(TOCA).filter(k => toca(c, k)).map(k => TOCA[k]).join(', ') }))); });
sola();
}
