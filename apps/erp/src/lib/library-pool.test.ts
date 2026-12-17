import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { libraryConnectionString } from "./library-pool";

const require = createRequire(import.meta.url);
const ConnectionParameters = require("pg/lib/connection-parameters");

const lightsail = "postgresql://erp:secret@ls-db.example.rds.amazonaws.com:5432/erp?sslmode=require";

describe("library pool SSL", () => {
  it("keeps a local URL without SSL", () => {
    const url = "postgresql://postgres:postgres@127.0.0.1:5432/erp_aws_emu";
    expect(libraryConnectionString(url)).toBe(url);
    const params = new ConnectionParameters({ connectionString: libraryConnectionString(url) });
    expect(params.ssl).toBe(false);
  });

  it("does not verify the CA for sslmode=require, matching Lightsail and Prisma", () => {
    const raw = new ConnectionParameters({ connectionString: lightsail });
    expect(raw.ssl).toEqual({});
    const fixed = new ConnectionParameters({ connectionString: libraryConnectionString(lightsail) });
    expect(fixed.ssl).toMatchObject({ rejectUnauthorized: false });
  });

  it("leaves verify-full and an explicit root cert alone", () => {
    const full = "postgresql://erp:secret@db.example:5432/erp?sslmode=verify-full";
    expect(libraryConnectionString(full)).toBe(full);
    const rooted = "postgresql://erp:secret@db.example:5432/erp?sslmode=require&sslrootcert=/certs/rds.pem";
    expect(libraryConnectionString(rooted)).toBe(rooted);
  });
});
