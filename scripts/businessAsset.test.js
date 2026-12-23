import test from 'node:test'
import assert from 'node:assert/strict'
import {businessAsset} from '../server/businessAsset.js'

const parse=path=>businessAsset('https://res.cloudinary.com/test/'+path,'test')
test('Authenticated proof downloads accept signed and legacy Cloudinary URLs',()=>{
  for(const sig of ['', 's--aB_1-2CD--/']){
    assert.deepEqual(parse('image/authenticated/'+sig+'v123/doc-1.png'),{type:'image',id:'doc-1',format:'png'})
    assert.deepEqual(parse('raw/authenticated/'+sig+'v123/note.txt'),{type:'raw',id:'note',format:'txt'})
  }
})
test('Reject unrelated clouds, transformations, public assets and invalid paths',()=>{
  assert.equal(businessAsset('https://res.cloudinary.com/other/image/authenticated/v1/id.pdf','test'),null)
  for(const path of ['image/upload/v1/id.png','image/authenticated/w_500/v1/id.jpg','raw/authenticated/v1/../id.txt','image/authenticated/v1/id.png?x'])assert.equal(parse(path),null)
})

import {imageUrls} from '../server/ownerPortal.js'

test('Owner payout proof accepts signed images only from the configured cloud',()=>{
 const old=process.env.CLOUDINARY_URL
 try{
  process.env.CLOUDINARY_URL='cloudinary://example:example@test'
  const load=path=>imageUrls({images:[{url:'https://res.cloudinary.com/'+path}]})
  assert.match(load('test/image/authenticated/s--aB_1-2CD--/v123/doc-1.png')[0],/image\/download/)
  assert.throws(()=>load('other/image/authenticated/v123/doc-1.png'))
  assert.throws(()=>load('test/raw/authenticated/v123/doc-1.png'))
 }finally{
  if(old===undefined)delete process.env.CLOUDINARY_URL
  else process.env.CLOUDINARY_URL=old
 }
})
