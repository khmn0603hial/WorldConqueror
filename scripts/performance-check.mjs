import { chromium } from 'playwright';
import fs from 'node:fs';
const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const page = await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:2});
await page.addInitScript(()=>{
  window.__samples=[];
  const raf=window.requestAnimationFrame.bind(window);
  window.__raf=raf;
  window.requestAnimationFrame=cb=>raf(t=>{const start=performance.now();cb(t);window.__samples.push(performance.now()-start);});
});
try {
  await page.goto(process.env.TEST_URL??'http://127.0.0.1:1930');
  await page.waitForSelector('#start-country');
  await page.locator('[data-country=GER]').click();
  await page.locator('#start-country').click();
  await page.locator('[data-lens=provinces]').click();
  await page.waitForTimeout(500);
  const result = await page.evaluate(async()=>{
    const canvas=document.querySelector('#world-map'), rect=canvas.getBoundingClientRect();
    window.__samples=[]; const inputs=[];
    for(let i=0;i<120;i++) {
      await new Promise(window.__raf);
      const start=performance.now();
      canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:rect.x+400+(i*43)%750,clientY:rect.y+120+(i*29)%550,bubbles:true}));
      inputs.push(performance.now()-start);
    }
    await new Promise(window.__raf);
    const stats=a=>{a.sort((a,b)=>a-b);return {samples:a.length,meanMs:+(a.reduce((s,x)=>s+x,0)/a.length).toFixed(2),p95Ms:+a[Math.floor(a.length*.95)].toFixed(2)};};
    return {hoverInput:stats(inputs),renderCallbacks:stats(window.__samples),viewport:[innerWidth,innerHeight],dpr:devicePixelRatio};
  });
  const rect=await page.locator('#world-map').boundingBox();
  await page.mouse.move(rect.x+800,rect.y+400);await page.mouse.down();
  result.pan=await page.evaluate(async()=>{
    window.__samples=[];const intervals=[];let last=0;const canvas=document.querySelector('#world-map'),r=canvas.getBoundingClientRect();
    for(let i=0;i<120;i++){const t=await new Promise(window.__raf);if(last)intervals.push(t-last);last=t;canvas.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,clientX:r.x+800+Math.sin(i/20)*300,clientY:r.y+400+Math.cos(i/20)*100,bubbles:true}));}
    await new Promise(window.__raf);intervals.sort((a,b)=>a-b);
    return {meanFrameMs:+(intervals.reduce((s,v)=>s+v,0)/intervals.length).toFixed(2),p95FrameMs:+intervals[Math.floor(intervals.length*.95)].toFixed(2),meanRenderMs:+(window.__samples.reduce((s,v)=>s+v,0)/window.__samples.length).toFixed(2)};
  });
  await page.mouse.up();
  fs.mkdirSync('test-results',{recursive:true});
  const label=process.argv[2]??'current';
  fs.writeFileSync(`test-results/performance-${label}.json`,JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
} finally {await browser.close();}
