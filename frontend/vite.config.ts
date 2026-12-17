import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { createReadStream, readFileSync, realpathSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { resolve, relative, isAbsolute, extname } from 'node:path'
import type { Plugin } from 'vite'

// Local-only raw assets: no package installation or production asset copying.
function localWasm(): Plugin {
  return {
    name: 'electrobridge-local-wasm', apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__eb_wasm', (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode=405; res.end(); return }
        try {
          const root=realpathSync(resolve(homedir(),'ElectroBridge-WASM-Lab/node_modules/@horang-corp/avr-gcc-wasm'))
          const path=decodeURIComponent((req.url||'/').split('?')[0]).replace(/^\/+/, '')
          const file=realpathSync(resolve(root,path))
          const rel=relative(root,file)
          if (!rel || rel.startsWith('..') || isAbsolute(rel) || !statSync(file).isFile()) throw Error('Not a package file')
          const ext=extname(file).toLowerCase()
          const mime=ext==='.js'||ext==='.mjs'?'text/javascript':ext==='.wasm'?'application/wasm':ext==='.json'?'application/json':'application/octet-stream'
          res.setHeader('Content-Type',mime)
          res.setHeader('X-Content-Type-Options','nosniff')
          // Local overlay: preserve the installed package and expose its linked ELF only.
          if (rel === 'firmware-builder.js') {
            const source=readFileSync(file,'utf8').replace(/\r\n/g,'\n')
            if(createHash('sha256').update(source).digest('hex')!=='aa8c74e3aa06a5c50d9590e9d2a965337b469db238710f9b1ca1efe053527385') throw Error('Unrecognized WASM builder')
            const patched=source.replace('    hex,\n    sensors:', '    hex,\n    elf,\n    sensors:')
            if(patched===source)throw Error('ELF overlay failed')
            res.setHeader('Cache-Control','no-store')
            res.setHeader('Content-Length',Buffer.byteLength(patched))
            res.end(req.method==='HEAD'?undefined:patched);return
          }
          res.setHeader('Content-Length',statSync(file).size)
          if(req.method==='HEAD'){res.end();return}
          const stream=createReadStream(file); stream.on('error',()=>res.destroy()); res.on('close',()=>stream.destroy()); stream.pipe(res)
        } catch { res.statusCode=404; res.end('Local WASM asset not found') }
      })
    }
  }
}

export default defineConfig({
  plugins: [react(), localWasm()],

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
