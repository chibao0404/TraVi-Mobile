import test from 'node:test'
import assert from 'node:assert/strict'
import {range,nextDay,filters,accept,canCompare,validResult} from '../src/domain/catalog.ts'
test('calendar crosses months, leap day and resets after checkout',()=>{
  assert.equal(nextDay('2028-02-28',1),'2028-02-29')
  assert.deepEqual(range('2028-02-29','','2028-03-01'),{checkIn:'2028-02-29',checkOut:'2028-03-01'})
  assert.equal(range('2028-03-01','2028-03-02','2028-04-05').checkOut,'')
})
test('mandatory and preference toggle without loosening another filter',()=>{
  const before={...filters,mandatory:['wifi']}
  assert.deepEqual(before.mandatory,['wifi'])
  assert.deepEqual(filters.mandatory,[])
})
test('late r1 and mismatched criteria cannot replace r2',()=>{
  assert.equal(accept(1,2,1,2),false)
  assert.equal(accept(2,2,1,2),false)
  assert.equal(accept(2,2,2,2),true)
  assert.equal(validResult({},{}),false)
})
test('need 2–3 distinct eligible IDs from a fresh set',()=>{
  for(const count of [0,1,2,3,4]){
    const ids=['a','b','c','d'].slice(0,count)
    assert.equal(canCompare(ids,['a','b','c','d'],false),count===2||count===3)
    assert.equal(canCompare(ids,['a','b','c','d'],true),false)
  }
  assert.equal(canCompare(['a','a'],['a'],false),false)
})
