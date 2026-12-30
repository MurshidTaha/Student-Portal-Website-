const fs = require('node:fs');
const path = require('node:path');

fs.cpSync(path.resolve(__dirname, '../../frontend'), path.resolve(__dirname, '../public'), {
  recursive: true,
  force: true,
});
