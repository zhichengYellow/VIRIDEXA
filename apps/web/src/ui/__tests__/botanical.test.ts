import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { botanicalAsset, botanicalSrcset, showcaseCrops } from '../botanical.ts'

test('illustrations match an evidenced species while keeping unillustrated taxa empty',()=>{
 assert.equal(botanicalAsset('Ginkgo biloba L.')?.species,'Ginkgo biloba')
 assert.equal(botanicalAsset('Jatropha curcas')?.kind,'plate')
 assert.equal(botanicalAsset('Camellia oleifera')?.credit,'USDA ARS')
 for(const name of [undefined,null,'','Ginkgo macrophylla','Cycas revoluta Thunb.','银杏'])assert.equal(botanicalAsset(name),undefined)
})
test('species image is never assigned to a named infraspecific taxon or cultivar',()=>{
 for(const name of ['Ginkgo biloba var. cylindrica','Ginkgo biloba f. aurea','Ginkgo biloba subsp. test','Ginkgo biloba × test',"Ginkgo biloba 'Fastigiata'"])assert.equal(botanicalAsset(name),undefined)
})

test('showcase crops provide licensed local responsive photos without inferring other taxa', () => {
  assert.equal(showcaseCrops.length, 5)
  for (const crop of showcaseCrops) {
    assert.equal(botanicalAsset(crop.species)?.file, crop.file)
    assert.equal(botanicalAsset(`${crop.species} subsp. example`), undefined)
    assert.ok(botanicalSrcset(crop).includes(`${crop.file} `))
    for (const variant of crop.variants) {
      const bytes = readFileSync(new URL(`../../../public${variant.file}`, import.meta.url))
      assert.equal(bytes.subarray(8, 12).toString(), 'WEBP')
    }
  }
})
