// Development: /api goes to the API of NERDZ (NERDZ_API to use another one, e.g. a local one).
// In production the web server does the same: see deploy/Caddyfile.
export default {
  '/api': {
    target: process.env.NERDZ_API || 'https://api.nerdz.eu',
    changeOrigin: true,
    pathRewrite: { '^/api': '' },
  },
};
