import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
const read=path=>readFileSync(new URL('../../'+path,import.meta.url))
const {locations,hotels,restaurants}=JSON.parse(read('packages/test-fixtures/data/Demo_Places.json'))
const rooms=hotels.flatMap(h=>h.rooms),folder='packages/design-tokens/assets/demo/'
const images=[...rooms,...restaurants].flatMap(x=>x.images)
test('every demo place has unique ids and at least one licensed WebP photo',()=>{
  const ids=[...locations,...hotels,...rooms,...restaurants,...images].map(x=>x.id)
  assert.equal(new Set(ids).size,ids.length)
  const cities=new Set(['dalat',...locations.map(x=>x.key)])
  // The app checks for Đà Lạt on the first page of 20 destinations.
  assert.ok(cities.size<=20)
  assert.deepEqual(new Set(hotels.map(h=>h.location)),cities)
  for(const place of [...rooms,...restaurants])assert.ok(place.images.length,place.name)
  for(const {file,alt,sourceUrl,licenseNote} of images){
    const bytes=read(folder+file)
    assert.equal(bytes.toString('latin1',0,4)+bytes.toString('latin1',8,12),'RIFFWEBP',file)
    assert.ok(bytes.length<400000,file)
    assert.match(sourceUrl,/^https:\/\/commons\.wikimedia\.org\//)
    assert.match(licenseNote,/ · (Public domain|CC0|CC BY(-SA)? \d)/)
    assert.ok(alt)
  }
  assert.deepEqual(readdirSync(new URL('../../'+folder,import.meta.url)).sort(),[...new Set(images.map(x=>x.file))].sort())
})
test('the mobile bundle maps each room photo to the same room and file',()=>{
  const source=read('apps/mobile/src/sl02/demoPhotos.ts').toString()
  const files=Object.fromEntries([...source.matchAll(/const (\w+)=require\('[^']*\/([^/']+)'\)/g)].map(m=>[m[1],m[2]]))
  const mapped=[...source.matchAll(/'([0-9a-f-]{36})':\{room:'([0-9a-f-]{36})',source:(\w+)\}/g)].map(m=>[m[1],m[2],files[m[3]]])
  assert.deepEqual(mapped.sort(),rooms.flatMap(r=>r.images.map(i=>[i.id,r.id,i.file])).sort())
  // The API orders photos by id. The room itself comes first, the building after.
  for(const r of rooms)assert.match([...r.images].sort((a,b)=>a.id.localeCompare(b.id))[0].file,/^i-/)
})
