import test from 'node:test'
import assert from 'node:assert/strict'
import { createGuestPassportStore, GUEST_PASSPORT_KEY } from '../src/guestPassportStore.ts'
import { createPassportModeResolver, routePassportOperation } from '../src/passportMode.ts'

const component = {name:'Converter',part_number:'BM1P10CFJ',manufacturer:'ROHM',category:'IC',package:'SOP-J7S'}
const finder = {source_type:'component_finder',payload:{identified:true,part_number:'bm1p10cfj',manufacturer:'ROHM'}}
const decoder = {source_type:'datasheet_decoder',payload:{technical_data_blocked:false,part_number:'BM1P10CFJ',manufacturer:'ROHM'}}
function setup() {
  const data = new Map()
  const storage = {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}
  let i = 0
  const open = () => createGuestPassportStore(storage,()=>String(++i))
  return {storage,open,store:open(),data}
}
test('local CRUD, search, persistence and deletion',()=>{
  const {store,open}=setup()
  const item=store.create({...component,part_number:' bm1p10cfj '})
  assert.match(item.id,/^guest-/)
  assert.equal(item.part_number,component.part_number)
  assert.equal(open().list('rohm').count,1)
  assert.equal(open().list('absent').count,0)
  assert.equal(open().get(item.id).name,component.name)
  store.update(item.id,{name:'Updated'})
  assert.equal(open().get(item.id).name,'Updated')
  store.remove(item.id)
  assert.throws(()=>open().get(item.id),/not found/)
})
test('sources, verification status, deduplication and identity lock',()=>{
  const {store}=setup(), {id}=store.create(component)
  assert.equal(store.addSource(id,finder).source_count,1)
  assert.equal(store.addSource(id,finder).source_count,1)
  const record=store.addSource(id,decoder)
  assert.equal(record.verification_status,'review_required')
  assert.throws(()=>store.update(id,{part_number:'OTHER'}),/identity/)
  store.removeSource(id,record.sources[0].id)
  assert.equal(store.get(id).verification_status,'unverified')
})
test('invalid evidence rejected without modification',()=>{
  const {store}=setup(), {id}=store.create(component)
  for (const source of [
    {...finder,payload:{...finder.payload,identified:false}},
    {...finder,payload:{...finder.payload,part_number:'OTHER'}},
    {...finder,payload:{...finder.payload,manufacturer:'OTHER'}},
    {...decoder,payload:{...decoder.payload,technical_data_blocked:true}},
    {...decoder,payload:{...decoder.payload,target_status:'not_found'}},
  ]) assert.throws(()=>store.addSource(id,source))
  assert.equal(store.get(id).source_count,0)
})
test('record and source limits',()=>{
  const {store}=setup(), {id}=store.create(component)
  for(let i=1;i<40;i++) store.create({...component,name:'Component '+i})
  assert.throws(()=>store.create(component),/40/)
  for(let i=0;i<8;i++) store.addSource(id,{...finder,payload:{...finder.payload,index:i}})
  assert.throws(()=>store.addSource(id,{...finder,payload:{...finder.payload,index:9}}),/8 sources/)
  assert.equal(store.get(id).source_count,8)
  assert.equal(store.list('',10,10).items.length,10)
})
test('size limits and failed writes preserve existing records',()=>{
  const {store}=setup(), {id}=store.create(component)
  assert.throws(()=>store.addSource(id,{...finder,payload:{...finder.payload,blob:'x'.repeat(1024*1024)}}),/1 MB/)
  for(let i=0;i<2;i++) store.addSource(id,{...finder,payload:{...finder.payload,i,blob:'x'.repeat(800000)}})
  assert.throws(()=>store.addSource(id,{...finder,payload:{...finder.payload,i:3,blob:'x'.repeat(800000)}}),/storage is full/)
  assert.equal(store.get(id).source_count,2)
})
test('corrupt storage is not silently overwritten',()=>{
  const {store,data}=setup()
  data.set(GUEST_PASSPORT_KEY,'invalid')
  assert.throws(()=>store.create(component),/not been overwritten/)
  assert.equal(data.get(GUEST_PASSPORT_KEY),'invalid')
})
test('disabled storage returns explicit error',()=>{
  const store=createGuestPassportStore({getItem:()=>null,setItem:()=>{throw Error('quota')}})
  assert.throws(()=>store.create(component),/Unable to save/)
})
test('guest routes local only, demo routes server only',async()=>{
  let local=0,server=0
  const l=()=>++local, s=async()=>++server
  await routePassportOperation(async()=> 'guest',l,s)
  assert.deepEqual([local,server],[1,0])
  await routePassportOperation(async()=> 'demo',l,s)
  assert.deepEqual([local,server],[1,1])
  await assert.rejects(routePassportOperation(async()=>{throw Error('session')},l,s),/session/)
  assert.deepEqual([local,server],[1,1])
})
test('session resolver caches valid mode and retries failed checks',async()=>{
  let calls=0
  const resolve=createPassportModeResolver(async(path,options)=>{
    assert.equal(path,'/api/session'); assert.equal(options.cache,'no-store')
    calls++
    return calls===1 ? new Response(null,{status:401}) : Response.json({mode:'guest'})
  })
  await assert.rejects(resolve(),/Session expired/)
  assert.equal(await resolve(),'guest')
  assert.equal(await resolve(),'guest')
  assert.equal(calls,2)
})
test('invalid mode never falls back to demo',async()=>{
  const resolve=createPassportModeResolver(async()=>Response.json({mode:'unknown'}))
  await assert.rejects(resolve(),/Invalid workspace/)
  const dev=createPassportModeResolver(async()=>{throw Error('never called')},true)
  assert.equal(await dev(),'demo')
})
