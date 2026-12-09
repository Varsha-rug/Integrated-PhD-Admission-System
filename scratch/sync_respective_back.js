const fs = require('fs');
const path = require('path');

const dir = 'PTU PHD QUALIFICATION New/PTU PHD QUALIFICATION PROCESS/frontend/dashboards';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.html'));

files.forEach(f => {
  const p = path.join(dir, f);
  let content = fs.readFileSync(p, 'utf8');
  let changed = false;

  // Replace onclick target to goBackToRespectiveDashboard
  if (content.includes('onclick="goBackToResearchDirector()"')) {
    content = content.replace(/onclick="goBackToResearchDirector\(\)"/g, 'onclick="goBackToRespectiveDashboard()"');
    changed = true;
  }
  if (content.includes('function goBackToResearchDirector()')) {
    content = content.replace(/function goBackToResearchDirector\(\)/g, 'function goBackToRespectiveDashboard()');
    changed = true;
  }

  // Update text label appropriately
  if (f.includes('research_director')) {
    content = content.replace(/← Back to Research Director/g, '← Back to Research Director Dashboard');
    changed = true;
  } else if (f.includes('associate_dean')) {
    content = content.replace(/← Back to Research Director/g, '← Back to Associate Dean Dashboard');
    changed = true;
  } else if (f.includes('scholar_profile')) {
    content = content.replace(/← Back to Research Director/g, '← Back to Scholar Dashboard');
    changed = true;
  } else if (f.includes('validation') || f.includes('consolidated_marks')) {
    content = content.replace(/← Back to Research Director/g, '← Back to Scrutinizer Dashboard');
    changed = true;
  } else {
    content = content.replace(/← Back to Research Director/g, '← Back to PhD Portal');
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(p, content, 'utf8');
    console.log('Synchronized back button in: ' + f);
  }
});
