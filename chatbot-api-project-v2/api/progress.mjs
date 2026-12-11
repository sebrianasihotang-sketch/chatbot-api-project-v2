import { server } from '../server.mjs';

export const config = { api: { bodyParser: false } };

export default function progress(req, res) {
  server.emit('request', req, res);
}
