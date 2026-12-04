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
test('Every state has its configured two, three, four, six or ten linked provinces and core owners resolve',()=>{
  const provinces=new Map(world.provinces.map(p=>[p.id,p]));const countries=new Map(world.countries.map(c=>[c.id,c]));
  assert.equal(provinces.size,world.provinces.length);
  for(const state of world.states){
    assert.ok([2,3,4,6,10].includes(state.provinceDensity.count));
    assert.equal(state.provinceIds.length,state.provinceDensity.count);
    assert.equal(new Set(state.provinceIds).size,state.provinceDensity.count);
    assert.ok(countries.get(state.ownerId)?.ownedStateIds.includes(state.id));
    for(const id of state.provinceIds){assert.equal(provinces.get(id)?.stateId,state.id);assert.equal(provinces.get(id)?.ownerId,state.ownerId);}
    for(const id of state.coreCountryIds)assert.ok(countries.get(id)?.coreStateIds.includes(state.id));
  }
});
test('National, capital, Nordic, China and interior simplification rules hold',()=>{
  const major=['USA','GBR','FRA','SOV','GER','JPN'],nordic=['DEN','NOR','SWE','FIN'];
  for(const country of world.countries.filter(c=>c.playable)){
    const home=world.states.filter(s=>s.ownerId===country.id&&s.coreCountryIds.includes(country.id));
    const capitals=home.filter(s=>s.isCapital);assert.equal(capitals.length,1,country.id);
    const capital=capitals[0];
    if(major.includes(country.id)){assert.ok(home.length>=20,country.id);assert.ok(countryStats(world,country.id).cities.length>=15,country.id);}
    else if(nordic.includes(country.id)){
      assert.equal(home.length,5);assert.equal(capital.cityIds.length,6);assert.equal(capital.provinceIds.length,6);
      for(const s of home.filter(s=>!s.isCapital)){assert.equal(s.provinceIds.length,3);assert.equal(s.cityIds.length,1);}
    }else if(country.id==='ICE'){assert.equal(home.length,1);assert.equal(home[0].provinceIds.length,2);}
    else if(country.id!=='CHN'){
      assert.ok(home.length>=2&&home.length<=3,country.id);assert.equal(capital.provinceIds.length,4,country.id);assert.equal(capital.cityIds.length,3,country.id);
      assert.ok(home.filter(s=>!s.isCapital).every(s=>s.cityIds.length===0),country.id);
    }
    const cp=world.provinces.filter(p=>p.ownerId===country.id&&p.isCapital);assert.equal(cp.length,1);assert.equal(cp[0].name,country.capitalName);
  }
  for(const rule of ['china-yellow','china-yangtze']){const states=world.states.filter(s=>s.provinceDensity.ruleId===rule);assert.equal(states.length,10);assert.ok(states.every(s=>s.provinceIds.length===6));}
  assert.ok(world.states.filter(s=>s.provinceDensity.ruleId==='china-province').every(s=>s.provinceIds.length===4));
  const sparse=world.states.filter(s=>s.provinceDensity.ruleId==='sparse-interior');assert.ok(sparse.length>0);
  for(const s of sparse){assert.equal(s.provinceIds.length,2);assert.equal(s.isCapital,false);assert.equal(s.isFrontier,false);}
  const alsace=world.states.filter(s=>s.historicalRegion==='독일제국령 알자스·로렌');assert.equal(alsace.length,2);assert.ok(alsace.every(s=>s.ownerId==='FRA'));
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
