// Lee y escribe las notas del brain directamente en Google Drive, con el permiso de la persona que ha entrado.
// Cumple lo mismo que la carpeta del ordenador (ver almacen en nucleo.js):
//  - cambia la nota que ya existe, sin crear otra copia;
//  - antes de guardar mira si alguien la ha cambiado;
//  - solo toca lo que hay dentro de la carpeta permitida.
import { Aviso, CARPETAS, PLANTILLAS } from './nucleo.js?v=3d54b3886a';

const API = 'https://www.googleapis.com/drive/v3/files', SUBIR = 'https://www.googleapis.com/upload/drive/v3/files';
const CARPETA = 'application/vnd.google-apps.folder', CAMPOS = 'id,name,parents,md5Checksum,createdTime,capabilities(canEdit)';
const cita = s => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const espera = ms => new Promise(ok => setTimeout(ok, ms));
const no = (mensaje, codigo = 'datos') => { throw new Aviso(codigo, mensaje); };

// Dos notas con el mismo nombre en Drive: a la segunda se la llama "X (1)", como hace Windows. Así el núcleo ve que hay dos.
export function ponRutas(archivos, carpeta) {
  const usados = new Set(archivos.map(a => a.name)), vistos = new Set(), rutas = new Map();
  for (const a of [...archivos].sort((x, y) => (x.createdTime + x.id).localeCompare(y.createdTime + y.id))) {
    let n = a.name;
    for (let i = 1; vistos.has(n) || (n !== a.name && usados.has(n)); i++) n = a.name.replace(/\.md$/, ` (${i}).md`);
    vistos.add(n); rutas.set(`${carpeta}/${n}`, a);
  }
  return rutas;
}

