// Arranca la app en el móvil: entra con Google, lee el brain de Drive y enseña las mismas pantallas que el programa del ordenador.
import { Brain } from './nucleo.js?v=a8f47d514c';
import { almacenDeDrive } from './drive.js?v=a8f47d514c';
import { CLIENTE, CARPETA } from './config.js?v=a8f47d514c';
import { corta, entra, vuelta, llave, queda, olvida, yaEntro, correo, sal } from './entrada.js?v=a8f47d514c';

const $ = s => document.querySelector(s), main = $('#main'), UN_MINUTO = 60000;
const el = (tipo, texto, clase) => Object.assign(document.createElement(tipo), { textContent: texto, className: clase ?? '' });
function puerta(mal) {
  document.body.classList.add('puerta');
  const s = el('section', ''), b = el('button', 'Entrar con Google', 'si');
  b.onclick = () => entra(CLIENTE);
  s.append(el('h1', 'PPA CRM'), el('p', 'Entra con la cuenta de Google que tiene la carpeta del brain.'), b);
  if (mal) { const p = el('p', mal, 'mal'); p.setAttribute('role', 'alert'); s.append(p); }
  main.replaceChildren(s);
}
// Lo que no se ha podido guardar se queda a la vista, para no perder lo escrito
function perdido(p, mensaje) {
  const d = p.datos, a = el('div', ''), b = el('button', 'Cerrar'); a.id = 'perdido'; a.setAttribute('role', 'alert');
  a.append(el('strong', `No se ha guardado. ${mensaje}`)); const t = [d.hablado, d.resultado, d.que, ...(d.tareas ?? []).map(x => x.que)].filter(Boolean).join('\n');
  if (t) a.append(el('p', t)); b.onclick = () => a.remove(); a.append(b); main.before(a);
}

async function arranca() {
  if (top !== self) return main.replaceChildren(el('p', 'Abre la app en su propia página.', 'vacio'));
  if (CARPETA.toLowerCase() === 'brain_ppa') return puerta('Esta versión está en pruebas y no abre el brain de verdad.');
  if (!CLIENTE) return main.replaceChildren(el('p', 'Falta dar de alta la app en Google. Los pasos están en LEEME.', 'vacio'));
  const v = vuelta();
  // Un permiso a punto de caducar no vale: si Google no lo ha renovado solo, hay que pulsar el botón (y no dar vueltas)
  if (v.mal || v.callado || queda() < 2 * UN_MINUTO) { olvida(); return v.mal || v.callado || !yaEntro() ? puerta(v.mal) : entra(CLIENTE, true); }

  let rechazos = 0, primera = true;
  const almacen = almacenDeDrive({ carpeta: CARPETA, llave,
    caduca: () => { olvida(); rechazos++; },
    avance: (n, de) => { const p = primera && main.querySelector('.vacio'); if (p) p.textContent = `Leyendo el brain… ${n} de ${de}`; } });
  const brain = new Brain(almacen); let cola = Promise.resolve();
  const renueva = pendiente => { corta.pon('pendiente', pendiente ? { ...pendiente, cuando: Date.now() } : null); return entra(CLIENTE, true); };

  window.PPA_MOVIL = async (accion, datos) => {
    if (accion === 'brain') {
      if (queda() < UN_MINUTO) { if (rechazos) { puerta('Google ya no acepta la entrada. Vuelve a entrar.'); return new Promise(() => {}); } return renueva(); }
      const d = await brain.todo(); primera = false; return { ...d, carpeta: CARPETA, ids: !await almacen.faltanIds(d.fichas) };
    }
    if (accion === 'ids') {
      if (queda() < 15 * UN_MINUTO) return renueva({ accion, datos });
      const pon = t => { const b = $('#f-ids .si') ?? main.querySelector('.vacio'); if (b) b.textContent = t; }, luz = await navigator.wakeLock?.request('screen').catch(() => null);   // que no se apague la pantalla a medias
      const turno = cola.then(async () => { await brain.persona(datos.quien); return almacen.ponerIds({ quien: datos.quien, hoy: brain.hoy(), avance: (q, n, de) => pon(`${q}… ${n} de ${de}`) }); }).finally(() => luz?.release()); cola = turno.catch(() => {}); return turno;
    }
    if (!['hecha', 'reabrir', 'mover', 'tejado', 'nueva', 'contacto'].includes(accion)) throw Error('No se puede.');
    if (queda() < 2 * UN_MINUTO) return renueva({ accion, datos });   // aún no se ha enviado nada: se guarda al volver
    const turno = cola.then(() => brain[accion](datos)); cola = turno.catch(() => {}); return turno;   // los cambios, de uno en uno
  };

  const p = corta.lee('pendiente'); corta.pon('pendiente', null); let dicho = '';
  try {
    if (!yaEntro()) correo((await (await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers: { Authorization: `Bearer ${llave()}` } })).json()).user?.emailAddress ?? '');
    if (p && Date.now() - p.cuando < 15 * UN_MINUTO) { await brain.todo(); try { await window.PPA_MOVIL(p.accion, p.datos); dicho = 'Guardado.'; } catch (e) { perdido(p, e.message); } }
    else if (p) perdido(p, 'Ha pasado demasiado tiempo.');
  } catch { /* sin conexión: lo dirá la pantalla al leer */ if (p) perdido(p, 'No hay conexión.'); }
  document.body.classList.remove('puerta');
  await import('./app.js?v=a8f47d514c');
  if (dicho) { $('#dicho').textContent = dicho; setTimeout(() => { if ($('#dicho').textContent === dicho) $('#dicho').textContent = ''; }, 9000); }
  const b = el('button', 'Salir de esta cuenta'); b.id = 'salir'; b.onclick = () => { sal(); location.replace(location.pathname); }; $('#pie').after(b);
}
arranca();
