// Pick the account region, not the hosting provider's data centre. The documented
// global gateway can otherwise route a European user via a US server.
export const corosRegions = {
  eu: "https://mcpeu.coros.com",
  us: "https://mcpus.coros.com",
  cn: "https://mcpcn.coros.com"
} as const;

export function corosIssuer(region: string) {
  return Object.hasOwn(corosRegions, region) ? corosRegions[region as keyof typeof corosRegions] : null;
}
