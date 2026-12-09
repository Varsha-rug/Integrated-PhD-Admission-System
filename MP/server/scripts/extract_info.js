const fs = require('fs');
const path = require('path');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    file = path.join(dir, file);
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) results = results.concat(walk(file));
    else if (file.endsWith('.js')) results.push(file);
  });
  return results;
}

const files = walk('server/src');
const colSet = new Set();
const regex = /collection\(['"`]([a-zA-Z0-9_\-${}]+)['"`]/g;

files.forEach(f => {
  const content = fs.readFileSync(f, 'utf8');
  let m;
  while ((m = regex.exec(content)) !== null) {
    colSet.add(m[1]);
  }
});

console.log('Collections:', Array.from(colSet).sort());
