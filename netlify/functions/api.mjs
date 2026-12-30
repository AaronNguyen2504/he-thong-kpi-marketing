// Bản chạy trên Netlify: cùng API với server.js, số liệu lưu trong Netlify Blobs.
import { getStore } from '@netlify/blobs';
import { handle } from '../../may-chu/api.mjs';

const store = () => {
  const blobs = getStore({ name: 'kpi', consistency: 'strong' });
  return {
    async read() { const r = await blobs.getWithMetadata('data', { type: 'json' }); return r && { data: r.data, version: r.etag }; },
    async write(data, version) {
      const cur = await this.read();
      if ((cur?.version || '') !== version) return false;
      if (cur) await blobs.setJSON('previous', cur.data);
      return (await blobs.setJSON('data', data, version ? { onlyIfMatch: version } : { onlyIfNew: true })).modified;
    },
  };
};
export default (req, context) => handle(req, store(), process.env, context.ip);
export const config = { path: '/api/*' };
