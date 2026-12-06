import { icon } from './icons';

export function domesticHelp() {
  const arrow = (from: string, symbol: string, effect: string, to: string, target: string) =>
    `<div class="domestic-arrow"><b>${icon(symbol)} ${from}</b><span aria-label="${effect}">${effect} →</span><b>${icon(target)} ${to}</b></div>`;
  return `<section id="domestic-help"><h2>${icon('book')} 내정 도움말</h2>
  ${arrow('민간공장', 'city', '세입 증가', '국고', 'currency')}
  ${arrow('국고 부족', 'currency', '운영비 부족', '건설 중단', 'city')}
  ${arrow('물가 상승', 'lever', '결제·유지비 증가', '국고 압박', 'currency')}
  ${arrow('물가 상승', 'lever', '국내 산출 감소', '자원 부족', 'resources')}
  ${arrow('공공 토목', 'city', '민간공장 일부 사용', '실업률 완화', 'person')}
  ${arrow('실업률 상승', 'person', '산업 주 긴장 증가', '파업 위험', 'flag')}
  <p>게임 내 6시간마다 건설·연구, 생산·무역, 경제·정치 순서로 정산합니다.</p>
  <p><b>${icon('city')} 건설·경제</b> 소비재, 수입, 토목, 동결분을 제외한 민간공장이 공사에 최대 15개씩 배정됩니다. 국고가 바닥나면 공사 진행도가 유지된 채 멈춥니다. 증세는 국고를 늘리는 대신 실업과 소요 부담을 키웁니다. 긴축은 물가와 건설 속도를 낮춥니다.</p>
  <p><b>${icon('resources')} 자원·생산</b> 자원은 국내 산출과 실제 수입으로 채우고 수출·소비로 줄어듭니다. 식량 소비는 인구와 병력, 농지 산출은 계절에 영향을 받습니다. 군수 라인은 위쪽부터 자원을 쓰며 조선소는 수송선을 생산합니다. 유지비가 없으면 생산이 멈춥니다.</p>
  <p><b>${icon('flag')} 의회·사건</b> 주별 소요와 지지율이 변하고 총선에서 의석이 재배분됩니다. 법안은 7일 심의 후 찬성 51석이 필요합니다. 인물은 배치한 주와 소속 국가에 효과를 줍니다. 선택형 신문은 시간을 멈추며 같은 종류의 자동 응답을 설정할 수 있습니다.</p>
  <p><b>${icon('research')} 연구</b> 과학과 병기 연구가 세 슬롯을 공유합니다. 과학은 내정 효율을 높이고 병기 연구는 신형 생산을 해금합니다.</p></section>`;
}
