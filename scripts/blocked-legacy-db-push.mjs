#!/usr/bin/env node

process.stderr.write(
  [
    "BLOCKED: legacy MySQL Drizzle db:push is disabled.",
    "Use reviewed Supabase migrations and the explicit Supabase CLI workflow.",
    "Do not connect production or import real customer data during local QA.",
    "",
  ].join("\n")
);
process.exitCode = 1;
