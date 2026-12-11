import { server } from '../server.mjs';

export const config = { api: { bodyParser: false } };

export default function chats(req, res) {
  server.emit('request', req, res);
}
