import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const {
  outputFiles: [bundle],
} = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      export { addColonialSubjects } from './src/engine/colonial-subjects';
      export { addSubject } from './src/engine/war-setup';
      export { addManchurianFront } from './src/engine/manchurian-front';
      export { correctNorthSakhalin } from './src/engine/sakhalin';
      export { withMinorCities } from './src/engine/settlements';
      export { createConstructionContext } from './src/engine/construction/context';
      export { STARTING_INDUSTRY } from './src/data/nation-industry';
      export { firstScenario, simulateScenario } from './src/store/scenario-simulation';
    `,
  },
  platform: 'node',
  format: 'esm',
  bundle: true,
  write: false,
});
const engine = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.contents).toString('base64')
);
const load = async (name) => JSON.parse(await readFile(new URL('../public/' + name, import.meta.url)));
const [map, profiles, minor, borders, front] = await Promise.all(
  [
    'world.json',
    'construction-profiles.json',
    'minor-cities.json',
    'sakhalin-borders.json',
    'manchurian-front.json',
  ].map(load),
);
const world = engine.addColonialSubjects(
  engine.addSubject(
    engine.addManchurianFront(
      engine.correctNorthSakhalin(engine.withMinorCities(map, minor), borders),
      front,
    ),
  ),
);
const context = engine.createConstructionContext(world, profiles);
const targets = Object.fromEntries(
  world.countries
    .filter((c) => c.playable)
    .map((c) => [
      c.id,
      engine.STARTING_INDUSTRY[c.id]?.civilian ??
        (c.category === 'nordic' ? 8 : c.category === 'china' ? 12 : 5),
    ]),
);
const output = new URL('../public/scenarios/', import.meta.url);
await mkdir(output, { recursive: true });
let state = engine.firstScenario(context, targets, null);
for (const year of [1936, 1939]) {
  state = engine.simulateScenario(context, state, year, (tick) => {
    if (tick % 364 === 0) process.stdout.write(`${tick} ticks\n`);
  });
  await writeFile(
    new URL(`${year}.json`, output),
    JSON.stringify({ world: profiles.worldSha256, state }),
  );
  console.log(`Saved ${year}, tick ${state.tick}`);
}
