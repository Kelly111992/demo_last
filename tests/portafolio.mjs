import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';

test('las 18 experiencias tienen una vista previa propia y disponible sin JavaScript',()=>{
  const images=new Set();
  for(const group of ['demos','sitios']){
    for(const name of readdirSync('demos-ia/'+group,{withFileTypes:true})){
      if(!name.isDirectory()) continue;
      const html=readFileSync('demos-ia/'+group+'/'+name.name+'/index.html','utf8');
      const meta=property=>{
        const matches=[...html.matchAll(new RegExp('<meta property="og:'+property+'" content="([^"]+)"','g'))];
        assert.equal(matches.length,1,name.name+' / '+property);
        return matches[0][1];
      };
      meta('title');
      meta('description');
      const url=new URL(meta('image'));
      assert.equal(url.origin,'https://demos-claveai.vercel.app');
      assert.ok(statSync('demos-ia'+url.pathname).size>1000);
      images.add(url.href);
    }
  }
  assert.equal(images.size,18);
});
