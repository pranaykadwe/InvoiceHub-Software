import { database, transaction } from '../config/postgres.js';

// Commit before sending success. A failed operation rolls back stock, payments,
// balances, invoice numbering and subscription usage together.
export function writeRoute(handler) {
  return async (req, res, next) => {
    try {
      const result = await transaction(async () => {
        const company = req.companyId || req.params.id || req.user?.companyId;
        if (company) await database().query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[String(company)]);
        let body, status = 200;
        const response = {
          status(value) { status = value; return this; },
          json(value) { body = value; },
        };
        await handler(req, response, error => { if (error) throw error; });
        if (body === undefined) throw new Error('Write handler returned no response');
        if (status >= 400) throw Object.assign(new Error('Write rejected'), { reply:{status,body} });
        return {status, body};
      });
      res.status(result.status).json(result.body);
    } catch (error) {
      if (error.reply) return res.status(error.reply.status).json(error.reply.body);
      next(error);
    }
  };
}
