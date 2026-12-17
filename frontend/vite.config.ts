import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { readFileSync, realpathSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { resolve, relative, extname } from 'node:path'
import type { Plugin } from 'vite'

// PCBKit assets pinned to the tested release. Production requires explicit opt-in.
const pcbkitHashes: Record<string, string> = {
  'cc1plus.js':'7822d4b725b9a9d2f5bd762c4c2b8f16a27ba8e5f6091d5c3f33f8762c34a798',
  'cc1plus.wasm':'24f256cc1e0a7385ef20ef16a5ec23531bc3d287dbb2accca1ad7c5e8554f1c7',
  'avr-as.js':'f2a8cb8a2fdc154218e409c6fa1f479ea13da22a23c1eeab91a983e7bdb3bc78',
  'avr-ld.js':'a30ba2b9f21076732b3adbe961b7afd53359c4a0e094fd1081b5929b4b3b4db3',
  'objcopy.js':'18cff8f62f630b7fcb2714521c26d9070754957a108f0e85b04a61e6d373a97d',
  'sdk.bin':'457ad6f18818f873810233611f0b8209786276d9c09340227bff794e31fb6c45',
}
const productionEnabled = process.env.EB_PCBKIT_PRODUCTION === '1'
function productionWasm(): Plugin {
  return {
    name: 'electrobridge-production-pcbkit', apply: 'build',
    generateBundle() {
      if (!productionEnabled) return
      const root=realpathSync(resolve(process.env.EB_PCBKIT_RUNTIME_DIR || resolve(homedir(),'ElectroBridge-PCBKit-Lab/runtime')))
      const emit=(name:string,source:Buffer|string)=>this.emitFile({type:'asset',fileName:'__eb_wasm/'+name,source})
      for(const [name,hash] of Object.entries(pcbkitHashes)) {
        const file=realpathSync(resolve(root,name))
        if(relative(root,file)!==name||!statSync(file).isFile()) throw Error('Invalid PCBKit asset: '+name)
        const bytes=readFileSync(file)
        if(createHash('sha256').update(bytes).digest('hex')!==hash) throw Error('PCBKit hash mismatch: '+name)
        emit(name,bytes)
      }
      for(const name of ['NOTICE.json','licenses.tar.gz','manifest.json']) {
        const file=realpathSync(resolve(root,name))
        if(relative(root,file)!==name||!statSync(file).isFile()) throw Error('Missing PCBKit notice: '+name)
        const bytes=readFileSync(file)
        if(!bytes.length) throw Error('Empty PCBKit notice: '+name)
        emit(name,bytes)
      }
      emit('worker.js',readFileSync(resolve('src/pcbkitWorker.js')))
      emit('SOURCE_AND_LICENSES.txt',[
        'ElectroBridge uses unmodified PCBKit AVR toolchain release avr-gcc-15.2.0-pcbkit-4.',
        'Corresponding source archives (including Arduino AVR core and libraries):',
        'https://github.com/pcbkit-io/toolchain/releases/tag/avr-gcc-15.2.0-pcbkit-4',
        'Build recipe, Dockerfile and source hash manifest at the release tag:',
        'https://github.com/pcbkit-io/toolchain/tree/avr-gcc-15.2.0-pcbkit-4/avr',
        'Upstream license and copyright notices: NOTICE.json and licenses.tar.gz in this directory.',
        'Runtime checksums: manifest.json in this directory.',
        'Additional license texts:',
        '/third-party/pcbkit/GPL-3.0.txt',
        '/third-party/pcbkit/LGPL-3.0.txt',
        '/third-party/pcbkit/LGPL-2.1.txt',
        '/third-party/pcbkit/EMSCRIPTEN-LICENSE.txt',
        'Pinned build recipe:',
        'https://github.com/pcbkit-io/toolchain/tree/58a15c764b5f0b3b8ac9134ec040a552c35b59ce/avr',
        'ElectroBridge adapter: worker.js in this directory.',
        'No Arduino hardware upload. Core-only C++ sketch support; no full .ino preprocessing.',
        ''
      ].join('\n'))
    }
  }
}
function localWasm(): Plugin {
  return {
    name: 'electrobridge-local-pcbkit', apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__eb_wasm', (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode=405; res.end(); return }
        try {
          const name=decodeURIComponent((req.url||'/').split('?')[0]).replace(/^\/+/, '')
          let bytes: Buffer
          if(name==='worker.js') {
            bytes=readFileSync(resolve(server.config.root,'src/pcbkitWorker.js'))
          } else {
            if(!Object.prototype.hasOwnProperty.call(pcbkitHashes,name)) throw Error('Not a PCBKit runtime file')
            const root=realpathSync(resolve(homedir(),'ElectroBridge-PCBKit-Lab/runtime'))
            const file=realpathSync(resolve(root,name))
            if(relative(root,file)!==name||!statSync(file).isFile())throw Error('Invalid runtime file')
            bytes=readFileSync(file)
            if(createHash('sha256').update(bytes).digest('hex')!==pcbkitHashes[name])throw Error('Runtime hash mismatch')
          }
          const ext=extname(name).toLowerCase()
          res.setHeader('Content-Type',ext==='.js'?'text/javascript':ext==='.wasm'?'application/wasm':'application/octet-stream')
          res.setHeader('X-Content-Type-Options','nosniff')
          res.setHeader('Cache-Control','no-store')
          res.setHeader('Content-Length',bytes.byteLength)
          res.end(req.method==='HEAD'?undefined:bytes)
        } catch { res.statusCode=404; res.end('Local PCBKit asset missing or invalid') }
      })
    }
  }
}

export default defineConfig({
  define: { __EB_PCBKIT_PROD__: JSON.stringify(productionEnabled) },
  plugins: [react(), localWasm(), productionWasm()],

  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,

    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8002',
        changeOrigin: true,
      },
    },
  },
})
