// One same-origin entry point. Express must see the original request bytes for Razorpay.
export const config = { api: { bodyParser: false } };
export { default } from '../backend/src/server.js';
