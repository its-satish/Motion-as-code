// MOC shared engine. One engine, many projects: the project folder is chosen with the
// MOC_PROJECT environment variable (absolute path, set by tools/moc.py).
//   /audio/*  -> <project>/voice/*      (voiceover.mp3)
//   /data/*   -> <project>/data/*       (lyrics.json, audio.json)
//   /assets/* -> <project>/assets/*     (images used by plates)
//   @project  -> <project>              (timeline.ts, project.json, scenes/)
//   @engine   -> app/src/engine,  @kit -> app/src/kit
import { defineConfig, type Plugin } from 'vite';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';

const APP = path.resolve(import.meta.dirname);
const PROJECT = process.env.MOC_PROJECT ? path.resolve(process.env.MOC_PROJECT) : '';
if (!PROJECT || !existsSync(path.join(PROJECT, 'timeline.ts'))) {
  throw new Error(`MOC_PROJECT must point to a project folder with timeline.ts (got "${process.env.MOC_PROJECT ?? ''}")`);
}
const MAP: Record<string, string> = { audio: 'voice', data: 'data', assets: 'assets' };

const TYPES: Record<string, string> = {
  '.json': 'application/json', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif',
};

/** Serve the project's voice/, data/ and assets/ files directly (works for any drive / folder name). */
function projectAssets(): Plugin {
  return {
    name: 'moc-project-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = /^\/(audio|data|assets)\/([^?#]*)/.exec(req.url ?? '');
        if (!m) return next();
        const file = path.join(PROJECT, MAP[m[1]!]!, decodeURIComponent(m[2]!));
        if (!file.startsWith(path.join(PROJECT, MAP[m[1]!]!)) || !existsSync(file) || !statSync(file).isFile()) {
          res.statusCode = 404;
          return res.end('not found');
        }
        res.setHeader('Content-Type', TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-cache');
        createReadStream(file).pipe(res);
      });
    },
  };
}

export default defineConfig({
  root: '.',
  publicDir: 'public',
  plugins: [projectAssets()],
  // MOC_NO_HMR=1: no live reload (renders must not reload mid-run when a file changes)
  server: { port: 5173, strictPort: false, hmr: process.env.MOC_NO_HMR ? false : undefined, fs: { strict: false, allow: [APP, PROJECT] } },
  resolve: {
    alias: {
      '@project': PROJECT,
      '@engine': path.join(APP, 'src/engine'),
      '@kit': path.join(APP, 'src/kit'),
    },
    // project files live outside app/: resolve their bare imports (three) from the engine's node_modules
    dedupe: ['three', 'opentype.js'],
  },
  optimizeDeps: { include: ['three', 'opentype.js'] },
  build: { target: 'esnext', assetsInlineLimit: 0 },
});
