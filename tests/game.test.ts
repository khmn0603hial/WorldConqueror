import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chooseCountry, createGame, restoreGame, countryStats } from '../src/game.ts';
import type { World } from '../src/types.ts';
const world=JSON.parse(readFileSync(new URL('../public/world.json',import.meta.url),'utf8')) as World;

test('Every playable nation can start: exactly one player, every other nation is an enemy',()=>{
  const initial=createGame();const before=JSON.stringify(initial);
  for(const country of world.countries.filter(c=>c.playable)){
    const game=chooseCountry(initial,world,country.id);
    assert.equal(game.playerCountryId,country.id);
    assert.equal(Object.values(game.relations).filter(r=>r==='PLAYER').length,1);
    assert.equal(Object.values(game.relations).filter(r=>r==='ENEMY').length,world.countries.filter(c=>c.playable).length-1);
    assert.equal(game.date,'1930-01-01');
    assert.ok(Object.values(game.systems).every(v=>v===false));
  }
  assert.equal(JSON.stringify(initial),before,'Starting a nation must not mutate the input state');
});
test('Core-only identities and unknown IDs cannot start a nation',()=>{
  assert.throws(()=>chooseCountry(createGame(),world,'UNKNOWN'));
  assert.throws(()=>chooseCountry(createGame(),world,'KOR'));
});
test('Loading saves rebuilds enemy relationships and keeps deferred systems disabled',()=>{
  const raw=JSON.stringify({schemaVersion:1,playerCountryId:'GER',date:'1940-01-01',relations:{USA:'PLAYER'},systems:{combat:true}});
  const restored=restoreGame(raw,world);
  assert.equal(restored.relations.USA,'ENEMY');assert.equal(restored.date,'1930-01-01');assert.equal(restored.systems.combat,false);
  assert.throws(()=>restoreGame('{}',world));assert.throws(()=>restoreGame('{broken',world));
  assert.throws(()=>restoreGame('{"schemaVersion":2,"playerCountryId":"GER"}',world));
});
test('Every state has its configured linked provinces and core owners resolve',()=>{
  const provinces=new Map(world.provinces.map(p=>[p.id,p]));const countries=new Map(world.countries.map(c=>[c.id,c]));
  assert.equal(provinces.size,world.provinces.length);
  for(const state of world.states){
    assert.ok(state.provinceDensity.count >= 2);
    assert.equal(state.provinceIds.length,state.provinceDensity.count);
    assert.equal(new Set(state.provinceIds).size,state.provinceDensity.count);
    assert.ok(countries.get(state.ownerId)?.ownedStateIds.includes(state.id));
    for(const id of state.provinceIds){assert.equal(provinces.get(id)?.stateId,state.id);assert.equal(provinces.get(id)?.ownerId,state.ownerId);}
    for(const id of state.coreCountryIds)assert.ok(countries.get(id)?.coreStateIds.includes(state.id));
  }
});
test('Requested geography upgrade retains capitals, cities and named historical regions',()=>{
  for (const tag of ['POL','ITA','CZE']) assert.ok(world.states.filter(s=>s.ownerId===tag).length>=5);
  for (const name of ['주데텐란트','포모제·폴란드 회랑','피에몬테','롬바르디아','토스카나']) assert.ok(world.states.some(s=>s.name===name),name);
  for (const s of world.states.filter(s=>s.provinceDensity.ruleId==='small-island')) assert.equal(s.provinceIds.length,2);
  for (const c of world.countries.filter(c=>c.playable)) {
    const capitals=world.provinces.filter(p=>p.ownerId===c.id&&p.isCapital);
    assert.equal(capitals.length,1,c.id);assert.equal(capitals[0].name,c.capitalName);
  }
});

test('Cities are unique, have honest population metadata, and linked to exactly one core province',()=>{
  assert.equal(new Set(world.cities.map(c=>c.id)).size,world.cities.length);
  for(const city of world.cities){
    assert.ok(city.populationMinimum===null || city.populationMinimum>=1000000);
    const state=world.states.find(s=>s.id===city.stateId)!;
    const province=world.provinces.find(p=>p.id===city.provinceId)!;
    assert.ok(state.coreCountryIds.includes(city.ownerId));assert.equal(province.cityId,city.id);
    assert.ok(state.cityIds.includes(city.id));assert.ok(state.provinceIds.includes(province.id));
    assert.equal(world.provinces.filter(p=>p.cityId===city.id).length,1);
  }
  assert.ok(countryStats(world,'GER').cities.length>=15);
  assert.ok(world.states.filter(s=>s.ownerId==='JPN').some(s=>s.coreCountryIds.includes('KOR')));
});
test('Province adjacency is reciprocal and contains no self references',()=>{
  const provinces=new Map(world.provinces.map(p=>[p.id,p]));
  for(const province of world.provinces){assert.ok(!province.neighborIds.includes(province.id));for(const neighbor of province.neighborIds)assert.ok(provinces.get(neighbor)?.neighborIds.includes(province.id));}
});

test('Terrain contains named world river systems and mountain ranges',()=>{
  assert.ok(world.terrain.rivers.length>100);assert.ok(world.terrain.mountains.length>100);
  for(const name of ['황허강','양쯔강','라인강','나일강'])assert.ok(world.terrain.rivers.some(r=>r.name===name),name);
});
