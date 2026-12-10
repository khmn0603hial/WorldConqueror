import { addColonialSubjects } from './engine/colonial-subjects';
import { addSubject } from './engine/war-setup';
import { addVichyIdentity } from './engine/europe-governments';
import { addSlovakIdentity } from './engine/focus-territory';
import { restoreRhineAdjacency } from './engine/rhine-adjacency';
import { addManchurianFront, type FrontPatch } from './engine/manchurian-front';
import { correctNorthSakhalin, type SakhalinBorders } from './engine/sakhalin';
import { withMinorCities } from './engine/settlements';
import type { City } from './types/world';
import './style.css';
import { AtlasApp } from './app';
import type { World } from './types';
import type { ConstructionProfiles } from './engine/construction/context';
import { escape } from './ui/icons';

async function load<T>(name: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}${name}`);
  if (!response.ok) throw new Error(`${name}을 불러오지 못했습니다 (${response.status}).`);
  return response.json();
}
async function boot() {
  const [world, profiles, minor, borders, front] = await Promise.all([
    load<World>('world.json'),
    load<ConstructionProfiles>('construction-profiles.json'),
    load<City[]>('minor-cities.json'),
    load<SakhalinBorders>('sakhalin-borders.json'),
    load<FrontPatch>('manchurian-front.json'),
  ]);
  new AtlasApp(
    addVichyIdentity(
      addSlovakIdentity(
        addColonialSubjects(
          addSubject(
            addManchurianFront(
              correctNorthSakhalin(withMinorCities(restoreRhineAdjacency(world), minor), borders),
              front,
            ),
          ),
        ),
      ),
    ),
    profiles,
  );
}
boot().catch((error) => {
  console.error(error);
  document.querySelector('#app')!.innerHTML = `<div class="error-screen"><h1>지도를 열지 못했습니다.</h1>
    <p>${escape(String(error.message))}</p><p>프로젝트 폴더에서 <code>npm run dev</code>로 실행하거나 게임 실행 파일을 사용하세요.</p>
    <button onclick="location.reload()">다시 시도</button></div>`;
});
