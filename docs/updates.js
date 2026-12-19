'use strict';

const FolioUpdates = (() => {
  const CHECK_INTERVAL = 30 * 60 * 1000;

  async function start(save) {
    const element = id => document.getElementById(id);
    element('installedVersion').textContent = 'WEB · ' + FOLIO_RELEASE;
    const sw = navigator.serviceWorker;
    if (!sw || !window.isSecureContext) return;

    const notice = element('updateNotice');
    const now = element('updateNow');
    const later = element('updateLater');
    const status = element('updateStatus');
    let registration, target, busy = false, dismissed, timer;
    function message(text) {
      status.textContent = text ? FolioI18n.t(text) : '';
    }
    function show(worker, version) {
      if (busy || !worker || version === FOLIO_RELEASE || dismissed === version) return;
      target = worker;
      element('availableVersion').textContent = 'v' + version;
      message('');
      notice.hidden = false;
    }
    function ask(worker) {
      if (worker && worker.state !== 'redundant')
        worker.postMessage({ type: 'FOLIO_VERSION' });
    }
    function inspect() {
      ask(registration?.waiting || sw.controller);
    }
    function watch(worker) {
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && registration.active) ask(worker);
        if (worker.state === 'redundant' && worker === target && !busy) {
          notice.hidden = true;
          inspect();
        }
      });
    }
    sw.addEventListener('message', event => {
      if (event.data?.type !== 'FOLIO_VERSION' || !event.data.version) return;
      if (event.source === registration?.waiting ||
          (event.source === sw.controller && !registration?.waiting))
        show(event.source, event.data.version);
    });
    let activating = false;
    function reload() {
      clearTimeout(timer);
      location.reload();
    }
    sw.addEventListener('controllerchange', () => {
      if (activating && sw.controller === target) reload();
      else inspect();
    });
    later.onclick = () => {
      dismissed = element('availableVersion').textContent.slice(1);
      notice.hidden = true;
    };
    function fail(text) {
      clearTimeout(timer);
      activating = busy = false;
      now.disabled = later.disabled = false;
      document.body.inert = false;
      message(text);
    }
    now.onclick = async () => {
      if (busy || !target) return;
      busy = true;
      now.disabled = later.disabled = true;
      message('Guardando y actualizando…');
      // Block edits only while saving and handing control to the new worker.
      document.body.inert = true;
      try {
        await save();
      } catch {
        fail('No se pudo guardar. Exporta una copia antes de actualizar.');
        return;
      }
      if (sw.controller === target) return reload();
      const failed = () => fail('No se pudo activar la actualización. Vuelve a intentarlo.');
      if (registration.waiting !== target) {
        failed();
        inspect();
        return;
      }
      activating = true;
      timer = setTimeout(failed, 15000);
      try {
        target.postMessage({ type: 'FOLIO_ACTIVATE' });
      } catch { failed(); }
    };
    try {
      registration = await sw.register('./sw.js', { updateViaCache: 'none' });
      registration.addEventListener('updatefound', () => watch(registration.installing));
      watch(registration.installing);
      inspect();
    } catch (error) {
      console.warn('Modo sin conexión no disponible:', error);
      return;
    }
    let checking = false;
    async function check() {
      if (checking || busy || document.hidden || !navigator.onLine) return;
      checking = true;
      try {
        await registration.update();
        inspect();
      } catch (error) {
        console.warn('Folio: update check', error);
      } finally { checking = false; }
    }
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    window.setInterval(check, CHECK_INTERVAL);
  }
  return { start };
})();
