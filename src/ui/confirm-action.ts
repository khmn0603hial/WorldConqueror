import type { ConstructionStore } from '../store/construction-store';
type Confirmation = (title: string, detail: string, pause: boolean, apply: () => void) => void;
const instances = new WeakMap<ConstructionStore, Confirmation>();
export function bindActionConfirmation(store: ConstructionStore) {
  const existing = instances.get(store);
  if (existing) return existing;
  const dialog = document.createElement('dialog');
  dialog.className = 'action-confirmation';
  dialog.setAttribute('aria-labelledby', 'action-confirmation-title');
  dialog.innerHTML = `<h2 id="action-confirmation-title"></h2><p></p>
    <form method="dialog"><button value="no" autofocus>취소 <kbd>Backspace</kbd></button><button value="yes">확인 <kbd>Enter / D</kbd></button></form>`;
  document.body.append(dialog);
  let pending:
    | { apply: () => void; resume: boolean; pause: boolean; session: number; nation: string | null }
    | undefined;
  const settle = (yes: boolean) => {
    if (!pending) return;
    const action = pending;
    pending = undefined;
    dialog.close();
    if (action.session !== store.session || action.nation !== store.nationId) return;
    try {
      if (yes) action.apply();
    } finally {
      if (action.resume && !store.running && !document.hidden) store.toggle();
    }
  };
  dialog.querySelector('form')!.addEventListener('submit', (event) => {
    event.preventDefault();
    settle(event.submitter instanceof HTMLButtonElement && event.submitter.value === 'yes');
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    settle(false);
  });
  window.addEventListener(
    'keydown',
    (event) => {
      if (!dialog.open) return;
      const key = event.key;
      const accept = key === 'Enter' || event.code === 'KeyD' || key.toLowerCase() === 'd';
      if (!accept && key !== 'Backspace' && !(pending?.pause && event.code === 'Space')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat && (accept || key === 'Backspace')) settle(accept);
    },
    true,
  );
  const open: Confirmation = (title, detail, pause, apply) => {
    if (dialog.open) return;
    pending = {
      apply,
      pause,
      resume: pause && store.running,
      session: store.session,
      nation: store.nationId,
    };
    if (pending.resume) store.pause(false);
    dialog.querySelector('h2')!.textContent = title;
    dialog.querySelector('p')!.textContent = detail;
    dialog.showModal();
  };
  instances.set(store, open);
  return open;
}
