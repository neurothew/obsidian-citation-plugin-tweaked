const { writeFileSync } = require('fs');
const { version } = require('./package.json');
const manifest = require('./manifest.json');
const versions = require('./versions.json');

// The historical manifest predates the minimum recorded for 0.6.0.
if (manifest.version === '0.6.0' && manifest.minAppVersion === '0.9.20') {
  manifest.minAppVersion = versions['0.6.0'];
}
manifest.version = version;
versions[version] = manifest.minAppVersion;

writeFileSync('manifest.json', JSON.stringify(manifest, null, '\t') + '\n');
writeFileSync('versions.json', JSON.stringify(versions, null, 2) + '\n');
console.log('Updated CitationsTweaked to ' + version + '. Run tests and build before committing.');
