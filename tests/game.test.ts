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
test('Every state has its configured three or ten linked provinces and core owners resolve',()=>{
  const provinces=new Map(world.provinces.map(p=>[p.id,p]));const countries=new Map(world.countries.map(c=>[c.id,c]));
  assert.equal(provinces.size,world.provinces.length);
  for(const state of world.states){
    assert.ok([3,10].includes(state.provinceDensity.count));
    assert.equal(state.provinceIds.length,state.provinceDensity.count);
    assert.equal(new Set(state.provinceIds).size,state.provinceDensity.count);
    assert.ok(countries.get(state.ownerId)?.ownedStateIds.includes(state.id));
    for(const id of state.provinceIds){assert.equal(provinces.get(id)?.stateId,state.id);assert.equal(provinces.get(id)?.ownerId,state.ownerId);}
    for(const id of state.coreCountryIds)assert.ok(countries.get(id)?.coreStateIds.includes(state.id));
  }
});
test('Named regions have three provinces, while colonial home countries retain ten',()=>{
  const reducedPrefixes=['CAN-canada-','GBR-dominion-of-newfoundland-','AST-australia-',
    'BRA-brazil-','ARG-argentina-','CHL-chile-','BOL-bolivia-','PRU-peru-',
    'URU-uruguay-','PAR-paraguay-','ECU-ecuador-','COL-colombia-','VEN-venezuela-',
    'GBR-guyana-','FRA-french-guiana-','HOL-suriname-',
    'RAJ-british-raj-','FRA-french-indo-china-','FRA-annam-','FRA-cochin-china-',
    'HOL-dutch-east-indies-','SOV-far-eastern-ssr-','FRA-algeria-','GBR-nigeria-',
    'BEL-zaire--belgium-','ITA-libya--it-','POR-angola-','SPR-spanish-sahara-',
    'EGY-egypt-','ETH-ethiopia-','SAF-union-of-south-africa-'];
  for(const prefix of reducedPrefixes){
    const states=world.states.filter(s=>s.id.startsWith(prefix));
    assert.ok(states.length>0,`${prefix} must exist`);
    for(const s of states)assert.equal(s.provinceIds.length,3,s.id);
  }
  for(const prefix of ['GER-germany-','FRA-france-','HOL-netherlands-','GBR-united-kingdom-','BEL-belgium-','ITA-italy-','JPN-empire-of-japan-']){
    for(const s of world.states.filter(s=>s.id.startsWith(prefix)))assert.equal(s.provinceIds.length,10,s.id);
  }
  for(const id of ['cairo','sydney','melbourne','calcutta','bombay','rio','sao-paulo','buenos-aires']){
    const city=world.cities.find(c=>c.id===id)!;
    assert.equal(world.states.find(s=>s.id===city.stateId)!.provinceIds.length,3,id);
  }
  assert.equal(world.states.find(s=>s.name==='모스크바 주')!.provinceIds.length,10);
});
test('Cities are unique, above the population threshold, and linked to exactly one core province',()=>{
  assert.equal(new Set(world.cities.map(c=>c.id)).size,world.cities.length);
  for(const city of world.cities){
    assert.ok(city.populationMinimum>=1000000);
    const state=world.states.find(s=>s.id===city.stateId)!;
    const province=world.provinces.find(p=>p.id===city.provinceId)!;
    assert.ok(state.coreCountryIds.includes(city.ownerId));assert.equal(province.cityId,city.id);
    assert.ok(state.cityIds.includes(city.id));assert.ok(state.provinceIds.includes(province.id));
    assert.equal(world.provinces.filter(p=>p.cityId===city.id).length,1);
  }
  assert.equal(countryStats(world,'GER').cities.length,2);
  assert.ok(world.states.filter(s=>s.ownerId==='JPN').some(s=>s.coreCountryIds.includes('KOR')));
});
test('Province adjacency is reciprocal and contains no self references',()=>{
  const provinces=new Map(world.provinces.map(p=>[p.id,p]));
  for(const province of world.provinces){assert.ok(!province.neighborIds.includes(province.id));for(const neighbor of province.neighborIds)assert.ok(provinces.get(neighbor)?.neighborIds.includes(province.id));}
});
