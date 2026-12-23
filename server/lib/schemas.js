import { z } from "zod";
import { isRealDate } from "./dates.js";

export const text = (max = 200) => z.string({ error: "is required" }).trim().min(1, "is required").max(max, `must be ${max} characters or fewer`);
export const optionalText = (max = 200) => z.string().trim().max(max, `must be ${max} characters or fewer`).nullish().transform((v) => v || null);
export const date = z.string({ error: "is required" }).refine(isRealDate, "must be a valid date");
export const month = z.string({ error: "is required" }).regex(/^\d{4}-(0[1-9]|1[0-2])$/, "must be a month like 2026-11");
export const amount = z.coerce.number({ error: "must be a number" }).positive("must be more than zero").max(100000000, "is too large");
export const email = z.string({ error: "is required" }).trim().toLowerCase().pipe(z.email("must be a valid email address"));
export const id = z.coerce.number({ error: "is not valid" }).int("is not valid").positive("is not valid");
export const password = z.string({ error: "is required" }).min(10, "must be at least 10 characters").max(128, "is too long")
  .refine((v) => /[a-z]/i.test(v) && /\d/.test(v), "needs at least one letter and one number");
