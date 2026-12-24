import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read = path => readFileSync(new URL('../server/'+path, import.meta.url),'utf8');
const source = read('src/routes/index.ts');
const routes = [...source.matchAll(/^\s*apiRouter\.(\w+)\(\s*['"]([^'"]+)['"]/gm)]
  .map(([,method,path]) => method+' '+path.replace(/:(\w+)/g,'{$1}'));
const spec = JSON.parse(read('docs/openapi.json'));
const documented = Object.entries(spec.paths).flatMap(([path,ops]) =>
  Object.keys(ops).filter(m => /^(get|put|patch|delete|post|head|options|trace)$/.test(m)).map(m => m+' '+path));
assert(routes.length && routes.length === (source.match(/^\s*apiRouter\./gm)||[]).length, 'Inspect new router syntax');
assert.deepEqual(routes.sort(),documented.sort());
console.log(routes.length,'method/path pairs match OpenAPI');
