import app from '../../worker/index';
import type { Env } from '../../worker/dbRouter';

export const onRequest: PagesFunction<Env> = (context) => {
  return app.fetch(context.request, context.env, context);
};
