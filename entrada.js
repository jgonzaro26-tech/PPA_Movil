// Entrar con Google. El permiso dura una hora, se guarda solo mientras la app está abierta y no pasa por ningún servidor nuestro.
const PERMISO = 'https://www.googleapis.com/auth/drive', ENTRAR = 'https://accounts.google.com/o/oauth2/v2/auth';
const corta = { lee: k => { try { return JSON.parse(sessionStorage.getItem('ppa-' + k)); } catch { return null; } }, pon: (k, v) => { try { v == null ? sessionStorage.removeItem('ppa-' + k) : sessionStorage.setItem('ppa-' + k, JSON.stringify(v)); } catch {} } };
const larga = { lee: k => { try { return JSON.parse(localStorage.getItem('ppa-' + k)); } catch { return null; } }, pon: (k, v) => { try { v == null ? localStorage.removeItem('ppa-' + k) : localStorage.setItem('ppa-' + k, JSON.stringify(v)); } catch {} } };
export { corta };

export const aqui = () => location.origin + location.pathname;
export const queda = () => { const l = corta.lee('llave'); return l ? l.hasta - Date.now() : 0; };
export const llave = () => queda() > 0 ? corta.lee('llave').valor : '';
export const olvida = () => corta.pon('llave', null);
export const yaEntro = () => !!larga.lee('entro');
export const correo = c => larga.pon('entro', { correo: c });
export const sal = () => { olvida(); corta.pon('pendiente', null); larga.pon('entro', null); };

// callado: sin preguntar nada, si Google recuerda a la persona. Si no puede, se vuelve con un error y se enseña el botón.
export function entra(cliente, callado) {
  const estado = [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, '0')).join('');
  larga.pon('viaje', { estado, vuelve: location.hash.slice(1), callado, cuando: Date.now() });
  const c = larga.lee('entro')?.correo;
  location.assign(`${ENTRAR}?${new URLSearchParams({ client_id: cliente, redirect_uri: aqui(), response_type: 'token', scope: PERMISO, state: estado, ...(callado ? { prompt: 'none' } : c ? {} : { prompt: 'select_account' }), ...(c && { login_hint: c }) })}`);
  return new Promise(() => {});
}

// Al volver de Google el permiso viene en la dirección: se guarda y se quita de la vista enseguida.
export function vuelta() {
  const d = new URLSearchParams(location.hash.slice(1)); if (!d.has('state')) return {};
  const v = larga.lee('viaje'); larga.pon('viaje', null);
  history.replaceState(null, '', aqui() + (v?.vuelve ? '#' + v.vuelve : ''));
  if (!v || v.estado !== d.get('state') || Date.now() - v.cuando > 15 * 60000) return { mal: 'La entrada no se ha completado. Vuelve a intentarlo.' };
  if (d.has('error')) return v.callado ? { callado: true } : { mal: d.get('error') === 'access_denied' ? 'Google no ha dado el permiso. Si tu correo no está en la lista de pruebas, pídeselo a Jaime.' : 'Google no ha dejado entrar. Vuelve a intentarlo.' };
  if (!(d.get('scope') ?? '').split(' ').includes(PERMISO)) return { mal: 'Falta el permiso de Google Drive. Entra otra vez y marca su casilla.' };
  const dura = +d.get('expires_in'); if (!d.get('access_token') || !(dura > 0)) return { mal: 'La entrada no se ha completado. Vuelve a intentarlo.' };
  corta.pon('llave', { valor: d.get('access_token'), hasta: Date.now() + dura * 1000 });
  return { dentro: true };
}
