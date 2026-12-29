const assert = require('node:assert/strict')
const fs = require('node:fs')
const Module = require('node:module')
const path = require('node:path')
const test = require('node:test')
const typescript = require('typescript')

const filename = path.resolve(__dirname, '../components/office/workspace.ts')
const source = fs.readFileSync(filename, 'utf8')
const compiled = typescript.transpileModule(source, {
  compilerOptions: { module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022 },
}).outputText
const workspaceModule = new Module(filename, module)
workspaceModule.filename = filename
workspaceModule.paths = module.paths
workspaceModule._compile(compiled, filename)
const { readWorkspaceSnapshot } = workspaceModule.exports

const handles = new Map()
globalThis.indexedDB = {
  open() {
    const request = {}
    queueMicrotask(() => {
      request.result = {
        transaction() {
          return {
            objectStore() {
              return {
                get(key) {
                  const lookup = {}
                  queueMicrotask(() => {
                    lookup.result = handles.get(key)
                    lookup.onsuccess()
                  })
                  return lookup
                },
              }
            },
          }
        },
      }
      request.onsuccess()
    })
    return request
  },
}

function file(name, content = 'conteúdo de teste') {
  return {
    kind: 'file',
    name,
    async getFile() {
      return { size: Buffer.byteLength(content), async text() { return content } }
    },
  }
}

function directory(name, entries, permission = 'granted') {
  return {
    kind: 'directory',
    name,
    async queryPermission() { return permission },
    async *values() { yield* entries },
  }
}

function access(id) {
  return { enabled: true, spaces: [], directories: [{ id, name: 'projeto', description: '', write: false }] }
}

test('inclui conteúdo de subpastas profundas sem ler diretórios ignorados', async () => {
  let nested = file('arquivo.ts', 'conteúdo da subpasta')
  for (let index = 0; index < 20; index += 1) nested = directory(`nivel${index}`, [nested])
  handles.set('agent-directory:deep', directory('projeto', [
    nested,
    directory('.git', [file('privado.ts', 'não incluir')]),
    directory('node_modules', [file('dependencia.ts', 'não incluir')]),
    file('.env', 'não incluir'),
  ]))

  const snapshot = await readWorkspaceSnapshot(access('deep'))
  assert.equal(snapshot.includedFiles, 1)
  assert.match(snapshot.context, /nivel19\/nivel18\/.*\/nivel0\/arquivo\.ts/)
  assert.match(snapshot.context, /conteúdo da subpasta/)
  assert.doesNotMatch(snapshot.context, /não incluir/)
})

test('avisa quando a varredura excede o limite de arquivos', async () => {
  handles.set('agent-directory:large', directory('projeto', Array.from({ length: 301 }, (_, index) => file(`arquivo${index}.ts`))))

  const snapshot = await readWorkspaceSnapshot(access('large'))
  assert.match(snapshot.context, /Varredura parcial em dir-large/)
  assert.match(snapshot.context, /outros caminhos podem não aparecer/)
})

test('distribui a busca entre subpastas antes de aprofundar', async () => {
  const manyFiles = Array.from({ length: 300 }, (_, index) => file(`arquivo${index}.ts`))
  handles.set('agent-directory:breadth', directory('projeto', [
    directory('primeira', [directory('profunda', manyFiles)]),
    directory('segunda', [file('importante.ts', 'conteúdo da segunda pasta')]),
  ]))

  const snapshot = await readWorkspaceSnapshot(access('breadth'))
  assert.match(snapshot.context, /dir-breadth\/segunda\/importante\.ts/)
  assert.match(snapshot.context, /conteúdo da segunda pasta/)
  assert.match(snapshot.context, /Varredura parcial/)
})

test('não lê diretórios sem permissão', async () => {
  handles.set('agent-directory:denied', directory('projeto', [file('arquivo.ts')], 'denied'))
  await assert.rejects(readWorkspaceSnapshot(access('denied')), /Reautorize a leitura/)
})