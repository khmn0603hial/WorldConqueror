type Point = Pick<MouseEvent, 'clientX' | 'clientY'>;
let pointer: Point | undefined;
let notice: HTMLElement | undefined;
let hideTimer = 0;

export function cashGate(price: number, treasury: number, locked = false) {
  if (locked) return 'disabled';
  return `data-cash-price="${price}" aria-disabled="${treasury + 1e-9 < price}"`;
}

export const isCashShortage = (message: string) =>
  /화폐 부족|국고 부족|수수료가 부족|화폐 .*필요/.test(message);

export function showCashShortage() {
  const parent = document.querySelector('dialog[open]') ?? document.body;
  if (!notice) {
    notice = document.createElement('div');
    notice.className = 'cash-shortage';
    notice.setAttribute('role', 'status');
    notice.textContent = '화폐 부족';
  }
  if (notice.parentElement !== parent) parent.append(notice);
  const focus = document.activeElement?.getBoundingClientRect();
  const x = pointer?.clientX ?? focus?.right ?? innerWidth / 2;
  const y = pointer?.clientY ?? focus?.bottom ?? innerHeight / 2;
  const bounds = notice.getBoundingClientRect();
  notice.style.left = `${Math.max(6, Math.min(innerWidth - bounds.width - 6, x + 12))}px`;
  notice.style.top = `${Math.max(6, Math.min(innerHeight - bounds.height - 6, y + 10))}px`;
  clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => notice?.remove(), 1400);
}

export function bindCashFeedback(treasury: () => number | undefined) {
  document.addEventListener(
    'pointerdown',
    (event) => {
      pointer = event;
    },
    true,
  );
  document.addEventListener(
    'keydown',
    () => {
      pointer = undefined;
    },
    true,
  );
  document.addEventListener(
    'click',
    (event) => {
      const control = (event.target as Element).closest<HTMLElement>('[data-cash-price]');
      if (!control || (treasury() ?? Infinity) + 1e-9 >= Number(control.dataset.cashPrice)) return;
      pointer = event.detail ? event : undefined;
      event.preventDefault();
      event.stopImmediatePropagation();
      showCashShortage();
    },
    true,
  );
}
