// Copies the MediaPipe WebAssembly runtime from node_modules into public/.
//
// MediaPipe normally loads its WASM files from a CDN. To work fully offline,
// RepCount serves them from its own origin instead, so the service worker can
// precache them together with the rest of the app. Only the non-module
// variant is copied, because that is the one `FilesetResolver.forVisionTasks`
// loads by default.
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')
const target = join(root, 'public', 'mediapipe')

mkdirSync(target, { recursive: true })
for (const file of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  copyFileSync(join(source, file), join(target, file))
  console.log(`copied ${file} -> public/mediapipe/`)
}
