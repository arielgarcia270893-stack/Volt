import fs from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
const root=process.argv[2]||'../web'
const read=p=>fs.readFileSync(root+'/'+p,'utf8')
const markup=Function('return '+read('lib/volt-shell.ts').split('const markup = ')[1].split(';\n\nexport async')[0].replace('driver:boolean','driver'))()
for(const file of ['icon-192.png','icon-512.png','style.css','favicon.svg','privacidade.html'])fs.copyFileSync(root+'/public/'+file,'www/'+file)
for(const driver of [false,true]){
 const html=markup(driver).replace(/<section id="alerts".*?<\/script>/,'').replace(/<link rel="manifest".*?>/,'').replace('href="/motorista"','href="/driver.html"').replace('<main id="app"', '<div class="mobile-note">PILOTO LOCAL · Use somente dados fictícios</div><main id="app"')
 fs.writeFileSync('www/'+(driver?'driver':'index')+'.html',html)
}
const source=read('public/app.js').replaceAll('fetch(\'/api/demo-state\',','localCall(')
 .replace(/if\('serviceWorker'.*?;\n/,'')
 .replace(/<a class="btn gold wide" href="\/motorista\/financeiro">.*?<\/a>/,'')
 .replace(/<aside class="panel"><h2>Asaas<\/h2>.*?<\/aside>/,'')
 .replace(/<aside class="panel"><h3>Instalar no celular.*?<\/aside>/,'')
 .replace('no banco da Volt','somente neste aparelho').replaceAll('Sincronizado','Salvo no aparelho')
 .replace('A simulação não usa','Os dois perfis simulados compartilham este aparelho. A simulação não usa')
const helpers=stripTypeScriptTypes(read('lib/riders.ts')).replaceAll('export ','')
fs.writeFileSync('www/app.js',source+'\n'+helpers+'\n'+fs.readFileSync('local.js','utf8'))
fs.appendFileSync('www/style.css','\n.mobile-note{font-size:12px;text-align:center;padding:10px;background:#f2e6cd;color:#453317}.bottom-nav{padding-bottom:env(safe-area-inset-bottom,0px)}')