// llave() → el permiso de Google en vigor. caduca() → avisa de que Google ya no lo acepta.
export function almacenDeDrive({ carpeta, llave, caduca = () => {}, avance = () => {}, pide = (...x) => fetch(...x), pausa = 400 }) {
  const textos = new Map();          // id → { md5, texto }: solo en memoria, no se guarda nada en el móvil
  let sitios = null, indice = new Map();

  async function red(url, opciones = {}) {
    const lee = !opciones.method;
    for (let i = 0; ; i++) {
      let r;
      try { r = await pide(url, { ...opciones, cache: 'no-store', headers: { ...opciones.headers, Authorization: `Bearer ${llave()}` } }); }
      catch { if (lee && i < 2) { await espera(pausa * 2 ** i); continue; } throw new Aviso('red', 'No hay conexión con Google Drive.'); }
      if (r.ok) return r;
      if (r.status === 401) { caduca(); no('La entrada con Google ha caducado. Vuelve a entrar.', 'caducada'); }
      const motivo = await r.json().then(d => d.error?.errors?.[0]?.reason ?? '', () => ''), prisa = r.status === 429 || /ateLimitExceeded$/.test(motivo);
      if (lee && i < 4 && (prisa || r.status >= 500)) { await espera(pausa * 2 ** i); continue; }
      if (prisa) no('Google Drive pide ir más despacio. Espera un minuto y vuelve a intentarlo.', 'red');
      if (r.status === 403 && /accessNotConfigured/.test(motivo)) no('Falta activar Google Drive en el alta de la app. Avisa a Jaime.');
      if (r.status === 403) no('Google Drive no te deja cambiar esa nota. Pide permiso de editor.');
      if (r.status === 404) no('Esa nota ya no está en Google Drive.', 'cambiada');
      no('Google Drive no ha contestado bien. Vuelve a intentarlo.', 'red');
    }
  }
  async function busca(q) {
    const salen = []; let pagina = '';
    do {
      const d = await (await red(`${API}?${new URLSearchParams({ q: `${q} and trashed = false`, fields: `nextPageToken,files(${CAMPOS})`, pageSize: '1000', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', ...(pagina && { pageToken: pagina }) })}`)).json();
      salen.push(...d.files); pagina = d.nextPageToken;
    } while (pagina);
    return salen;
  }
  const soloUna = (l, nombre) => l.length > 1 ? no(`Hay dos carpetas "${nombre}" en Drive. Avisa a Jaime.`) : l[0];

  // ruta de carpeta ("01 En curso/Tareas") → id
  async function abre() {
    const raiz = soloUna(await busca(`name = ${cita(carpeta)} and mimeType = '${CARPETA}'`), carpeta) ?? no(`No encuentro la carpeta ${carpeta} en tu Google Drive. Pide que la compartan con tu correo de Google.`);
    if (raiz.name !== carpeta) no('Esa carpeta no es la de pruebas.');   // Drive no distingue mayúsculas
    const s = new Map(), arriba = await busca(`${cita(raiz.id)} in parents and mimeType = '${CARPETA}'`), quiere = [...Object.values(CARPETAS), PLANTILLAS];
    const padres = new Set(quiere.map(r => r.split('/')[0]));
    for (const p of padres) { const x = soloUna(arriba.filter(a => a.name === p), p); if (x) s.set(p, x.id); }
    if (!s.has('Sistema')) no(`En ${carpeta} falta la carpeta Sistema. No parece el brain.`);
    const dentro = await busca(`(${[...s.values()].map(id => `${cita(id)} in parents`).join(' or ')}) and mimeType = '${CARPETA}'`);
    for (const r of quiere) { const [p, h] = r.split('/'), x = soloUna(dentro.filter(a => a.name === h && a.parents.includes(s.get(p))), r); if (x) s.set(r, x.id); }
    s.editar = raiz.capabilities?.canEdit !== false;
    return sitios = s;
  }
  const abierto = async () => sitios ?? abre();

  async function texto(a) {
    const c = textos.get(a.id); if (c && c.md5 === a.md5Checksum) return c.texto;
    const t = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await (await red(`${API}/${encodeURIComponent(a.id)}?alt=media&supportsAllDrives=true`)).arrayBuffer());
    textos.set(a.id, { md5: a.md5Checksum, texto: t }); return t;
  }
  const nota = async a => ({ texto: await texto(a), version: a.md5Checksum });
  const corta = ruta => { const i = ruta.lastIndexOf('/'); return [ruta.slice(0, i), ruta.slice(i + 1)]; };
  // La nota tal como está ahora en Drive, sin fiarse de lo leído antes
  async function ahora(ruta) {
    const [c, n] = corta(ruta), id = (await abierto()).get(c); if (!id) return;
    const base = n.replace(/ \(\d+\)\.md$/, '.md'), nombres = [...new Set([n, base])];
    return ponRutas(await busca(`${cita(id)} in parents and (${nombres.map(x => `name = ${cita(x)}`).join(' or ')})`), c).get(ruta);
  }
  const falta = () => no('No existe.', 'no-existe');

  return {
    async todas() {
      const s = await abierto(), porId = new Map([...s].filter(([r]) => r.includes('/')).map(([r, id]) => [id, r])), grupos = new Map();
      for (const a of await busca(`(${[...porId.keys()].map(id => `${cita(id)} in parents`).join(' or ')}) and mimeType != '${CARPETA}'`)) {
        if (!a.name.endsWith('.md') || !a.md5Checksum) continue;
        const r = porId.get(a.parents[0]); grupos.has(r) ? grupos.get(r).push(a) : grupos.set(r, [a]);
      }
      const nuevo = new Map(); for (const [r, l] of grupos) for (const x of ponRutas(l, r)) nuevo.set(...x);
      const lista = [...nuevo], bajar = lista.filter(([, a]) => textos.get(a.id)?.md5 !== a.md5Checksum), total = bajar.length; let hechas = 0;
      const cola = bajar.values();
      await Promise.all(Array.from({ length: 12 }, async () => { for (const [, a] of cola) { await texto(a); avance(++hechas, total); } }));
      indice = nuevo; const hay = new Set(lista.map(([, a]) => a.id)); for (const id of textos.keys()) if (!hay.has(id)) textos.delete(id);
      return Promise.all(lista.filter(([r]) => !r.startsWith(PLANTILLAS + '/')).map(async ([ruta, a]) => ({ ruta, ...await nota(a) })));
    },
    async listar() { return (await this.todas()).map(n => n.ruta); },
    async leer(ruta) {
      const fresca = ruta.startsWith(CARPETAS.tarea + '/');   // las tareas se cambian: siempre como están ahora
      return nota((!fresca && indice.get(ruta)) || await ahora(ruta) || falta());
    },
    async crear(ruta, t) {
      const [c, n] = corta(ruta), s = await abierto();
      if (!s.editar) no('Solo tienes permiso para mirar esta carpeta.');
      if (!s.has(c)) {
        const [p, h] = c.split('/'); if (!s.has(p) || !Object.values(CARPETAS).includes(c)) no('Falta una carpeta del brain. Avisa a Jaime.');
        s.set(c, (await (await red(`${API}?supportsAllDrives=true&fields=id`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: h, mimeType: CARPETA, parents: [s.get(p)] }) })).json()).id);
      }
      if (await ahora(ruta)) throw new Aviso('existe', 'Ya existe.');
      const raya = 'ppa' + crypto.randomUUID();
      const cuerpo = `--${raya}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: n, parents: [s.get(c)], mimeType: 'text/markdown' })}\r\n--${raya}\r\ncontent-type: text/markdown; charset=UTF-8\r\n\r\n${t}\r\n--${raya}--`;
      let a;
      try { a = await (await red(`${SUBIR}?uploadType=multipart&supportsAllDrives=true&fields=${CAMPOS}`, { method: 'POST', headers: { 'content-type': `multipart/related; boundary=${raya}` }, body: cuerpo })).json(); }
      catch (e) { a = e.codigo === 'red' && await ahora(ruta).catch(() => null); if (!a || await texto(a) !== t) throw e; }   // se cortó la respuesta, pero llegó
      textos.set(a.id, { md5: a.md5Checksum, texto: t }); indice.set(ruta, a);
    },
    async escribir(ruta, t, version) {   // en el mismo archivo: así Drive no lo toma por otro
      const a = await ahora(ruta);
      if (!a || a.md5Checksum !== version) no('Alguien ha cambiado esta nota. No se ha guardado nada.', 'cambiada');
      if (a.capabilities?.canEdit === false) no('Solo tienes permiso para mirar esta nota.');
      let b;
      try { b = await (await red(`${SUBIR}/${encodeURIComponent(a.id)}?uploadType=media&supportsAllDrives=true&fields=${CAMPOS}`, { method: 'PATCH', headers: { 'content-type': 'text/markdown; charset=UTF-8' }, body: t })).json(); }
      catch (e) { b = e.codigo === 'red' && await ahora(ruta).catch(() => null); if (!b || await texto(b) !== t) throw e; }
      textos.set(b.id, { md5: b.md5Checksum, texto: t }); indice.set(ruta, b);
    },
    async quitar(ruta) {   // solo para un apunte recién creado que se ha quedado sin su cambio: a la papelera
      const a = await ahora(ruta) ?? falta();
      await red(`${API}/${encodeURIComponent(a.id)}?supportsAllDrives=true&fields=id`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
      textos.delete(a.id); indice.delete(ruta);
    },
  };
}
