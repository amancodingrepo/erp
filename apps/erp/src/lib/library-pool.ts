/** node-pg 8 treats sslmode=require as full certificate verification.
 *  Lightsail and libpq treat it as "encrypt, do not verify the CA".
 *  Prisma follows libpq, so the rest of the app connects and this pool would not.
 */
export function libraryConnectionString(connectionString: string) {
  const query = connectionString.split("?")[1]?.split("#")[0] ?? "";
  const params = new URLSearchParams(query);
  const mode = params.get("sslmode");
  if (mode !== "require" && mode !== "prefer") return connectionString;
  if (params.get("uselibpqcompat") === "true") return connectionString;
  if (params.get("sslrootcert")) return connectionString;
  const join = connectionString.includes("?") ? "&" : "?";
  return `${connectionString}${join}uselibpqcompat=true`;
}
