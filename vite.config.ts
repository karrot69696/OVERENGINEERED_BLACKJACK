import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Cloudflare's local database explorer has no password, and the dev server is open to the whole network.
process.env.X_LOCAL_EXPLORER = 'false';

/** Tells the page its network address, so a room link copied on "localhost" also opens on a phone. */
const networkAddress: Plugin = {
  name: 'network-address',
  transformIndexHtml: (_html, { server }) => {
    const address = server?.resolvedUrls?.network[0];
    return address ? [{ tag: 'meta', attrs: { name: 'network-address', content: address } }] : [];
  },
};

export default defineConfig({
  plugins: [react(), cloudflare(), networkAddress],
  server: { host: true }, // phones and other computers on the same network can join
  build: { target: 'es2023', chunkSizeWarningLimit: 900 },
  environments: {
    client: {
      // Art can have any file name ("Triệu Vân.png"), so the published one is only a hash.
      build: { rolldownOptions: { output: { assetFileNames: 'assets/[hash][extname]' } } },
    },
  },
});
