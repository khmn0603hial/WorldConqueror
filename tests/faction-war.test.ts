import test from 'node:test';
import assert from 'node:assert/strict';
import { createConstructionState } from '../src/engine/construction/state.ts';
import { emptyArmy } from '../src/engine/army.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import { manageFaction } from '../src/engine/factions.ts';
import { declareWar } from '../src/engine/diplomacy.ts';
import { initialPolitics } from '../src/engine/politics.ts';
import { createConference, currentDelegate, negotiate } from '../src/engine/conference.ts';
import { engagementMap } from '../src/ui/engagement-map.ts';
import type { ConstructionState } from '../src/types/construction.ts';
import type { Conference } from '../src/types/army.ts';
import type { UiContext } from '../src/ui/context.ts';
import type { Province } from '../src/types/world.ts';

test('Common enemy admission, allied war entry, internal truce and faction exit',()=>{
  const c={profiles:new Map()};
  let s:ConstructionState={...createConstructionState(),army:emptyArmy(),resources:{version:1,nextId:1,deals:[],nations:Object.fromEntries(['GER','GBR','FRA','ITA'].map(id=>[id,newResourceNation()]))}};
  s.politics = Object.fromEntries([['GER', 'FRA'], ['GBR', 'FRA'], ['ITA', 'GER']].map(([actor, target]) =>
    [actor, { ...initialPolitics(actor), warJustifications: [target] }]));
  s=declareWar(s,c,'GER','FRA');s=declareWar(s,c,'GBR','FRA');
  s=manageFaction(s,'GBR','create');
  s=manageFaction(s,'GBR','invite','GER');
  assert.deepEqual(s.army?.factions?.GBR,['GBR','GER']);
  assert.equal(declareWar(s,c,'GER','GBR'),s);
  s=declareWar(s,c,'ITA','GER');
  assert.ok(s.resources?.nations.GBR.atWarWith.includes('ITA'));
  assert.equal(s.politics?.GBR.events?.history.at(-1)?.kind,'faction_entry');
  s=manageFaction(s,'GER','leave');assert.deepEqual(s.army?.factions?.GBR,['GBR']);
  s=manageFaction(s,'GBR','dissolve');assert.deepEqual(s.army?.factions,{});
});
test('Treaty dispute suspends the normal turn and only victorious delegates can demand territory',()=>{
  let v:Conference={order:['GBR','GER'],turn:0,points:{GBR:10,GER:10},claims:{},satisfied:[]};
  assert.equal(negotiate(v,'FRA','claim','paris'),v);
  v=negotiate(v,'GBR','claim','paris');v=negotiate(v,'GER','claim','paris');
  assert.equal(currentDelegate(v),'GBR');const turn=v.turn;
  v=negotiate(v,'GBR','bid');assert.equal(v.turn,turn);
  v=negotiate(v,'GER','yield');assert.equal(v.claims.paris,'GBR');assert.equal(v.points.GBR,7);
});
test('Engagement map displays rivers in the battle viewport',()=>{
  const p={id:'P',center:[0,0],bounds:[-1,-1,1,1],neighborIds:[],geometry:{type:'Polygon',coordinates:[]}} as unknown as Province;
  const ctx={index:{provinces:new Map([['P',p]])},world:{terrain:{rivers:[{bounds:[0,-1,0,1],rank:1,geometry:{type:'LineString',coordinates:[[0,-1],[0,1]]}}]}}} as unknown as UiContext;
  assert.match(engagementMap(ctx,p,new Set()),/M0 1 L0 -1.*stroke-width="3"/);
});

test('Soviets lead their subject and can reclaim a Polish state after Mongolia spends its last point', () => {
  const state = {...createConstructionState(), army:emptyArmy()};
  state.army.casualties = {MON:10000};
  assert.deepEqual(createConference(state,{profiles:new Map()},['MON','SOV'],['POL']).order,['SOV','MON']);
  let v: Conference = {order:['MON','SOV'],turn:0,points:{MON:1,SOV:3},claims:{},satisfied:[]};
  v=negotiate(v,'MON','claim','warsaw');
  assert.ok(v.satisfied.includes('MON'));
  v=negotiate(v,'SOV','claim','warsaw');
  assert.equal(v.claims.warsaw,'SOV');
  assert.equal(v.points.SOV,2);
});
