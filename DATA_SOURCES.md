# 지도와 도시 데이터의 근거

## 국경 자료

- André Ourednik, [Historical Basemaps](https://github.com/aourednik/historical-basemaps).
- 사용 파일: `geojson/world_1930.geojson`, `geojson/world_1938.geojson`.
- 고정 커밋: `2bc211ee968eef5706857a171e68c199ae47c80f`.
- 라이선스: **GPL-3.0**. 원문을 `data/sources/LICENSE-historical-basemaps.txt`에 포함했다. 파생 지도 데이터와 재생성 스크립트를 함께 제공한다.
- 제작자도 이 자료가 작업 중인 데이터이며 역사 연구에는 다른 출처와 대조가 필요하다고 명시한다. 1930 파일에 이전 시대 명칭과 경계가 남아 있어 그대로 사용하지 않았다.
- 보조 자료: [Natural Earth 1:110m countries](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson), [Public domain 사용 조건](https://www.naturalearthdata.com/about/terms-of-use/). 현대 국경을 세계 전체에 적용하지 않고 조선·남서아프리카·카자흐·아프리카 지역 마스크와 튀르키예·예멘 외곽 보정에 사용했다. 다운로드한 원본은 로컬에 보존했다.

## 적용한 주요 시나리오 보정

- `White Russia`, `Far Eastern SSR`, 코카서스의 소련 영역을 소련으로 통합.
- 만주·신장·중국 군벌 영역을 중화민국의 단일 초기 국가로 통합. 군벌의 실제 자치 및 국내 전쟁은 후속 단계로 유보. **1930년에는 만주국을 만들지 않음**.
- 동프로이센을 독일에 귀속. 오스트리아·체코슬로바키아·폴란드를 별도 국가로 유지.
- 아일랜드 자유국 경계를 1938 보조 자료에서 가져와 영국의 아일랜드 전체 영역에서 분리.
- 자르 분지 지역을 별도 국제연맹 관할 국가로 분리. 원본에서 프랑스에 들어간 자르브뤼켄도 같은 근사 마스크로 포함. 소규모 수작업 **근사 경계**이며 독일 코어도 별도로 부여.
- 튀르키예에 남아 있던 미발효 세브르 조약식 경계를 수정. 하타이의 1939년 편입을 막기 위한 경계는 **근사 마스크**이며 정밀 보정이 필요.
- 영국·프랑스·이탈리아·벨기에·네덜란드·포르투갈·스페인 등의 식민지 소유권을 명시적으로 매핑.
- 영국령 인도, 캐나다, 오스트레일리아, 뉴질랜드, 남아프리카는 선택 가능한 별도 게임 국가. 제국 내 법적 종속 관계나 실제 외교 관계를 시뮬레이션하지 않음.
- 이집트·에티오피아를 별도 국가로 유지. 에티오피아를 이탈리아에 편입하지 않음.
- 아라비아의 이름을 1932년 이후 국명인 사우디아라비아 대신 **헤자즈·네지드**로 표기.
- 조선·타이완·그린란드·키프로스·몰타·남서아프리카 등의 코어를 통치국 본토 코어와 구분.

- 알자스(바랭·오랭)와 로렌·모젤을 Natural Earth 행정구역 마스크로 프랑스 본토에서 분리. 1930년 소유국·코어는 프랑스로 유지하고 독일제국령 이력을 별도 필드에 기록. 벨포르는 제외.
- 원본의 사나가 헤자즈에, 아덴 지역이 예멘에 들어간 오류를 보정. 현대 예멘 외곽과 원본 남부 경계를 조합해 북부 예멘과 영국령 아덴을 근사 분리. 정확한 전간기 아라비아 국경에는 추가 고증 필요.
- 부탄 수도를 1930년 설정의 푸나카로 보정.

## 코어의 의미와 한계

본토와 전통적 지역 귀속을 구분하기 위한 **초기 게임 설정**이다. 현재 소유권을 곧바로 코어로 만들지 않으며 식민지를 본국 코어로 간주하지 않는다. 독일에 오스트리아나 수데텐을 일괄 코어로 부여하는 식의 확장 주장은 넣지 않았다. 원본에 없는 독립 국가를 임의의 직사각형 국경으로 추가하지 않는다.

한 국가의 코어 전체를 정밀한 민족·언어·문화 경계로 검증한 데이터는 아니다. 역사적 분쟁 지역과 소규모 위임통치령, 조계, 조약항, 아라비아·중동의 세부 국경, 남미 국경 분쟁, 일부 태평양 소도서의 소속과 누락은 후속 고증 대상이다. 초소형 국가를 모두 재현한 백과사전 지도는 아니다.

## 주와 프로빈스

주 이름에는 실제 지명을 사용하되 경계는 국경 안에서 생성한 **게임용 전략 구획**이다. 미국의 모든 실제 주나 독일의 실제 주 경계를 재현했다고 해석하면 안 된다. 국가별 주 수와 프로빈스 수는 README와 `data/layout_rules.json`의 사용자 지정 규칙이다. 강대국 본토와 일반 국가·북유럽·중국·아이슬란드에 다른 밀도를 적용한다. 기존 사막 간소화는 강대국 본토에도 남겨 둔다.

‘토후국 기준’은 사용자가 지정한 **내륙 간소화 규칙의 이름**이며 실제 역사적 토후국 경계를 재현한다는 뜻이 아니다. 북아프리카(모로코·서사하라·알제리·튀니지·리비아·이집트)를 제외한 아프리카와 소련의 카자흐·시베리아·북극해 내륙에서 수도·육상 국경 주를 보호한 다음 통합한다. 나라별로 보호된 주가 많으면 실제 감소 폭이 작다. 마스크는 현대 지리 자료를 사용하되 1930년 국가 소유권 자체는 마스크로 바꾸지 않는다.

중국의 황허·양쯔 유역은 Natural Earth 강줄기의 1.5도 주변 영역을 사용하는 **유역 전략권 근사치**다. 실제 유역 분수계가 아니다. 각각 10개 주와 주당 6개 프로빈스로 나눈다. 나머지는 성도급 기준점에 따른 31개 성/특별시 전략권과 주당 4개 프로빈스다. 실제 1930년 성 경계가 아니며 시캉 등 당시 행정 전환 지역도 전략권 이름으로 사용한다. 정확한 역사 GIS는 후속 고증 대상이다.

세계 지도에는 원본의 전 대륙과 도서 영역을 포함한다. 남극은 소유·전투 대상이 아닌 배경이다. 단순화된 해안은 소도서와 항구를 누락할 수 있다. 원래 도시 위치와 육지 안 지도 표시 위치를 함께 보존하며 최대 0.2도 이내 오프셋을 검증한다. 경위도 원통 투영으로 고위도 면적이 크게 보인다.

## 도시

기존 100만 도시권 자료는 Otto Neurath, _Gesellschaft und Wirtschaft_ (1930), 도표 66 Weltstädte를 참고했다. [David Rumsey 원본 레코드](https://www.davidrumsey.com/luna/servlet/detail/RUMSEY~8~1~325212~90094171:Weltst%C3%A4dte---World-cities--)와 [도표 소개](https://www.visualcapitalist.com/vintage-viz-world-cities-one-million-residents/)를 출처로 유지한다. 해당 이미지는 배포하지 않는다.

이번 버전부터 사용자 요청으로 강대국·북유럽, 일반 국가 수도 주의 3개 도시, 중국 성도급 도시에는 100만 기준을 적용하지 않는다. 일반 국가의 다른 주에는 도시가 없다. 따라서 이전 목록에 있던 일부 대도시도 배치 규칙에 따라 제외된다. 아이슬란드는 네 북유럽 국가에 포함하지 않아 도시 마커는 없고 수도 프로빈스만 이름을 가진다.

도시 위치와 이름의 보조 출처는 [Natural Earth populated places](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/)다. `data/sources/places.json`은 ID·이름·영문명·좌표만 추출한 자료다. 도시의 현대 인구 값을 1930년 인구로 사용하지 않는다. 강대국과 북유럽의 명시적 도시 목록, 각국 수도명, 중국 성도급 기준점은 `data/layout_rules.json`에 기록했다. 일반 국가는 수도와 국내의 가까운 실제 도시 2개를 선택하고 룩셈부르크·단치히·자르·부탄은 작은 지역용 명시 목록을 사용한다. 수도 주가 이 도시들을 포함하도록 구획을 만든다.

기존 도표에 근거가 있는 도시의 `populationMinimum:1000000`은 하한이며 정확한 인구가 아니다. 추가 도시의 인구는 `null`이다. 일부 도시의 근현대 명칭과 당시 행정 지위는 추가 고증 대상이며 도시 수를 실제 1930년 대도시 통계로 해석해서는 안 된다.

## 강과 산맥

- [Natural Earth 1:50m rivers](https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-rivers-lake-centerlines/): 이름 있는 River 피처 349개. 하나의 강이 여러 선형 피처로 나뉠 수 있어 349개의 서로 다른 강을 뜻하지 않는다. 호수 중심선은 제외한다.
- [Natural Earth physical labels](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-physical-labels/): Range/mtn 영역 222개. 산맥 명칭의 **근사 범위**이며 정확한 고도·경사·지형 판정용 데이터가 아니다.
- [사용 조건: Public domain](https://www.naturalearthdata.com/about/terms-of-use/). 원본 강/산맥 파일과 알자스·로렌의 세 행정구역 추출본을 보존했다. 다운로드 URL과 저장 파일 SHA-256은 `data/sources/geography-manifest.json`에 있다.
- 강줄기는 현대 자료이므로 1930년의 모든 하도 변천과 당시 저수지 유무를 재현하지 않는다. 산·강은 지도 표시만 제공한다.

## 재현과 검증

원본·추출 자료와 설정을 저장소에 보존하고 고정 시드로 생성한다. `npm run map:build`, `npm run map:check`, `npm test`로 재생성·검증한다. 검사는 도시·수도 링크, 주/프로빈스 수, 국가 영역의 빈틈·겹침, 육상 인접 관계, 알려진 지점의 소유권을 확인한다. 구조적 무결성이 역사적 정확성 전체를 보증하지는 않는다.

## 0.4 사용자 요청에 따른 구획 변경

기존 국가 지오메트리와 Natural Earth 강 자료를 사용한다. 실제 강 선분이 프로빈스 육지를 분리할 때만 분할하며, 내부에서 끝나는 지류를 임의로 연장하지 않는다. 작은 섬의 2개 구획은 강 분할 예외다. 작은 섬 판정은 면적 8제곱도 미만·경계가 전체 육지의 외곽선과 일치·육상 국경/수도 제외·도시 2개 이하인 전략 주이다. 실제 섬의 모든 크기를 지리학적으로 분류한 기준은 아니다.

산맥의 원래 면적과 20% 이상 겹치는 프로빈스 전체를 산악 표시 영역으로 삼는다. 작은 산맥은 가장 겹치는 프로빈스로 근사한다. 높이/DEM 분석은 없으며 산악 범위는 게임용 범주다.

폴란드 12개, 이탈리아 12개, 체코슬로바키아 5개 본토 전략 지역은 이름 붙인 기준점을 이용한 Voronoi 구획이다. 주데텐란트는 체코 서부 국경 띠 근사치이며 1938년 협정 경계/독일어권 인구 분포의 정밀 재현이 아니다. 양시칠리아는 1930년 별도 국가가 아니라 역사 지역명이다. 독립적인 역사 사건을 자동 발생시키지 않는다.

## 0.5 연결 강 경계 재점검

기존 5,110개 프로빈스에 대해 각 강 선분을 별개로 split하는 대신, 경계선과 연결 강 네트워크를 노딩해 polygonize했다. 최초 37개 프로빈스에서 누락을 발견했고 재검사 2회를 포함한 39건의 분할 작업으로 48개 구획을 추가했다. 총 5,158개 프로빈스, 684개 주, 도시 352곳이다. 현 데이터에서 강과 접하는 2,006개 프로빈스를 재점검해 추가 분할 누락 0건이다. 내부에서 끝나는 지류, 면적 없는 선, 기존 경계는 분할 누락으로 세지 않는다. 작은 섬 2분할 예외를 유지한다. 새로운 강 원본이나 지리적 사실을 추가한 것은 아니다.

## 0.7 구현 도시 인구

전국 인구를 임의 배정하지 않고 기존 352개 도시만 합산한다. 296개 도시는 1920–1940년 역사 인구 자료와 연결했고, 사용자의 대략치 허용에 따라 나머지 56개는 별도 시나리오 대략치로 기록했다. 도시별 인구·기준연도·출처·대략치 여부는 src/data/city-populations.json에 있다. 상단은 전국 인구가 아닌 구현 도시 인구이며, 대략치가 포함되면 약으로 표시한다. 도시 클릭 시 해당 도시의 수치와 기준연도가 보인다. 인구 증가 시뮬레이션은 아직 없다.

- [Stadester](https://github.com/ConfoederatioVF/Stadester), 고정 커밋 5d9345e93a9c89a5c203e2e927dd3659709a9628의 input/populstat_cities/populstat_cities.json 및 input/worldcitypop/chandler_modelski_cities.json. 원자료는 Populstat와 WorldCityPop의 도시별 역사 통계 편집물이다. 추출 기록·좌표·매칭 정보는 data/sources/city-population-records.json, MIT 고지는 data/sources/LICENSE-stadester.txt. Populstat의 천 명 단위는 명으로 변환한다. 같은 이름의 다른 도시 및 도시권 중복에 주의한다. 코펜하겐·프레데릭스베르는 별도 시 단위로 보정했고 쾨니히스베르크를 모스크바 부근 동명 도시로 연결하지 않는다.
- [미국 1930 인구조사](https://www.census.gov/programs-surveys/decennial-census/decade.1930.html): 뉴욕 6,930,446명.
- [코펜하겐 통계연감](https://www.kk.dk/sites/default/files/2022-02/1977%20%C3%A5rbog%20-%20OK.pdf): 1930년 코펜하겐 617,069명·프레데릭스베르 106,251명·겐토프테 47,848명.
- [덴마크 통계연감 1940 국제 통계](https://www.dst.dk/Site/Dst/Udgivelser/GetPubFile.aspx?id=13297&sid=intovs40): 1933년 베를린·쾨니히스베르크 보정.
- [후쿠오카시 통계](https://www.city.fukuoka.lg.jp/soki/tokeichosa/shisei/toukei/geppou/documents/201602SP1.pdf): 1930 인구를 2015 시역으로 재집계한 321,276명이며 이 경계 차이를 도시 설명에 표시한다.

도시마다 행정 경계와 조사연도가 달라 엄밀한 동일 기준의 1930 전국 인구 통계로 해석하지 않는다. 근접 연도 자료를 1930 확정치로 바꾸거나 현대 인구를 1930 값으로 사용하지 않는다. data/city-population-overrides.json은 사료 보정, data/city-population-estimates.json은 대략치를 분리한다. `.venv/Scripts/python.exe scripts/import_city_populations.py`는 검토된 추출 기록에서 오프라인 재생성하며 지도 파일은 변경하지 않는다.

## 0.7.1 월경지·소형 프로빈스 보정

사용자 요청으로 기존 지도에서 떨어진 육지 조각만 정리했다. 같은 국가·통제국·코어 조합 안에서 프로빈스의 분리 조각 138건을 인접 구획에 재배속하거나 강 경계를 유지하는 별도 구획으로 분리했다. 육지 위에서 떨어진 주를 나누어 69개 주를 추가했다. 자연 도서는 바다로 떨어져 있다는 이유만으로 월경지로 취급하지 않는다. 결과는 753개 주·5,197개 프로빈스·352개 도시다. 기존 프로빈스 ID 5,158개·도시 위치와 이름·국제 국경·코어를 보존한다. 원본과 결과의 검토 해시는 data/topology-review.json에 기록했다.

작은 프로빈스는 주변 면적 중앙값의 12%, 최대 0.02제곱도 수준을 목표로 인접 프로빈스의 일부 면적을 받아 249개를 넓혔다. 세계 어디나 같은 제곱킬로미터 목표를 적용한 것은 아니다. 강과 경계를 노딩해 만든 같은 쪽 면만 사용할 수 있고, 빌려주는 프로빈스도 강을 가로지르거나 분리되지 않아야 한다. 도시 앵커·국경·코어를 침범하는 변경은 거부한다. 강·해안·인접 지형 제약으로 안전하게 넓힐 수 없는 구역은 유지한다. 강줄기 원자료는 바꾸지 않았다.

일회성 scripts/repair_map_topology.py는 입력 해시 f947570a99d044b0b2bfb1f12301cac5197b66db1610080ebd788a1497a00ac3만 받는다. 원본은 Git 커밋 08a7d0e1d193c537e4c85cd04248a75dcc14dc34의 public/world.json에서 복원할 수 있다. 현재 결과 위에 다시 실행하지 않는다. scripts/audit_map_topology.py 및 scripts/audit_river_boundaries.py의 읽기 전용 검사에서 육지 월경지와 강 분할 누락 모두 0건이다. public/construction-profiles.json은 직전 지도 해시를 보관해 기존 공장·대기열·시간 저장을 복원한다.

## 0.8 국가 총인구와 소도시권

사용자 요청에 따라 추가 소도시 1,700곳의 인구를 개별 실측치로 조사하지 않고 1930년 국가/지역 총인구에 맞춰 배분했다. 본토와 식민지를 모두 포함하며 영국령 인도·캐나다·호주 등 별도 선택 국가는 별도 소유국으로 계산한다. 기존 주요 도시 352곳은 유지하고 주변 농촌을 포함한 소도시권이 나머지를 분담한다. 런타임 합계는 각 소유국의 기준 총인구와 1명 단위로 일치한다. 이것이 개별 소도시의 실제 도시 인구를 뜻하지 않는다.

- [Gapminder 국가 인구](https://www.gapminder.org/data/documentation/gd003/) 및 [공개 1930 자료](https://github.com/open-numbers/ddf--gapminder--gapminder_world/blob/master/ddf--datapoints--population_total--by--geo--time.csv)를 기본 참고로 사용한다. 1930년 행 229개와 원 CSV 해시는 data/sources/national-population-1930.json에 보존했다. Based on free data from [Gapminder.org](https://www.gapminder.org/data/), CC-BY.
- 소련은 현대 후계국 합산의 과소 추정 대신 [Handbook of the Soviet Union 1935](https://americandeception.com/ad/wp-content/uploads/2021/04/Handbook_Of_The_Soviet_Union-American_Russian_Chamber_Of_Commerce-1935-636pgs-SOV-POL_ECO.sml_.pdf)의 1930년 1월 1일 추정 1억 5,840만 명을 사용한다.
- data/population-territories.json은 당시 제국·지역 코어를 참고 자료의 국가 코드에 연결한다. 역사적 국경과 현대 통계 경계가 일치하지 않는 곳, 모로코·소말리아 등의 분할 지배, 일부 작은 속령은 시나리오 근사 배분이다. 따라서 정밀한 1930 국경별 인구 GIS가 아니라 당시 총인구를 참고한 게임 모델이다.
- 소도시 이름과 위치는 기존 Natural Earth places 자료를 우선한다. 자료가 없는 영역은 지역거점으로 표시한다. 기존 도시·국제 국경은 바꾸지 않고 public/minor-cities.json을 런타임 지도에 합친다. 소도시는 1200% 확대부터 표시하며, 수도 별은 계속 표시한다.

재생성 순서는 scripts/import_city_populations.py로 기존 352개 도시 참고값(data/city-populations-reviewed.json)을 만든 다음 scripts/build_minor_cities.py를 실행하는 것이다. public/minor-cities.json, data/city-population-detail.json, src/data/national-population.json 및 중복 출처 문자열을 압축한 src/data/city-populations.json이 생성된다.

오데사 국경은 같은 주 안의 인접 구획을 강을 넘지 않는 경우에만 통합했다. 오데사 주 18→8, 루마니아 4주 9→5이며 총 5,183개 프로빈스다. 국제 국경·주 경계·기존 도시 위치는 유지했다. scripts/simplify_odessa.py는 0.7.1 입력 해시만 받는 일회성 도구다. 기존 ID 14개의 승계표는 world.metadata.odessaSimplification과 지도 프로필에 남긴다.

조선 주의 소도시 표시명은 [일본 국립국회도서관의 조선 외방도 목록](https://ndlsearch.ndl.go.jp/rnavi/maps/post_309)과 [아시아역사자료센터의 조선총독부 영림서 자료](https://www.jacar.go.jp/exhibition/glossary/term2/0050-0020-0020-0010-0190.html)를 참고해 한자 표기로 표시한다. 한국어 검색 별칭, 원본 도시 좌표와 ID를 유지한다.

## 종속국 시나리오

필리핀, 프랑스령 인도차이나, 이탈리아령 소말릴란드는 기존 주 경계와 도시 좌표를 그대로 쓰고, 게임을 불러올 때 별도 종속국으로 배정한다. 인도와 영연방 자치령, 몽골, 조선총독부의 종주국 관계는 전쟁 참가 테스트를 위한 시나리오 규칙이다.

## 1930년 항구 배치

`src/data/ports-1930.ts`에 1930년 무렵 운용되던 주요 항구의 위치를 정리했다. 해안 경계와 항구 위치를 대조해 배치하고, 단순화된 해안에 걸린 일부 하구 항구는 가까운 해안 프로빈스에 둔다. 스위스 호수는 해상 항구에서 제외한다. 지리 참고 자료는 [World Port Index](https://services-eu1.arcgis.com/BuS9rtTsYEV5C0xh/arcgis/rest/services/World_Port_Index/FeatureServer/0)이며, 시대 확인에는 [미국 해사위원회 1936년 연례 보고서](https://www.maritime.dot.gov/sites/marad.dot.gov/files/docs/outreach/history/historical-documents-and-resources/7561/usmcannualreport1936.pdf#page=219), [그디니아 항만청](https://www.port.gdynia.pl/en/o-porcie/port-history/), [부산광역시](https://www.busan.go.kr/eng/historical-overview), [요코하마시](https://www.city.yokohama.lg.jp/lang/overseas/port/about_us/history/history.html) 자료를 참고했다.

### 미국 정치 지도

미국 정치 지도는 미국 인구조사국의 2024년 1:20m 주 경계를 단순화해 1930년의 본토 48개 주를 표시한다. 각 주 파이는 1928년 공화당·민주당 득표를 양당 합계 기준으로 환산한다. 알래스카와 하와이는 당시 준주였으므로 이 지도에서 제외한다. 기존 시나리오의 전략 주와 프로빈스는 별도로 유지된다.

- 경계 자료 https://www.census.gov/geographies/mapping-files/2024/geo/carto-boundary-file.html
- 선거 자료 https://www.archives.gov/electoral-college/1928

- 주별 양당 득표표 https://www.presidency.ucsb.edu/statistics/elections/1928

캐나다 전략 주는 기존 프로빈스 경계를 따라 9개 구역으로 재편했다. 각 주에는 최소 5개의 기존 프로빈스가 포함되며, 국경·프로빈스 ID·도시 위치를 유지한다.

### 메멜 주

1930년 메멜은 리투아니아 소유의 별도 전략 주로 표시한다. `scripts/delineate_memel.py`는 1924년 클라이페다 협약과 전간기 메멜란트 지도를 근거로 네미르세타부터 스말리닌카이까지의 옛 독일·러시아 국경을 근사하고, 남쪽은 게임 지도의 네만강 쪽 기존 국경에 맞춘다. 클라이페다 좌표와 기존 프로빈스 ID를 유지하며, 경계와 교차하는 프로빈스만 분할한다. [클라이페다 협약](https://treaties.un.org/doc/Publication/UNTS/LON/Volume%2029/v29.pdf#page=89) [1920~1939년 메멜란트 지도](https://www.silutevb.lt/media/public/stories/Virtualios_parodos/hugo_sojaus_170.pdf#page=6)
