// docs/ の中身から sw.js の番号を作って書き込む: node tools/stamp.js
const fs = require('fs'), path = require('path'), D = path.join(__dirname, '../docs'), SW = path.join(D, 'sw.js');
const RE = /'atoaji-v3-[0-9a-f]+'/;
function want() {
  const h = require('crypto').createHash('sha256');
  for (const f of fs.readdirSync(D).filter(f => !f.startsWith('.')).sort()) {
    let b = fs.readFileSync(path.join(D, f)); if (!/\.png$/.test(f)) b = Buffer.from(b.toString('utf8').replace(/\r/g, ''));
    h.update(f).update(f === 'sw.js' ? b.toString().replace(RE, '') : b);
  }
  return `'atoaji-v3-${h.digest('hex').slice(0, 8)}'`;
}
const now = () => fs.readFileSync(SW, 'utf8').match(RE)[0];
module.exports = { want, now };
if (require.main === module) { fs.writeFileSync(SW, fs.readFileSync(SW, 'utf8').replace(RE, want())); console.log(now()); }
