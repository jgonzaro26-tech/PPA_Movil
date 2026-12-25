// Lee y escribe las notas del brain. Vale igual en el ordenador (servidor.mjs), en el móvil (movil/) y en la demo.
// Reglas que cumple siempre:
//  - cada cambio deja su línea en el Historial de la ficha y una nota nueva en la Bitácora;
//  - no pisa una nota que ha cambiado desde que se leyó;
//  - no borra ni añade campos: las fichas nuevas salen de su plantilla.

export const CARPETAS = {
  tarea: '01 En curso/Tareas', incidencia: '01 En curso/Incidencias', pedido: '01 En curso/Pedidos',
  oportunidad: '01 En curso/Oportunidades', cliente: '02 Negocio/Clientes', agente: '02 Negocio/Agentes',
  marca: '02 Negocio/Marcas', persona: '02 Negocio/Equipo', conversación: '04 Memoria/Conversaciones',
  cambio: '04 Memoria/Bitácora',
};
export const PLANTILLAS = 'Sistema/Plantillas';
export const FORMATOS = ['visita', 'llamada', 'WhatsApp', 'email', 'feria', 'otro'];
export const PRIORIDADES = ['alta', 'media', 'baja'];
export const TEJADOS = { ppa: 'PPA', cliente: 'el cliente', marca: 'la marca' };   // campo propuesto: quién tiene que mover ficha
const FUENTE = 'programa de PPA';

export class Aviso extends Error { constructor(codigo, mensaje) { super(mensaje); this.codigo = codigo; } }
const no = (mensaje, codigo = 'datos') => { throw new Aviso(codigo, mensaje); };

