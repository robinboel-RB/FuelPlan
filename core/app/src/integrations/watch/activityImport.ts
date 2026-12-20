import type { GarminResult } from "./garminResult";

export const MAX_ACTIVITY_BYTES = 8 * 1024 * 1024;

export type ActivitySummary = {
  startMs: number;
  durationSeconds: number;
  distanceMeters: number | null;
  sport: string;
  garmin?: GarminResult;
};

function invalid(): never {
  throw new Error("Ongeldige TCX. Kies één activiteit met starttijd en rondetijden.");
}

// Only direct children in the TCX namespace. Trackpoints contain cumulative
// DistanceMeters values and must never be added to lap summaries.
function children(parent: Element, name: string) {
  const result: Element[] = [];
  for (let node = parent.firstChild; node; node = node.nextSibling) {
    if (node.nodeType !== 1) continue;
    const element = node as Element;
    if (element.localName === name && element.namespaceURI === parent.namespaceURI) result.push(element);
  }
  return result;
}

function field(parent: Element, name: string) {
  const matches = children(parent, name);
  if (!matches.length) return null;
  if (matches.length !== 1 || matches[0].getElementsByTagName("*").length) invalid();
  return matches[0].textContent?.trim() || invalid();
}

// TCX v2 declares both lap totals as xsd:double. Allow exponents but
// exclude negative, non-finite and non-XML formats such as hexadecimal.
function lapTotal(text: string) {
  if (!/^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) invalid();
  const value = Number(text);
  if (!Number.isFinite(value) || value > Number.MAX_SAFE_INTEGER) invalid();
  return value;
}

function parseStart(value: string) {
  const match = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d{2}:[0-5]\d)$/.exec(value);
  const ms = Date.parse(value);
  if (!match || !Number.isFinite(ms)) invalid();
  // Date.parse can normalise 30 February into March. Check before timezone conversion.
  if (new Date(match[1]).toISOString().slice(0, 10) !== match[1]) invalid();
  return ms;
}

/** Read one TCX activity locally. No XML nodes or GPS records leave this function. */
export function parseActivity(xml: string): ActivitySummary {
  if (xml.length > MAX_ACTIVITY_BYTES || new TextEncoder().encode(xml).length > MAX_ACTIVITY_BYTES) {
    throw new Error("Kies een TCX-bestand van maximaal 8 MiB.");
  }
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml) || /<\?xml-stylesheet\b/i.test(xml)) invalid();
  // A small byte count alone still allows millions of empty XML nodes on a phone.
  let tags = 0;
  for (let i = xml.indexOf("<"); i !== -1; i = xml.indexOf("<", i + 1)) {
    if (xml[i + 1] !== "/" && ++tags > 300_000) {
      throw new Error("Dit TCX-bestand bevat te veel elementen. Kies een kortere activiteit.");
    }
  }
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(xml, "application/xml");
  } catch {
    invalid();
  }
  const root = doc.documentElement;
  if (!root || root.localName !== "TrainingCenterDatabase" || doc.doctype ||
      doc.getElementsByTagNameNS("*", "parsererror").length ||
      doc.getElementsByTagNameNS("*", "Activity").length !== 1) invalid();
  if (root.namespaceURI && root.namespaceURI !== "http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2") invalid();

  const groups = children(root, "Activities");
  if (groups.length !== 1) invalid();
  const [activity] = children(groups[0], "Activity");
  if (!activity) invalid();
  const laps = children(activity, "Lap");
  if (!laps.length) invalid();
  const startMs = parseStart(laps[0].getAttribute("StartTime") || field(activity, "Id") || invalid());
  const sport = activity.getAttribute("Sport");
  if (sport !== "Running" && sport !== "Biking" && sport !== "Other") invalid();

  let previousStart = startMs;
  let seconds = 0;
  let meters = 0;
  let completeDistance = true;
  for (const lap of laps) {
    if (lap !== laps[0] && lap.hasAttribute("StartTime")) {
      const currentStart = parseStart(lap.getAttribute("StartTime") ?? invalid());
      if (currentStart < previousStart) invalid();
      previousStart = currentStart;
    }
    seconds += lapTotal(field(lap, "TotalTimeSeconds") ?? invalid());
    const distance = field(lap, "DistanceMeters");
    if (distance === null) completeDistance = false;
    else meters += lapTotal(distance);
  }
  const durationSeconds = Math.round(seconds);
  if (durationSeconds < 1 || !Number.isSafeInteger(durationSeconds * 1000 + startMs) ||
      meters > Number.MAX_SAFE_INTEGER) invalid();
  return { startMs, durationSeconds, distanceMeters: completeDistance ? meters : null, sport };
}
