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