// ---------- Texto de una nota ----------
const quitaComillas = v => {
  v = v.trim();
  if (/^".*"$/.test(v)) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
  return /^'.*'$/.test(v) ? v.slice(1, -1).replace(/''/g, "'") : v;
};
const partir = texto => {
  const m = /^(\uFEFF?---[ \t]*\r?\n)([\s\S]*?)(\r?\n---[ \t]*(?:\r?\n|$))/.exec(texto);
  return m && { abre: m[1], cabeza: m[2], cierra: m[3], cuerpo: texto.slice(m[0].length) };
};
export function leerNota(texto) {
  const p = partir(texto), campos = {};
  if (!p) return { campos, cuerpo: texto };
  let clave = null;
  for (const linea of p.cabeza.split(/\r?\n/)) {
    const c = /^([^\s:#-][^:]*):(?:\s+(.*))?$/.exec(linea), l = /^\s*-\s+(.*)$/.exec(linea);
    if (c) { clave = c[1].trim(); const v = (c[2] ?? '').trim(); campos[clave] = v === '[]' ? [] : quitaComillas(v); }
    else if (l && clave) { if (!Array.isArray(campos[clave])) campos[clave] = []; campos[clave].push(quitaComillas(l[1])); }
  }
  return { campos, cuerpo: p.cuerpo };
}
export const enlace = v => { const m = /^\[\[([^\]|#]+)/.exec(String(v ?? '')); return m ? m[1].trim() : ''; };

const valor = v => {
  if (Array.isArray(v)) return v.length ? v.map(x => '\n  - ' + valor(x).trim()).join('') : ' []';
  v = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (!v) return '';
  const llano = /^[\p{L}\p{N}][^#"]*$/u.test(v) && !/:(\s|$)/.test(v) && !/^(sí|si|no|yes|true|false|null|on|off)$/i.test(v);
  return ' ' + (llano ? v : JSON.stringify(v));
};
export function cambiarCampos(texto, cambios) {
  const p = partir(texto) || no('La nota no tiene campos arriba. Ábrela en Obsidian.');
  const eol = p.abre.endsWith('\r\n') ? '\r\n' : '\n', lineas = p.cabeza.split(/\r?\n/);
  for (const [clave, v] of Object.entries(cambios)) {
    const i = lineas.findIndex(l => l.startsWith(clave + ':'));
    if (i < 0) no(`A la nota le falta el campo "${clave}".`);
    let n = 1; while (i + n < lineas.length && /^\s*-\s|^\s+\S/.test(lineas[i + n])) n++;
    lineas.splice(i, n, ...(clave + ':' + valor(v)).split('\n'));
  }
  return p.abre + lineas.join(eol) + p.cierra + p.cuerpo;
}
const trasTitulo = (texto, titulo, contenido) => {
  const eol = texto.includes('\r\n') ? '\r\n' : '\n', lineas = texto.split(/\r?\n/);
  const i = lineas.findIndex(l => l.trim() === '## ' + titulo);
  if (i < 0) return texto.replace(/\s*$/, '') + eol + eol + '## ' + titulo + eol + contenido.replace(/\n/g, eol) + eol;
  let j = i + 1; while (j < lineas.length && !/^## /.test(lineas[j])) j++;
  const dentro = lineas.slice(i + 1, j).filter((l, k, a) => !/^-?\s*$/.test(l) || (k && k < a.length - 1 && a.slice(k).some(x => !/^-?\s*$/.test(x))));
  lineas.splice(i + 1, j - i - 1, ...dentro, ...contenido.split('\n'), ...(j < lineas.length ? [''] : []));
  return lineas.join(eol).replace(/\s*$/, '') + eol;
};
export const anotarHistorial = (texto, linea) => trasTitulo(texto, 'Historial', linea);

export const seccion = (cuerpo, titulo) => { const l = cuerpo.split(/\r?\n/), i = l.findIndex(x => x.trim() === '## ' + titulo); if (i < 0) return null; let j = i + 1; while (j < l.length && !/^## /.test(l[j])) j++; return l.slice(i + 1, j).join('\n').trim(); };
// La sección "Lo que dice el Excel" que escribe cargar-clientes.py: una tabla Dato/Valor y otra de ventas por marca
export function leerExcel(cuerpo) {
  const datos = {}, marcas = []; let en = null;
  for (const l of (seccion(cuerpo, 'Lo que dice el Excel') ?? '').split('\n')) {
    if (!l.trim().startsWith('|')) { en = null; continue; }
    const c = l.trim().replace(/^\||\|$/g, '').split('|').map(x => x.trim());
    if (!en) en = c[0]; else if (/^:?-+:?$/.test(c[0])) continue;
    else if (en === 'Dato') datos[c[0]] = c[1] ?? ''; else if (en === 'Marca') marcas.push([c[0], c[1], c[2]]);
  }
  return { datos, marcas };
}

// ---------- Fechas ----------
export const dia = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const esFecha = f => /^\d{4}-\d{2}-\d{2}$/.test(f) && (d => !isNaN(d) && dia(d) === f)(new Date(f + 'T12:00:00'));
const nombreValido = s => s.replace(/[#|^[\]:/\\?*"<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 110).trim();

// ---------- Choques con otros que escriben en el brain ----------
// Cuando Claude cambia una nota en Drive, crea otra igual y tira la vieja. Mientras están las dos, Windows llama "X (1)" a una de ellas.
export const pareja = nombre => / \(1\)$/.test(nombre) ? nombre.slice(0, -4) : nombre + ' (1)';
// Cambios del programa que están en la Bitácora y ya no están en el Historial de su ficha: alguien la ha guardado encima.
export function cuentaCambio(pide, f, suma = 1) {   // pide: ficha → fecha → cuántos cambios tiene que tener su Historial
  if (f.campos.fuente !== FUENTE || f.campos.accion === 'crear') return;
  const n = f.campos.ficha_id || enlace(f.campos.ficha), fechas = pide.get(n) ?? new Map(); pide.set(n, fechas);
  fechas.set(f.campos.fecha, (fechas.get(f.campos.fecha) ?? 0) + suma);
}
export function perdidosDe(f, pide) {   // sus cambios, por su ID; los de antes de tenerlo, por su nombre
  const fechas = new Map(); for (const k of new Set([f.campos.id, f.nombre])) for (const [d, n] of (k && pide.get(k)) || []) fechas.set(d, (fechas.get(d) ?? 0) + n);
  const lineas = (seccion(f.cuerpo, 'Historial') ?? '').split('\n').filter(l => l.includes(`Fuente: ${FUENTE}`) && !l.includes(': ficha creada'));
  return [...fechas].filter(([fecha, n]) => lineas.filter(l => l.startsWith(`- ${fecha}: `)).length < n).map(x => x[0]);
}
export function perdidos(fichas) {
  const pide = new Map(); for (const f of fichas) if (f.tipo === 'cambio') cuentaCambio(pide, f);
  return fichas.flatMap(f => f.tipo === 'tarea' ? perdidosDe(f, pide).map(fecha => ({ ficha: f, fecha })) : []);
}

// ---------- El brain ----------
export function fichaDe(ruta, { texto, version }) {
  const { campos, cuerpo } = leerNota(texto);
  return campos.tipo ? { ruta, version, nombre: ruta.split('/').pop().replace(/\.md$/, ''), tipo: campos.tipo, campos, cuerpo } : null;
}
// almacen: listar() → [ruta], leer(ruta) → {texto, version}, crear(ruta, texto), escribir(ruta, texto, version), quitar(ruta).
// Si además tiene todas() → [{ ruta, texto, version }], se usa para leer el brain entero de una vez.
export class Brain {
  constructor(almacen, ahora = () => new Date()) { this.a = almacen; this.ahora = ahora; }
  hoy() { return dia(this.ahora()); }

  async todo() {
    const fichas = [];
    const notas = this.a.todas ? await this.a.todas() : (await this.a.listar()).map(ruta => ({ ruta }));
    for (const { ruta, ...n } of notas) {
      const f = fichaDe(ruta, this.a.todas ? n : await this.a.leer(ruta)); if (f) fichas.push(f);
    }
    return { fichas, hoy: this.hoy() };
  }

  async persona(quien) {
    if (!quien || /[/\\]/.test(quien)) no('Falta decir quién eres.');
    const { texto } = await this.a.leer(`${CARPETAS.persona}/${quien}.md`).catch(() => no('No encuentro tu ficha en el Equipo.'));
    if (leerNota(texto).campos.estado !== 'activa') no('Tu ficha del Equipo no está activa.');
    return quien;
  }
  async crearLibre(carpeta, nombre, texto) {
    nombre = nombreValido(nombre) || no('Falta el nombre de la ficha.');
    for (let i = 1; i < 200; i++) {
      const n = i === 1 ? nombre : `${nombre} (${i})`;
      try { await this.a.crear(`${carpeta}/${n}.md`, texto); return n; } catch (e) { if (e.codigo !== 'existe') throw e; }
    }
    no('Hay demasiadas fichas con ese nombre.');
  }
  async desdePlantilla(plantilla, campos, fichaId) {
    const { texto } = await this.a.leer(`${PLANTILLAS}/${plantilla}.md`).catch(() => no(`No encuentro la plantilla ${plantilla}.`));
    const hay = leerNota(texto).campos, ids = {};   // los brains que aún no llevan ID no tienen esos campos en sus plantillas
    if ('id' in hay) ids.id = crypto.randomUUID();
    for (const [k, v] of Object.entries(campos)) if (k + '_id' in hay) {   // junto a cada enlace, el ID de su ficha. Si no se sabe, lo completa después el programa del PC
      const suyos = [v ?? []].flat().map(x => this.a.idDe?.(enlace(x)) ?? ''); ids[k + '_id'] = Array.isArray(v) ? (suyos.some(Boolean) ? suyos.map(x => x || 'falta') : []) : suyos[0] ?? '';
    }
    if (fichaId && 'ficha_id' in hay) ids.ficha_id = fichaId;
    return cambiarCampos(texto, { ...ids, ...campos });
  }
  async bitacora({ quien, fichaId = '', ficha, accion, campo = '', antes = '', despues = '', detalle }) {
    let t = await this.desdePlantilla('Cambio', { fecha: this.hoy(), quien: `[[${quien}]]`, ficha: `[[${ficha}]]`, accion, campo, antes, despues, fuente: FUENTE }, fichaId);
    t = trasTitulo(t, 'Qué cambia', detalle);
    return `${CARPETAS.cambio}/${await this.crearLibre(CARPETAS.cambio, `${this.hoy()} ${quien} - ${ficha}`, t)}.md`;
  }

  // Cambia una tarea. Primero la bitácora y después la ficha: así nunca hay un cambio sin apuntar.
  async cambiarTarea({ ruta, version, quien, deOtro }, preparar) {
    await this.persona(quien);
    if (!String(ruta).startsWith(CARPETAS.tarea + '/') || ruta.includes('..')) no('Esa nota no es una tarea.');
    const nota = await this.a.leer(ruta);
    if (nota.version !== version) no('Alguien ha cambiado esta tarea mientras la mirabas. Ya tienes delante la versión nueva: revísala y vuelve a intentarlo.', 'cambiada');
    const otra = `${CARPETAS.tarea}/${pareja(ruta.split('/').pop().replace(/\.md$/, ''))}.md`;
    if (await this.a.leer(otra).then(() => true, () => false)) no('Hay dos copias de esta tarea: puede que Claude la esté cambiando ahora. Espera un par de minutos. Si sigue igual, avisa a Jaime.', 'dos-copias');
    const { campos } = leerNota(nota.texto), nombre = ruta.split('/').pop().replace(/\.md$/, ''), lleva = this.a.nombreDe?.(campos.responsable_id) ?? enlace(campos.responsable);
    if (campos.tipo !== 'tarea') no('Esa nota no es una tarea.');
    if (campos.auditoria) no('Esta tarea es de la auditoría: se cierra sola cuando se corrige.');
    if (lleva && lleva !== quien && !deOtro) no('Esta tarea la lleva otra persona. Confirma que está de acuerdo.', 'de-otro');
    const { cambios, linea, bitacora } = preparar(campos);
    const texto = anotarHistorial(cambiarCampos(nota.texto, cambios), `- ${this.hoy()}: ${linea} Quién: [[${quien}]]. Fuente: ${FUENTE}.`);
    const apunte = await this.bitacora({ quien, ficha: nombre, fichaId: campos.id, ...bitacora });
    try { await this.a.escribir(ruta, texto, version); } catch (e) { await this.a.quitar(apunte).catch(() => {}); throw e; }
    return { ficha: nombre, apunte };
  }
  hecha({ resultado = '', ...d }) {
    return this.cambiarTarea(d, c => {
      if (c.estado !== 'pendiente') no(`Esta tarea ya está ${c.estado}.`);
      resultado = resultado.replace(/\s+/g, ' ').trim();
      if (c.clase === 'decidir' && !resultado) no('Es una decisión: escribe qué se ha decidido.');
      const r = resultado || c.resultado || '';
      return {
        cambios: { estado: 'hecha', resultado: r, fecha_hecha: this.hoy() },
        linea: `estado (pendiente → hecha).${r ? ` Resultado: ${r.replace(/[.\s]+$/, '')}.` : ''}`,
        bitacora: { accion: 'cerrar', campo: 'estado', antes: 'pendiente', despues: 'hecha',
          detalle: `Se marca como hecha.\n- resultado: ${c.resultado || 'vacío'} → ${r || 'vacío'}\n- fecha_hecha: ${c.fecha_hecha || 'vacía'} → ${this.hoy()}` },
      };
    });
  }
  reabrir(d) {
    return this.cambiarTarea(d, c => {
      if (c.estado !== 'hecha') no('Esta tarea no está hecha.');
      return {
        cambios: { estado: 'pendiente', resultado: '', fecha_hecha: '' }, linea: 'estado (hecha → pendiente).',
        bitacora: { accion: 'cambiar', campo: 'estado', antes: 'hecha', despues: 'pendiente',
          detalle: `Vuelve a estar pendiente.\n- resultado: ${c.resultado || 'vacío'} → vacío\n- fecha_hecha: ${c.fecha_hecha || 'vacía'} → vacía` },
      };
    });
  }
  mover({ fecha, ...d }) {
    return this.cambiarTarea(d, c => {
      if (c.estado !== 'pendiente') no(`Esta tarea ya está ${c.estado}.`);
      if (!esFecha(fecha)) no('La fecha no es válida.');
      if (fecha === c.fecha_limite) no('Es la misma fecha que ya tenía.');
      return {
        cambios: { fecha_limite: fecha }, linea: `fecha_limite (${c.fecha_limite || 'vacía'} → ${fecha}).`,
        bitacora: { accion: 'cambiar', campo: 'fecha_limite', antes: c.fecha_limite || '', despues: fecha, detalle: 'Se cambia la fecha de la tarea.' },
      };
    });
  }

  tejado({ a, ...d }) {
    return this.cambiarTarea(d, c => {
      if (c.estado !== 'pendiente') no(`Esta tarea ya está ${c.estado}.`);
      if (!Object.hasOwn(TEJADOS, a) || a === c.tejado) no('Di en qué tejado está ahora.');
      return {
        cambios: { tejado: a }, linea: `tejado (${c.tejado || 'vacío'} → ${a}).`,
        bitacora: { accion: 'cambiar', campo: 'tejado', antes: c.tejado || '', despues: a, detalle: 'Cambia quién tiene que mover ficha.' },
      };
    });
  }

  async existe(carpeta, n) { return !!n && !/[/\\]/.test(n) && this.a.leer(`${carpeta}/${n}.md`).then(() => true, () => false); }
  async revisaTarea(t) {
    if (!(t.que = String(t.que ?? '').replace(/\s+/g, ' ').trim()) || !nombreValido(t.que)) no('Falta decir qué hay que hacer.');
    if (!esFecha(t.fecha)) no(`Falta la fecha de "${t.que}".`);
    if (!PRIORIDADES.includes(t.prioridad)) no(`Falta la prioridad de "${t.que}".`);
    if (t.responsable === 'Jaime' || !await this.existe(CARPETAS.persona, t.responsable)) no(`Falta quién hace "${t.que}".`);
    if (t.tejado && !Object.hasOwn(TEJADOS, t.tejado)) no('Di en qué tejado está.');
  }
  async crearFicha(quien, carpeta, nombre, texto, que) {
    const n = await this.crearLibre(carpeta, nombre, anotarHistorial(texto, `- ${this.hoy()}: ficha creada. Quién: [[${quien}]]. Fuente: ${FUENTE}.`));
    await this.bitacora({ quien, ficha: n, fichaId: leerNota(texto).campos.id, accion: 'crear', detalle: `Se crea ${que}.` });
    return n;
  }
  async textoTarea(t, cliente, origen, fuente) {
    const x = await this.desdePlantilla('Tarea', { estado: 'pendiente', clase: 'hacer', responsable: `[[${t.responsable}]]`, fecha_limite: t.fecha, prioridad: t.prioridad, cliente: `[[${cliente}]]`, origen, fuente, ...(t.tejado && { tejado: t.tejado }) });
    return trasTitulo(x, 'Qué hay que hacer', t.que + (t.porque ? `\n\nPor qué: ${String(t.porque).replace(/\s+/g, ' ').trim()}` : ''));
  }
  nombreTarea(t, cliente) { return `${nombreValido(t.que).slice(0, 70).trim()} - ${cliente}`; }
  async nueva({ quien, cliente, ...t }) {
    await this.persona(quien);
    if (!await this.existe(CARPETAS.cliente, cliente)) no('Elige un cliente.');
    await this.revisaTarea(t);
    return { ficha: await this.crearFicha(quien, CARPETAS.tarea, this.nombreTarea(t, cliente), await this.textoTarea(t, cliente, '', FUENTE), 'la tarea') };
  }

  async contacto({ quien, cliente, fecha, formato, hablo, hablado = '', tareas = [] }) {
    await this.persona(quien);
    const existe = (c, n) => this.existe(c, n);
    if (!await existe(CARPETAS.cliente, cliente)) no('Elige un cliente.');
    if (!esFecha(fecha)) no('Falta la fecha del contacto.');
    if (fecha > this.hoy()) no('La fecha del contacto no puede ser de un día que aún no ha llegado.');
    if (!FORMATOS.includes(formato)) no('Di si fue una visita, una llamada…');
    if (hablo === 'Jaime' || !(await existe(CARPETAS.persona, hablo) || await existe(CARPETAS.agente, hablo))) no('Di quién habló con el cliente.');
    if (!(hablado = hablado.trim())) no('Escribe qué se habló.');
    for (const t of tareas) await this.revisaTarea(t);
    const hechas = [], crear = async (...x) => { const n = await this.crearFicha(quien, ...x); hechas.push(n); return n; };
    try {
      let c = await this.desdePlantilla('Conversación', { fecha, con_quien: `[[${cliente}]]`, quien: [`[[${hablo}]]`], formato, temas: [], procesada: 'sí', fuente: `${formato}, apuntada en el ${FUENTE}` });
      c = trasTitulo(c, 'Resumen', hablado.replace(/\r/g, '').replace(/^#/gm, '\\#'));
      c = trasTitulo(c, 'Qué se prometió', tareas.length ? tareas.map(t => `- ${t.que}`).join('\n') : 'Nada.');
      const origen = await crear(CARPETAS.conversación, `${fecha} ${cliente} - ${formato}`, c, 'la conversación');
      for (const t of tareas) await crear(CARPETAS.tarea, this.nombreTarea(t, cliente), await this.textoTarea(t, cliente, `[[${origen}]]`, `[[${origen}]]`), 'la tarea');
    } catch (e) {
      if (hechas.length) no(`Se ha quedado a medias. Está apuntado: ${hechas.join('; ')}. Falta el resto: ${e.message}`, 'a-medias');
      throw e;
    }
    return { fichas: hechas };
  }
}
