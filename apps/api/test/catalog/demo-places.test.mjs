import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
const read=path=>readFileSync(new URL('../../../../'+path,import.meta.url))
const {locations,hotels,restaurants}=JSON.parse(read('packages/test-fixtures/data/Demo_Places.json'))
const sights=JSON.parse(read('packages/test-fixtures/data/Demo_Attractions.json'))
const rooms=hotels.flatMap(h=>h.rooms),folder='packages/design-tokens/assets/demo/'
const images=[...rooms,...restaurants,...sights.attractions].flatMap(x=>x.images)
test('every demo place has unique ids and at least one licensed WebP photo',()=>{
  const ids=[...locations,...hotels,...rooms,...restaurants,...sights.attractions,...images].map(x=>x.id)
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
  assert.deepEqual(readdirSync(new URL('../../../../'+folder,import.meta.url)).sort(),[...new Set(images.map(x=>x.file))].sort())
})
test('the first photo of every room shows the room itself',()=>{
  // The API orders photos by id. The room itself comes first, the building after.
  for(const r of rooms)assert.match([...r.images].sort((a,b)=>a.id.localeCompare(b.id))[0].file,/^i-/)
})
test('attractions name their source and never pass a guess off as fact',()=>{
  const known=new Set([...hotels,...restaurants].map(x=>x.id))
  for(const p of [...sights.hotelPoints,...sights.restaurantPoints])assert.ok(known.has(p.id))
  assert.equal(new Set(sights.hotelPoints.map(p=>p.id)).size,sights.hotelPoints.length)
  // Every city has one named centre, and every hotel position is in its own city and names its source.
  const label={dalat:'Đà Lạt',...Object.fromEntries(locations.map(l=>[l.key,l.label]))}
  assert.deepEqual(sights.centers.map(x=>x.location).sort(),Object.values(label).sort())
  for(const p of sights.hotelPoints){
    const hotel=hotels.find(h=>h.id===p.id),c=sights.centers.find(x=>x.location===label[hotel.location])
    assert.match(p.pointSource,/^(https:\/\/www\.openstreetmap\.org\/|OpenStreetMap$)/)
    assert.ok(Math.abs(p.latitude-c.centerLatitude)<.2&&Math.abs(p.longitude-c.centerLongitude)<.2,hotel.name)
    assert.ok(!/mẫu/i.test(hotel.name),hotel.name)
  }
  for(const a of sights.attractions){
    assert.ok(a.latitude>11.6&&a.latitude<12.1&&a.longitude>108.2&&a.longitude<108.6,a.name)
    assert.match(a.sources[0],/openstreetmap/)
    // A paid ticket needs a page that states it. Unknown stays null.
    if(a.ticketMaxVnd)assert.ok(a.sources.length>1,a.name)
    for(const [open,close] of a.openRanges??[])assert.ok(open<close)
  }
})
test('city guides cover every city outside Đà Lạt and name their source',()=>{
  const guides=JSON.parse(read('packages/test-fixtures/data/City_Guides.json')),all=[...guides.attractions,...guides.restaurants]
  assert.equal(new Set(all.map(x=>x.id)).size,all.length)
  for(const {label} of locations){
    const c=sights.centers.find(x=>x.location===label),near=all.filter(x=>x.location===label)
    assert.ok(guides.attractions.filter(x=>x.location===label).length>=7&&guides.restaurants.filter(x=>x.location===label).length>=5,label)
    for(const p of near)assert.ok(Math.abs(p.latitude-c.centerLatitude)<.3&&Math.abs(p.longitude-c.centerLongitude)<.3,p.name)
  }
  // Đà Lạt has its own seed file; only its added cafés and vegetarian places live here, without a stated price.
  assert.ok(all.every(x=>locations.some(l=>l.label===x.location)||x.location==='Đà Lạt'&&x.priceMinVnd===null))
  for(const a of guides.attractions){
    assert.match(a.sources[0],/openstreetmap/);assert.ok(!a.ticketMaxVnd,'A paid ticket needs a page that states it')
    for(const [open,close] of a.openRanges??[])assert.ok(open<close,a.name)
  }
  for(const r of guides.restaurants){assert.match(r.source,/openstreetmap/);assert.ok(r.openTime<r.closeTime,r.name)}
})
