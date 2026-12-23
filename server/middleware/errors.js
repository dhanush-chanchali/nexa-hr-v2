import { z } from "zod";

export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}
export const badRequest = (message, fields) => new HttpError(400, message, fields);
export const forbidden = (message = "You don't have access to this") => new HttpError(403, message);
export const notFound = (message = "Not found") => new HttpError(404, message);
export const conflict = (message) => new HttpError(409, message);

// Checks input against a zod schema. Unknown fields are dropped, so a request can't
// slip in something like emp_id or status that the route doesn't accept.
export function parse(schema, input) {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const { fieldErrors, formErrors } = z.flattenError(result.error);
  const fields = Object.fromEntries(Object.entries(fieldErrors).map(([k, v]) => [k, v[0]]));
  const [name, message] = Object.entries(fields)[0] || [];
  throw badRequest(name ? `${name.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase())}: ${message}` : formErrors[0] || "Check the form and try again", fields);
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  let { status, message } = err;
  if (!(err instanceof HttpError)) {
    if (err.type === "entity.parse.failed") [status, message] = [400, "That request wasn't valid JSON"];
    else if (err.type === "entity.too.large") [status, message] = [413, "That file is too large. The limit is 10 MB."];
    else if (/UNIQUE constraint failed/.test(err.message)) [status, message] = [409, "That already exists"];
    else {
      console.error(`[${req.id}]`, err);
      [status, message] = [500, "Something went wrong on our side"];
    }
  }
  res.status(status).json({ message, fields: err.fields, request_id: req.id });
}
