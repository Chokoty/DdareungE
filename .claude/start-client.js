// Launcher script: changes CWD to client/ then runs react-scripts start
const path = require('path');
process.chdir(path.join(__dirname, '..', 'client'));
require('../client/node_modules/react-scripts/scripts/start');
