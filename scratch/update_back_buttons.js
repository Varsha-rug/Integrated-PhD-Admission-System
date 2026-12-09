const fs = require('fs');
const path = require('path');

const dir = 'PTU PHD QUALIFICATION New/PTU PHD QUALIFICATION PROCESS/frontend/dashboards';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.html'));

files.forEach(f => {
  const p = path.join(dir, f);
  let content = fs.readFileSync(p, 'utf8');
  let changed = false;
  if (content.includes("window.location.href = 'http://localhost:8000';")) {
    content = content.replace(
      /window\.location\.href = 'http:\/\/localhost:8000';/g,
      "const host = window.location.hostname || 'localhost'; window.location.href = 'http://' + host + ':8000/#rd';"
    );
    changed = true;
  }
  if (content.includes('href="http://localhost:8000"')) {
    content = content.replace(/href="http:\/\/localhost:8000"/g, 'href="http://localhost:8000/#rd"');
    changed = true;
  }
  if (changed) {
    fs.writeFileSync(p, content, 'utf8');
    console.log('Updated: ' + f);
  }
});

// Also update scholar.js and validation.js
const jsFiles = [
  'PTU PHD QUALIFICATION New/PTU PHD QUALIFICATION PROCESS/frontend/js/scholar.js',
  'PTU PHD QUALIFICATION New/PTU PHD QUALIFICATION PROCESS/frontend/js/validation.js'
];

jsFiles.forEach(f => {
  if (fs.existsSync(f)) {
    let content = fs.readFileSync(f, 'utf8');
    if (content.includes("window.location.href = 'http://localhost:8000';") || content.includes('window.location.href = "http://localhost:8000";')) {
      content = content.replace(
        /window\.location\.href = ['"]http:\/\/localhost:8000['"];/g,
        "const host = window.location.hostname || 'localhost'; window.location.href = 'http://' + host + ':8000/#rd';"
      );
      fs.writeFileSync(f, content, 'utf8');
      console.log('Updated: ' + f);
    }
  }
});
