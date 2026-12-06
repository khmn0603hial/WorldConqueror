type Point = Pick<MouseEvent, 'clientX' | 'clientY'>;
let pointer: Point | undefined;
let notice: HTMLElement | undefined;
let hideTimer = 0;
let spending: HTMLElement | undefined;
let spendTimer = 0;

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
  placeNotice(notice);
  clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => notice?.remove(), 1400);
}

function placeNotice(element: HTMLElement) {
  const focus = document.activeElement?.getBoundingClientRect();
  const x = pointer?.clientX ?? focus?.right ?? innerWidth / 2;
  const y = pointer?.clientY ?? focus?.bottom ?? innerHeight / 2;
  const bounds = element.getBoundingClientRect();
  element.style.left = `${Math.max(6, Math.min(innerWidth - bounds.width - 6, x + 12))}px`;
  element.style.top = `${Math.max(6, Math.min(innerHeight - bounds.height - 6, y + 10))}px`;
}

export function showActionSpending(amount: number) {
  const parent = document.querySelector('dialog[open]') ?? document.body;
  spending ??= document.createElement('div');
  spending.className = 'cash-shortage cash-spending';
  spending.textContent = `−$ ${amount.toLocaleString('ko-KR', { maximumFractionDigits: amount < 0.01 ? 4 : 2 })}`;
  if (spending.parentElement !== parent) parent.append(spending);
  placeNotice(spending);
  clearTimeout(spendTimer);
  spendTimer = window.setTimeout(() => spending?.remove(), 850);
}

export function bindCashFeedback(treasury: () => number | undefined) {
  document.addEventListener(
    'pointermove',
    (event) => {
      pointer = event;
    },
    { passive: true },
  );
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
