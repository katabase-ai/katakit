const headers = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

// oxlint-disable-next-line import/no-default-export -- Vite loads the default export.
export default { server: { headers }, preview: { headers } };
