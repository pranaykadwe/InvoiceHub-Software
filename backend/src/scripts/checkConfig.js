import 'dotenv/config';
import { hostedErrors } from '../config/hosting.js';

const errors = hostedErrors();
if (errors.length) {
  for (const error of errors) console.error('FAIL:', error);
  process.exitCode = 1;
} else {
  console.log('Configuration format checks passed. Database permissions and TLS require separate verification.');
  if (!process.env.FAST2SMS_API_KEY) console.warn('SMS registration and phone recovery unavailable.');
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) console.warn('Subscription webhooks disabled.');
}
