#!/usr/bin/env node

import { createWriteStream } from "node:fs";
import { once } from "node:events";
import { resolve } from "node:path";

const CLIENT_COUNT = 2000;
const HOUSEHOLD_SIZE = 4;
const OUTPUT_PATH = resolve("supabase/demo-seed.sql");
const WORKSPACE_ID = "00000000-0000-0000-0000-000000000001";

const surnames = ["A", "B", "C", "D", "E", "F", "G", "H", "J", "K"];
const givenNames = [
  "Alex",
  "Blair",
  "Casey",
  "Drew",
  "Emery",
  "Finley",
  "Gray",
  "Harper",
];
const cities = ["TPE", "NTP", "TYN", "TXG", "TNN", "KHH"];

function sqlString(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

function uuidFor(namespace, index) {
  const suffix = index.toString(16).padStart(12, "0");
  return `${namespace}-0000-4000-8000-${suffix}`;
}

function clientName(index) {
  const surname = surnames[index % surnames.length];
  const given =
    givenNames[Math.floor(index / surnames.length) % givenNames.length];
  return `皜祈岫${surname}${given}${String(index + 1).padStart(4, "0")}`;
}

async function write(stream, chunk) {
  if (!stream.write(chunk)) {
    await once(stream, "drain");
  }
}

async function main() {
  const stream = createWriteStream(OUTPUT_PATH, { encoding: "utf8" });

  await write(
    stream,
    [
      "-- Deterministic demo data only. Never replace with production data.",
      "begin;",
      "",
      `insert into public.workspaces (id, name) values ('${WORKSPACE_ID}', 'Insurance CRM Demo Workspace')`,
      "on conflict (id) do nothing;",
      "",
    ].join("\n")
  );

  for (let start = 0; start < CLIENT_COUNT; start += 250) {
    const end = Math.min(start + 250, CLIENT_COUNT);
    const values = [];

    for (let index = start; index < end; index += 1) {
      const clientId = uuidFor("20000000", index + 1);
      const code = `DEMO-${String(index + 1).padStart(6, "0")}`;
      const date = new Date(
        Date.UTC(1955 + (index % 50), index % 12, (index % 27) + 1)
      );
      const birthDate = date.toISOString().slice(0, 10);
      const phone = `09${String(10000000 + index).slice(-8)}`;
      const city = cities[index % cities.length];
      const identityHash =
        `hmac:v1:demo${String(index + 1).padStart(6, "0")}`.padEnd(40, "_");

      values.push(
        [
          `'${clientId}'`,
          `'${WORKSPACE_ID}'`,
          sqlString(code),
          "'active'",
          sqlString(clientName(index)),
          sqlString(index % 2 === 0 ? "female" : "male"),
          sqlString(birthDate),
          sqlString(identityHash),
          sqlString(phone),
          sqlString(`demo${index + 1}@example.invalid`),
          sqlString("generated_demo"),
        ].join(", ")
      );
    }

    await write(
      stream,
      [
        "insert into public.clients (",
        "  id, workspace_id, client_code, status, full_name, gender, birth_date,",
        "  identity_hash, mobile_phone, email, source_system",
        ") values",
        values.map(value => `  (${value})`).join(",\n"),
        "on conflict (workspace_id, client_code) do nothing;",
        "",
      ].join("\n")
    );
  }

  for (let start = 0; start < CLIENT_COUNT; start += HOUSEHOLD_SIZE) {
    const householdIndex = Math.floor(start / HOUSEHOLD_SIZE) + 1;
    const householdId = uuidFor("30000000", householdIndex);
    const headClientId = uuidFor("20000000", start + 1);

    await write(
      stream,
      [
        "insert into public.households (id, workspace_id, name, head_client_id)",
        `values ('${householdId}', '${WORKSPACE_ID}', 'Demo Household ${householdIndex}', '${headClientId}')`,
        "on conflict (id) do nothing;",
      ].join("\n") + "\n"
    );

    const members = [];
    for (
      let offset = 0;
      offset < HOUSEHOLD_SIZE && start + offset < CLIENT_COUNT;
      offset += 1
    ) {
      const clientId = uuidFor("20000000", start + offset + 1);
      const relation =
        offset === 0 ? "self" : offset === 1 ? "spouse" : "child";
      members.push(
        `('${WORKSPACE_ID}', '${householdId}', '${clientId}', '${relation}')`
      );
    }

    await write(
      stream,
      [
        "insert into public.household_members (workspace_id, household_id, client_id, relation_to_head) values",
        members.map(value => `  ${value}`).join(",\n"),
        "on conflict (household_id, client_id) do nothing;",
        "",
      ].join("\n")
    );
  }

  await write(
    stream,
    [
      "",
      "commit;",
      "",
      "-- Expected validation:",
      `-- clients = ${CLIENT_COUNT}`,
      `-- households = ${Math.ceil(CLIENT_COUNT / HOUSEHOLD_SIZE)}`,
      `-- household_members = ${CLIENT_COUNT}`,
      "",
    ].join("\n")
  );

  stream.end();
  await once(stream, "finish");
  process.stdout.write(
    `Generated ${OUTPUT_PATH} with ${CLIENT_COUNT} fake clients.\n`
  );
}

main().catch(error => {
  process.stderr.write(`${error.stack ?? error}\n`);
  process.exitCode = 1;
});
