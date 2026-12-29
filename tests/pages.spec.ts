import {test,expect,type Page,type BrowserContext} from '@playwright/test'
import {AxeBuilder} from '@axe-core/playwright'
import {brand} from '../brand.ts'
const origin='http://127.0.0.1:4187'
const token='only-TEST-KEY-012345',phrase='testing the vault for this device'
const base=origin+brand.base
async function fake(c:BrowserContext){
 const info={calls:0,state:'UP',bad:false,violations:[] as string[]}
 await c.route('**/*',async r=>{
 const req=r.request(),u=new URL(req.url()),headers=await req.allHeaders()
 if(u.origin===origin){
 if(req.method()!=='GET'||headers.authorization||u.search||req.postData()||u.href.includes(token))info.violations.push('host')
 return r.continue()
 }
 if(u.origin!=='https://api.uptimerobot.com'||req.method()!=='GET'||headers.authorization!=='Bearer '+token||headers.cookie||headers.referer){info.violations.push('external');return r.abort()}
 info.calls++
 const mon={id:123,status:info.state,friendlyName:'TESTCANARY',interval:300,url:'DO-NOT-STORE'}
 const down=info.state==='DOWN'
 const event={id:'12345',monitor:{id:123},type:'Downtime',cause:502,startedAt:'2026-01-01T00:00:00Z',resolvedAt:down?null:'2026-01-01T00:03:00Z',status:down?'Open':'Resolved'}
 const route=u.pathname.replace('/v3/','')
 if(info.bad)return r.fulfill({status:429,headers:{'Retry-After':'60'}})
 if(route.includes('/stats/'))return r.fulfill({status:403})
 if(route==='incidents/12345')return r.fulfill({json:event})
 const data=route==='monitors'?[mon]:route==='incidents'&&u.searchParams.has('status')&&down?[event]:[]
 return r.fulfill({json:{data,nextLink:null}})
 })
 return info
}
async function create(p:Page){
 await p.goto(base+'app/#en')
 await p.locator('[name=phrase]').fill(phrase)
 await p.locator('[name=repeat]').fill(phrase)
 await p.getByRole('button',{name:'Create vault',exact:true}).click()
 await p.locator('[name=token]').fill(token)
 await p.getByRole('checkbox').check()
 await p.getByRole('button',{name:'Connect',exact:true}).click()
 await p.getByRole('button',{name:'Select all',exact:true}).click()
 await p.getByRole('button',{name:'Start wallboard'}).click()
 await expect(p.locator('.wall')).toContainText('TESTCANARY')
}
async function unlock(p:Page,pass=phrase){
 await p.locator('[name=phrase]').fill(pass)
 await p.getByRole('button',{name:'Unlock',exact:true}).click()
}
async function inspect(p:Page){
 return p.evaluate(async()=>{
 const db=await new Promise<IDBDatabase>(ok=>{const r=indexedDB.open('nocloop-v1');r.onsuccess=()=>ok(r.result)})
 const e=await new Promise<Record<string,unknown>>(ok=>{const r=db.transaction('vault').objectStore('vault').get('current');r.onsuccess=()=>ok(r.result)})
 db.close()
 return {serialized:JSON.stringify(e),iv:e.iv,cache:(await caches.keys()).length,storage:localStorage.length+sessionStorage.length}
 })
}
test('real entry and separate simulation at both mount points',async({page,context})=>{
 const f=await fake(context)
 for(const mount of [origin+'/',base])for(const l of ['sv','en']){
 await page.goto(mount+(l==='en'?'en/':''))
 await expect(page.locator('input')).toHaveCount(0)
 await page.locator('.actions .primary').click()
 await expect(page).toHaveURL(mount+'app/#'+l)
 await expect(page.locator('input[name=repeat]')).toBeVisible()
 await page.reload()
 await expect(page.locator('input[name=repeat]')).toBeVisible()
 await page.goto(mount+'demo/#'+l)
 await page.getByText(/P2 ·/).first().click()
 await expect(page.locator('.wall')).toHaveAttribute('data-mode','incident')
 await page.getByRole('button',{name:l==='sv'?'Återställning':'Recovery',exact:true}).click()
 await expect(page.locator('.wall')).toHaveAttribute('data-mode','recovery')
 }
 expect(f.calls).toBe(0);expect(f.violations).toEqual([])
})
test('browser loop, private persistence and lock',async({page,context})=>{
 const f=await fake(context)
 await create(page)
 await expect(page.locator('.wall')).toContainText('Up · probe')
 const data=await inspect(page)
 for(const text of [token,'TESTCANARY',phrase,'DO-NOT-STORE'])expect(data.serialized.includes(text)).toBe(false)
 expect(data.cache+data.storage).toBe(0)
 const other=await context.newPage()
 await other.goto(base+'app/#en')
 const count=f.calls
 await unlock(other)
 await expect(other.locator('.wall')).toBeVisible()
 expect(f.calls).toBe(count)
 await page.getByRole('button',{name:'Lock',exact:true}).click()
 await expect(other.locator('[name=phrase]')).toBeVisible()
 await other.close()
 await unlock(page,'incorrect test passphrase')
 await expect(page.getByRole('alert')).toBeVisible()
 f.state='DOWN'
 await unlock(page)
 await expect(page.locator('.wall')).toHaveAttribute('data-mode','incident')
 await expect(page.locator('.wall')).toContainText('Confirmed outage')
 expect((await inspect(page)).iv).not.toEqual(data.iv)
 f.state='UP'
 // A new provider window after the operator returns.
 await page.clock.install({time:new Date(Date.now()+65000)})
 await page.reload()
 await expect(page.locator('.wall')).toHaveCount(0)
 await unlock(page)
 await expect(page.locator('.wall')).toHaveAttribute('data-mode','recovery')
 await page.getByRole('button',{name:'Settings'}).click()
 await unlock(page)
 await page.getByRole('button',{name:'Reports'}).click()
 await expect(page.locator('.report')).toBeVisible()
 await expect.poll(()=>page.locator('.report').evaluate(x=>(x as HTMLImageElement).naturalWidth)).toBe(1600)
 expect(f.violations).toEqual([])
})
test('accessible landing, setup and demo',async({page,context})=>{
 await fake(context)
 for(const path of ['','app/','demo/']){
 await page.goto(base+path)
 if(path==='app/')await page.locator('input[name=repeat]').waitFor()
 if(path==='demo/')await page.getByRole('button',{name:'Pausa',exact:true}).click()
 const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
 expect(result.violations.map(v=>[path,v.id,v.nodes.map(n=>n.target)])).toEqual([])
 }
})
