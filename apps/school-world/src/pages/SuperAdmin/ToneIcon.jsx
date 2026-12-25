import React from "react";

/** A coloured icon tile in the school dashboard's palette: blue, violet, green, amber, rose, teal. */
export default function ToneIcon({ icon: Icon, tone, size = 18 }) {
  return <span className={"ovw-tile is-" + tone} aria-hidden="true"><Icon size={size} /></span>;
}
