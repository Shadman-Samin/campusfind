const fs = require('node:fs');
const path = require('node:path');
const entries = JSON.parse(fs.readFileSync(path.join(__dirname, 'rollback.json'), 'utf8'));
const changes = entries.map(({ file, block }) => {
  const source = fs.readFileSync(file, 'utf8');
  if (!source.includes(block) || source.indexOf(block) !== source.lastIndexOf(block)) {
    throw new Error(`The animation block has changed in ${file}; no files were modified.`);
  }
  return { file, source: source.replace(block, '') };
});
for (const { file, source } of changes) fs.writeFileSync(file, source);
console.log('Removed the home route illustration and styles. Other edits were preserved.');
