export function hasFeaturePermission(roleAccess, feature, action) {
  if (!roleAccess) return false;
  if (roleAccess.allowAll) return true;
  if (String(feature || "").startsWith("library") && roleAccess.library && roleAccess.library[action] === true) return true;
  return false;
}
