import { TRADE_LAWS } from '../data/resources';
import { economyLaws } from '../engine/economy';
import { billPrice } from '../engine/treasury';
import { TAX_POLICIES } from '../engine/tax-policy';
import type { TaxLevel } from '../types/economy';
import { proposeBill } from '../engine/politics';
import type { ConstructionStore } from '../store/construction-store';
import type { EconomyLaw } from '../types/economy';
import type { BillProposal } from '../types/politics';
import type { TradeLaw } from '../types/resources';
import type { bindActionConfirmation } from './confirm-action';

export function handleBillAction(
  store: ConstructionStore,
  id: string,
  data: DOMStringMap,
  confirm: ReturnType<typeof bindActionConfirmation>,
) {
  let proposal: BillProposal;
  let name: string;
  if (data.specialBill === 'ENABLING_ACT') {
    proposal = { category: 'enabling', law: 'ENABLING_ACT' };
    name = '전권위임법';
  } else if (data.specialBill === 'CONSCRIPTION' || data.specialBill === 'BAN_PARTY') {
    const law = data.specialBill;
    proposal = {
      category: 'security',
      law,
      party: law === 'BAN_PARTY' ? Number(data.party) : undefined,
    };
    name = law === 'CONSCRIPTION' ? '징병제 확대' : '정당 불법화';
  } else if (data.economyLaw) {
    const law = data.economyLaw as EconomyLaw;
    proposal = { category: 'economy', law };
    name = economyLaws[law].name;
  } else if (data.taxLaw) {
    const law = data.taxLaw as TaxLevel;
    proposal = { category: 'tax', law };
    name = TAX_POLICIES[law].name;
  } else if (data.tradeLaw) {
    const law = data.tradeLaw as TradeLaw;
    proposal = { category: 'trade', law };
    name = TRADE_LAWS[law].name;
  } else {
    return false;
  }
  confirm(
    '법안을 상정하시겠습니까?',
    `${name} · 통과 시 ¤${billPrice(store.state, id, proposal).toFixed(1)}`,
    true,
    () => store.editGovernment((state) => proposeBill(state, id, proposal)),
  );
  return true;
}
