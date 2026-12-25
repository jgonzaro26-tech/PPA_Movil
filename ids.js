// Todo lleva un ID que no cambia nunca, y las fichas se relacionan por ID: junto a cada enlace (cliente) va el ID de su ficha (cliente_id).
// El nombre del enlace es para leerlo y pulsarlo en Obsidian. Si una ficha cambia de nombre, el nombre se corrige a partir del ID.
// Vale igual para brain_ppa_desarrollo y brain_ppa. Se puede repetir: no toca lo que ya está. Si algo no es como se espera, para antes de escribir nada.
// Aquí está lo que decide qué cambia. Lo usan igual el PC (poner-id.mjs) y el móvil (movil/drive.js), que son los que leen y escriben.
import { Aviso, PLANTILLAS, leerNota, enlace, cambiarCampos } from './nucleo.js?v=a8f47d514c';

export const MODELO = 'Sistema/Modelo de datos.md', HERR = 'Sistema/Herramientas/';
export const conId = modelo => /^\| `id` \|/m.test(modelo);
export const nombreDe = r => r.split('/').pop().replace(/\.md$/, ''), lista = v => [v ?? []].flat().filter(x => x !== '');
// Sale de la ruta y del texto: si dos ordenadores se lo ponen a la misma nota a la vez, ponen el mismo
export const idDeHuella = h => {
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

// Qué campos son enlaces en cada tipo de ficha, según el modelo: { tarea: { cliente: 'enlace', ... } }
export function enlacesDelModelo(texto) {
  const tipos = {};
  for (const b of (texto.replace(/\r/g, '').split(/^## Fichas\s*$/m)[1] ?? '').split(/^## /m)[0].split(/^### /m).slice(1)) {
    const tipo = /^\| `tipo` \|.*\| ([^|]+) \|\s*$/m.exec(b)?.[1].trim(); if (!tipo) continue;
    tipos[tipo] = Object.fromEntries([...b.matchAll(/^\| `(\w+)` \|.*\| (enlaces?) \| [^|]* \|\s*$/gm)].map(m => [m[1], m[2]]));
  }
  return tipos;
}
// Lo que hay que cambiar en los campos de una nota para que lleve su ID y los de sus relaciones
export function faltan(ruta, texto, campos, enlaces, ind) {
  const c = {}; if (!campos.id) c.id = ind.nuevo(ruta, texto);
  for (const [k, tipo] of Object.entries(enlaces ?? {})) {
    if (!(k in campos)) continue;
    const kId = k + '_id', noms = lista(campos[k]).map(enlace), tiene = lista(campos[kId]), alinea = tiene.length === noms.length; let cambia = false;
    const ids = noms.map((n, i) => {
      const suyo = ind.id(n), id = alinea ? tiene[i] : '';
      if (suyo) return tipo === 'enlace' && id ? id : suyo;   // si no coinciden, no se adivina: sale en "Fichas por revisar"
      if (id && ind.nombre(id)) { noms[i] = ind.nombre(id); cambia = true; } return id;
    });
    if (cambia) c[k] = tipo === 'enlace' ? `[[${noms[0]}]]` : noms.map(n => `[[${n}]]`);
    const v = tipo === 'enlace' ? ids[0] ?? '' : ids.every(x => !x) ? [] : ids.map(x => x || 'falta');
    if (JSON.stringify(v) !== JSON.stringify(campos[kId] ?? null)) c[kId] = v;
  }
  return Object.keys(c).length ? c : null;
}
// Escribe los cambios. Si el campo no está, lo añade detrás del suyo
export function aplicaCampos(texto, cambios) {
  const eol = texto.includes('\r\n') ? '\r\n' : '\n';
  if (!/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/.test(texto)) { const bom = texto.startsWith('\uFEFF') ? '\uFEFF' : ''; return `${bom}---${eol}id: ${cambios.id}${eol}---${eol}${texto.slice(bom.length)}`; }
  const l = texto.split(/\r?\n/), fin = l.findIndex((x, i) => i && /^---\s*$/.test(x)); let cab = l.slice(1, fin);
  for (const k of Object.keys(cambios)) {
    if (cab.some(x => x.startsWith(k + ':'))) continue;
    let i = k === 'id' ? cab.findIndex(x => /^tipo:/.test(x)) : cab.findIndex(x => x.startsWith(k.slice(0, -3) + ':'));
    if (i >= 0) { i++; while (i < cab.length && /^\s*-\s|^\s+\S/.test(cab[i])) i++; } else i = 0;
    cab.splice(i, 0, k + ':');
  }
  return cambiarCampos([l[0], ...cab, ...l.slice(fin)].join(eol), cambios);
}

const REGLAS = `14. Todo lleva un \`id\` único que no cambia nunca: cada ficha, cada cambio de la Bitácora y cada nota. Lo pone un programa, nunca a mano, y no se copia a otra ficha.
15. Las fichas se relacionan por su \`id\`. Junto a cada enlace va el ID de esa ficha, en el campo que acaba en \`_id\`: \`cliente\` y \`cliente_id\`. Manda el ID; el nombre es para leerlo y pulsarlo. Si una ficha cambia de nombre, el programa corrige los nombres a partir del ID. Si nombre e ID son de dos fichas distintas, no se adivina: lo mira una persona.
16. Poner un ID que falta o corregir el nombre de un enlace no se apunta en el Historial.`;
const CLAUDE = `- **ID:** todo lleva un \`id\` único que no cambia nunca, y las fichas se relacionan por ID. Junto a cada enlace va el ID de esa ficha, en el campo que acaba en \`_id\` (\`cliente\` y \`cliente_id\`). No te inventes ningún ID, no lo cambies y no lo copies de otra ficha.
- Al crear una ficha, deja \`id\` vacío: lo pone el programa. Los campos que acaban en \`_id\`, cópialos del \`id\` de la ficha enlazada; si aún no lo tiene, déjalos vacíos.
- Si cambias un enlace, cambia a la vez su \`_id\`. Para saber de quién es algo, mira el \`_id\`; el nombre solo si está vacío.
- Si para cambiar una ficha tienes que crear un archivo nuevo, conserva su \`id\`: es la misma ficha.`;
const FILA = (campo, que, tipo = 'texto') => `| \`${campo}\` | ${que} | ${tipo} | libre |`;
// [ya está hecho si aparece esto, [busca, pon]...]. Cada "busca" tiene que aparecer
const CAMBIOS = {
  [MODELO]: hoy => [/^\| `id` \|/m,
    [/^\| `(\w+)` \|.*\| (enlaces?) \| [^|]* \|$/gm, (f, c, t) => `${f}\n${FILA(c + '_id', t === 'enlace' ? `El \`id\` de la ficha de \`${c}\`` : `Los \`id\` de las fichas de \`${c}\`, en el mismo orden`, t === 'enlace' ? 'texto' : 'lista')}`],
    [/^(\| `tipo` \|.*\|)$/gm, `$1\n${FILA('id', 'Número único. Lo pone el programa y no cambia nunca')}`],
    [/^(13\. En los nombres de nota .*)$/m, (_, a) => `${a}\n${REGLAS}`],
    [/^(## Registro de cambios\n\n(?:\|.*\n)*\|.*\|)$/m, (_, a) => `${a}\n| 0.3 | ${hoy} | Todo lleva \`id\`, único y fijo, y las relaciones van por ID: junto a cada enlace, su campo \`_id\`. Decidido por Jaime. |`]],
  'CLAUDE.md': () => [/^- \*\*ID:\*\*/m, [/^(## Modelo de datos\n)/m, (_, a) => `${a}${CLAUDE}\n`]],
  [HERR + 'comprobar-vault.mjs']: () => [/idsVistos/,
    [/const COMUNES = \["tipo", "fuente"\];/, 'const COMUNES = ["tipo", "id", "fuente"];\nconst idsVistos = new Map();\nconst idDeNota = new Map();\nconst relaciones = [];'],
    [/^(for \(const a of archivos\.filter\(\(x\) => x\.endsWith\("\.md"\)\)\) \{\n {2}const r = rel\(a\);\n {2}const texto = readFileSync\(a, "utf8"\);)$/m, (_, a) => `${a}
  const suId = r.startsWith(PLANTILLAS) ? "" : (texto.match(/^\\uFEFF?---\\r?\\n(?:(?!---).*\\r?\\n)*?id: *(\\S+)/) || [])[1];
  if (suId) {
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(suId)) error(r, \`"id": "\${suId}" no es un ID válido\`);
    else if (idsVistos.has(suId)) error(r, \`ID repetido: es el mismo que el de \${idsVistos.get(suId)}\`);
    idsVistos.set(suId, r);
    idDeNota.set(basename(a, ".md"), suId);
  } else if (!r.startsWith(PLANTILLAS)) avisos.push(\`\${r}: le falta el ID. Se lo pone el programa de PPA al abrirlo\`);`],
    [/^( {2}comprobarCampos\(r, ficha, datos, \{ valores: true \}\);)$/m, (_, a) => `${a}
  for (const k of ficha.orden) if (["enlace", "enlaces"].includes(ficha.campos[k].tipo)) relaciones.push([r, k, [datos[k] ?? []].flat(), [datos[k + "_id"] ?? []].flat()]);`],
    [/^(if \(SALIDA_JSON\) \{)$/m, (_, a) => `// Cada relación, por su ID: el nombre del enlace y el ID tienen que ser de la misma ficha
for (const [r, k, enlaces, ids] of relaciones) enlaces.forEach((e, i) => {
  const suyo = idDeNota.get(destino(e.slice(2, -2)).clave);
  if (!ids[i] || ids[i] === "falta") { if (suyo) avisos.push(\`\${r}: falta el ID de "\${k}". Se lo pone el programa de PPA al abrirlo\`); }
  else if (!idsVistos.has(ids[i])) error(r, \`"\${k}_id": no hay ninguna ficha con ese ID\`);
  else if (suyo !== ids[i]) error(r, \`"\${k}" dice \${e}, pero su ID es de \${idsVistos.get(ids[i])}\`);
});

${a}`]],
  [HERR + 'auditar-brain.mjs']: () => [/randomUUID/,
    [/^(import \{ readFileSync, .* \} from "node:fs";)$/m, '$1\nimport { randomUUID } from "node:crypto";'],
    [/^function ponerCampos\(texto, cambios\) \{$/m, (a) => `${a}\n  cambios = { ...Object.fromEntries(Object.keys(cambios).map((k) => [\`\${k}_id\`, ""])), ...cambios }; // si cambia un enlace, su ID viejo ya no vale: el programa pone el nuevo`],
    [/tipo: "tarea", estado: "pendiente",/, 'tipo: "tarea", id: randomUUID(), estado: "pendiente",'],
    [/^const propsNota = \{ tipo: "informe",/m, () => `const rutaNota = join(raiz, modelo.informe.carpeta, \`\${NOMBRE_NOTA}.md\`);\nconst idNota = existsSync(rutaNota) && readFileSync(rutaNota, "utf8").match(/^id: (\\S+)/m)?.[1];\nconst propsNota = { tipo: "informe", id: idNota || randomUUID(),`]],
  [HERR + 'cargar-clientes.py']: () => [/uuid4/,
    [/^import argparse, .*$/m, a => `${a}\nimport uuid`],
    [/^CAMPOS = \["tipo", /m, 'CAMPOS = ["tipo", "id", '],
    [/"agente", "marcas", "ventas_anterior", "ventas_actual",\n( +)"responsable", "revisar", "fuente"\]/, '"agente", "agente_id", "marcas", "marcas_id", "ventas_anterior", "ventas_actual",\n$1"responsable", "responsable_id", "revisar", "fuente"]'],
    [/^LISTAS = \{"emails", "marcas"\}$/m, 'LISTAS = {"emails", "marcas", "marcas_id"}'],
    [/^( {12})fm\["tipo"\] = "cliente"\n/m, (a, s) => `${a}${s}fm["id"] = str(uuid.uuid4())\n`],
    [/^( {8})escribir\.append\(\(nombre, escribir_fm\(fm\) \+ cuerpo\)\)$/m, (a, s) => `${s}relacionar(fm, ids)\n${a}`],
    [/^( {4})base_cuerpo = plantilla_cuerpo\(raiz\)$/m, (a, s) => `${s}ids = ids_del_brain(raiz)\n${a}`],
    [/^# ---------- Excel ----------$/m, a => `# Las fichas se relacionan por ID: agente_id y marcas_id son los de las fichas que dicen agente y marcas
def ids_del_brain(raiz):
    ids = {}
    for c in ("02 Negocio/Agentes", "02 Negocio/Marcas"):
        carpeta = os.path.join(raiz, c)
        for n in os.listdir(carpeta) if os.path.isdir(carpeta) else []:
            r = leer_ficha(os.path.join(carpeta, n)) if n.endswith(".md") else None
            if r and r[0].get("id"):
                ids[n[:-3]] = r[0]["id"]
    return ids

def relacionar(fm, ids):
    fm["agente_id"] = ids.get((fm.get("agente") or "")[2:-2], "")
    m = [ids.get(x[2:-2], "") for x in fm.get("marcas") or []]
    fm["marcas_id"] = [x or "falta" for x in m] if any(m) else []


${a}`]],
};
export const HERRAMIENTAS = Object.keys(CAMBIOS).filter(r => !r.endsWith('.md'));
function parchea(ruta, texto, [hecho, ...pasos]) {
  const eol = texto.includes('\r\n'), t = eol ? texto.replace(/\r\n/g, '\n') : texto; if (hecho.test(t)) return null;
  let n = t;
  for (const [busca, pon] of pasos) { const antes = n; n = n.replace(busca, pon); if (n === antes) throw new Aviso('datos', `No se ha cambiado nada. ${ruta} no es como se esperaba. Avisa a Jaime.`); }
  return eol ? n.replace(/\n/g, '\r\n') : n;
}

export const libre = r => !r.includes('/') || /^(Sistema|00 Bandeja)\//.test(r);   // notas que no son fichas: llevan ID, pero no relaciones

// textos: ruta → texto de todas las notas, las plantillas y los programas del brain. nuevo(ruta, texto) → el ID para una nota que no lo tiene.
// Devuelve lo que hay que escribir, en orden, y no escribe nada.
export function planIds(todos, { hoy, nuevo }) {
  const alto = m => { throw new Aviso('datos', 'No se ha cambiado nada. ' + m); };
  const textos = new Map([...todos].filter(([r]) => r.endsWith('.md') && !r.startsWith(PLANTILLAS + '/')));
  const dobles = [...textos.keys()].filter(r => / \(1\)\.md$/.test(r) && textos.has(`${r.slice(0, -7)}.md`)); if (dobles.length) alto(`Hay dos copias de: ${dobles.map(nombreDe).join('; ')}. Deja solo la buena y vuelve a intentarlo.`);
  const ids = new Map(), noms = new Map(), nombres = new Map();
  for (const [r, t] of textos) {
    const id = leerNota(t).campos.id || nuevo(r, t), n = nombreDe(r);
    if (noms.has(id)) alto(`Dos notas tienen el mismo ID: ${n} y ${noms.get(id)}.`); if (nombres.has(n)) alto(`Hay dos notas que se llaman ${n}: no se sabría a cuál va cada enlace.`);
    ids.set(n, id); noms.set(id, n); nombres.set(n, r);
  }
  const plan = new Map(), queda = r => plan.get(r) ?? todos.get(r);
  if (!textos.has(MODELO)) alto('Falta el modelo de datos.');
  for (const [r, que] of Object.entries(CAMBIOS)) { const t = todos.get(r) ?? alto(`Falta el archivo ${r}.`), n = parchea(r, t, que(hoy)); if (n) plan.set(r, n); }
  const deTipo = enlacesDelModelo(queda(MODELO)), ind = { id: n => ids.get(n), nombre: i => noms.get(i), nuevo }; let fichas = 0, relaciones = 0;
  for (const [r, t] of textos) {
    const { campos } = leerNota(t), c = faltan(r, t, campos, libre(r) ? null : deTipo[campos.tipo], ind); if (!c) continue;
    plan.set(r, aplicaCampos(queda(r), c)); if (!libre(r)) { fichas++; relaciones += Object.entries(c).filter(([k, v]) => k.endsWith('_id') && lista(v).length).length; }
  }
  for (const [r, t] of todos) {
    if (!r.startsWith(PLANTILLAS + '/') || !r.endsWith('.md')) continue;
    const { campos } = leerNota(t); if (!deTipo[campos.tipo]) alto(`La plantilla ${nombreDe(r)} no es como se esperaba.`);
    const c = {}; if (!('id' in campos)) c.id = ''; for (const [k, v] of Object.entries(deTipo[campos.tipo])) if (!(k + '_id' in campos)) c[k + '_id'] = v === 'enlace' ? '' : [];
    if (Object.keys(c).length) plan.set(r, aplicaCampos(t, c));
  }
  // Primero las fichas y lo último el modelo: si se corta a medias, se sabe que falta y se vuelve a pulsar
  const orden = r => r === MODELO ? 2 : libre(r) ? 1 : 0, cambios = [...plan].sort(([a], [b]) => orden(a) - orden(b)).map(([ruta, texto]) => ({ ruta, antes: todos.get(ruta), texto, orden: orden(ruta) }));
  // Un solo apunte en la Bitácora para todo
  const apunte = quien => cambiarCampos(queda(`${PLANTILLAS}/Cambio.md`) ?? alto('Falta la plantilla Cambio.'), { fecha: hoy, quien: `[[${quien}]]`, quien_id: ids.get(quien) ?? '', ficha: '[[Modelo de datos]]', ficha_id: ids.get('Modelo de datos'), accion: 'cambiar', campo: 'id', antes: '', despues: `${fichas} fichas con ID y ${relaciones} relaciones por ID`, fuente: 'programa de PPA, poner ID' })
    .replace(/^## Qué cambia[^\n]*\n[\s\S]*$/m, '## Qué cambia\nTodas las notas llevan su `id` y cada enlace, el ID de su ficha. También las plantillas, el modelo, las instrucciones y los programas. No se ha tocado nada más.\n');
  return { cambios, fichas, relaciones, apunte };
}
