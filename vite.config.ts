import { networkInterfaces } from 'node:os';
import { gzipSync } from 'node:zlib';
import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Cloudflare's local database explorer has no password, and the dev server is open to the whole network.
process.env.X_LOCAL_EXPLORER = 'false';

/** Tells the page its network address, so a room link copied on "localhost" also opens on a phone. */
const networkAddress: Plugin = {
  name: 'network-address',
  transformIndexHtml: (_html, { server }) => {
    const local = server?.resolvedUrls?.local[0];
    // Looked up for every page: a laptop gets a new address on every wifi, and Vite only looks when it starts.
    const now = Object.values(networkInterfaces()).flat().find((a) => a?.family === 'IPv4' && !a.internal);
    if (!local || !now || server.config.server.host !== true) return [];
    return [{ tag: 'meta', attrs: { name: 'network-address', content: local.replace('localhost', now.address) } }];
  },
};

/** Without this a phone loads 13 MB before it shows anything: source maps mostly, which only help on this computer. */
const lightForPhones: Plugin = {
  name: 'light-for-phones',
  configureServer({ middlewares }) {
    middlewares.use((request, reply, next) => {
      const here = /^(::1|(::ffff:)?127\..*)$/.test(request.socket.remoteAddress ?? '');
      if (here || !request.headers['accept-encoding']?.includes('gzip')) return next();
      const end = reply.end.bind(reply) as (body?: unknown, ...rest: unknown[]) => typeof reply;
      reply.end = (body?: unknown, ...rest: unknown[]) => {
        if (typeof body !== 'string' || !String(reply.getHeader('content-type')).includes('javascript')) return end(body, ...rest);
        reply.setHeader('Content-Encoding', 'gzip');
        return end(gzipSync(body.replace(/\n\/\/# sourceMappingURL=data:.*\s*$/, ''), { level: 1 }), ...rest);
      };
      next();
    });
  },
};

export default defineConfig({
  plugins: [react(), cloudflare(), networkAddress, lightForPhones],
  server: { host: true }, // phones and other computers on the same network can join
  build: { target: 'es2023', chunkSizeWarningLimit: 900 },
  environments: {
    client: {
      // Art can have any file name ("Triệu Vân.png"), so the published one is only a hash.
      build: { rolldownOptions: { output: { assetFileNames: 'assets/[hash][extname]' } } },
    },
  },
});
