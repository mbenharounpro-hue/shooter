#!/bin/sh
# À lancer avant chaque envoi : numérote les scripts pour que les navigateurs ne mélangent pas deux versions.
cd "$(dirname "$0")" && python3 - <<'P'
import glob, json, re, time
v = time.strftime('%y%m%d%H%M')
s = open('index.html').read()
m = re.search(r'(<script type="importmap">)(.*?)(</script>)', s, re.S)
d = json.loads(m[2])
d['imports'] = {k: u for k, u in d['imports'].items() if not k.startswith('./js/')}
for f in sorted(glob.glob('js/*.js')):
    d['imports']['./' + f] = './' + f + '?v=' + v
s = s[:m.start(2)] + json.dumps(d, separators=(',', ':')) + s[m.end(2):]
s = re.sub(r'src="js/game\.js[^"]*"', 'src="js/game.js?v=' + v + '"', s)
open('index.html', 'w').write(s)
print('version', v)
P
