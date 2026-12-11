import bcrypt from "bcryptjs";
import { count } from "drizzle-orm";
import { config, IS_PRODUCTION } from "../config";
import { buildItemText, computeMatch, getEmbedding, type MatchableItem } from "../ai/matcher";
import { fixturePhoto } from "./fixture-photo";
import { issuePickupCode } from "../services/pickup-code";
import { places } from "../network/places";
import { zonesForPlace } from "../network/zones";
import { normalizeMapLocation } from "../routes/items";
import { publicMapLocation } from "../services/map-location";
import { db } from "./index";
import { claims, items, matches, matchDismissals, notifications, users, type Item } from "./schema";

const STUDENT = "showcase-student";
const FINDER = "showcase-finder";
const DESK = "showcase-desk";
const HOUR = 3600 * 1000;

const pairs = [
  {
    family: "FARMGATE", category: "Backpack", visualType: "backpack", zone: "Farmgate Metro Station",
    photos: [null, null],
    locationDetail: "Concourse seating beside the ticketing area", ageHours: 0.75, foundOwner: FINDER, custody: "FINDER", state: "OPEN",
    lostTitle: "Light grey canvas backpack",
    lostDescription: "Light grey canvas backpack with a yellow daffodil patch and a front zip pocket. Lost while leaving Farmgate Metro Station.",
    foundTitle: "Grey canvas backpack with a daffodil patch",
    foundDescription: "Light grey canvas backpack with a yellow daffodil patch and a front zip pocket, found at Farmgate Metro Station.",
    privateDetail: "The inside pocket holds a blue notebook with a pressed shiuli flower between the first two pages.",
    verifyPrompt: "What is inside the backpack's inner pocket? Share only a private identifying detail.",
  },
  {
    family: "WALLET", category: "Wallet", visualType: "wallet", zone: "Cafeteria",
    photos: ["wallet-back", "wallet-front"],
    locationDetail: "South-counter table", ageHours: 2, foundOwner: FINDER, custody: "FINDER", state: "OPEN",
    lostTitle: "Brown leather bifold wallet",
    lostDescription: "Brown leather bifold wallet with a brass snap and worn corners. Missing after lunch near the Cafeteria south counter.",
    foundTitle: "Brown snap-fastening leather wallet",
    foundDescription: "Brown leather bifold wallet, brass snap and worn corners. Left on a south-counter table in the Cafeteria after lunch.",
    privateDetail: "A folded receipt from the campus print shop is tucked behind a violet library membership card.",
    verifyPrompt: "Describe an item inside the wallet privately. Do not include it in your public report.",
  },
  {
    family: "ID", category: "ID Card", visualType: "id-card", zone: "Knowledge Tower",
    photos: ["blank-badge", "blank-badge"],
    locationDetail: "Second-floor elevator lobby", ageHours: 28, foundOwner: DESK, custody: "DESK", state: "APPROVED",
    lostTitle: "Student ID on a blue woven lanyard",
    lostDescription: "University student ID card with a blue woven lanyard, lost near the second-floor elevator lobby in Knowledge Tower.",
    foundTitle: "Blue-lanyard university ID card",
    foundDescription: "University student ID card on a blue woven lanyard, found at the second-floor elevator lobby in Knowledge Tower. The masked reference photo shows blank badges, not a student's ID.",
    privateDetail: "The dummy ID ends in 637 and the department is Software Engineering.",
    verifyPrompt: "Provide your ID's final digits and department privately.",
  },
  {
    family: "KEYS", category: "Keys", visualType: "keys", zone: "Transport / Bus",
    photos: ["keys-on-stone", "keys-on-ring"],
    locationDetail: "Bus bay 4 bench", ageHours: 5, foundOwner: FINDER, custody: "FINDER", state: "PENDING",
    lostTitle: "Two keys with a green fabric loop",
    lostDescription: "One long brass-colored key and one short key on a green fabric loop, dropped beside the bus bay 4 bench while boarding at Transport / Bus.",
    foundTitle: "Green-loop brass key set",
    foundDescription: "One long brass-colored key and a short key attached to a green fabric loop, picked up beside the bus bay 4 bench at Transport / Bus.",
    privateDetail: "The reverse of the concealed key fob is etched with the word PALASH.",
    verifyPrompt: "Describe a concealed marking on the key set privately.",
  },
  {
    family: "EARBUDS", category: "Electronics", visualType: "airpods", zone: "AB4",
    photos: ["earbuds-and-case", "earbuds-case"],
    locationDetail: "Room 504 rear desk", ageHours: 1, foundOwner: FINDER, custody: "FINDER", state: "OPEN",
    lostTitle: "\u0995\u09be\u09b2\u09cb \u0987\u09df\u09be\u09b0\u09ac\u09be\u09a1\u09b8 \u09b9\u09be\u09b0\u09bf\u09df\u09c7\u099b\u09c7",
    lostDescription: "AB4 Room 504 \u098f \u0995\u09cd\u09b2\u09be\u09b8\u09c7\u09b0 \u09aa\u09b0\u09c7 \u0995\u09be\u09b2\u09cb \u0987\u09df\u09be\u09b0\u09ac\u09be\u09a1\u09b8 \u0993 \u09ae\u09cd\u09af\u09be\u099f \u0995\u09be\u09b2\u09cb \u0995\u09c7\u09b8 \u09b9\u09be\u09b0\u09bf\u09df\u09c7\u099b\u09bf\u0964",
    foundTitle: "Matte black wireless earbuds case",
    foundDescription: "Black wireless earbuds in a matte black oval charging case, left on the rear desk after class in AB4 Room 504.",
    privateDetail: "The saved Bluetooth name is Rainy Afternoon and a tiny comet sticker is concealed inside the lid.",
    verifyPrompt: "Describe a concealed mark or the saved device name privately.",
  },
  {
    family: "BACKPACK", category: "Backpack", visualType: "backpack", zone: "Central Library",
    photos: ["backpack", "backpack"],
    locationDetail: "Quiet-floor window seat", ageHours: 75, foundOwner: FINDER, custody: "FINDER", state: "COMPLETED",
    lostTitle: "Sage-green backpack with twin woven handles",
    lostDescription: "Sage-green backpack with twin woven handles, a front zip pocket and red embroidery. Left at a quiet-floor window seat in Central Library.",
    foundTitle: "Sage-green study backpack",
    foundDescription: "Sage-green backpack with twin handles and red embroidery on the front zip pocket, found at the Central Library quiet-floor window seat.",
    privateDetail: "Inside the notebook cover is the handwritten sentence Meet me under the old banyan tree.",
    verifyPrompt: "Describe something inside the backpack privately.",
  },
] as const;

const distractors = [
  {
    id: "CF-DEMO-NYLON-WALLET", category: "Wallet", visualType: "wallet", photo: "travel-wallet",
    title: "Grey nylon travel wallet with a cord strap", zone: "Innovation Lab", locationDetail: "Workstation 14", ageHours: 240,
    description: "Slim grey nylon travel wallet with a zip pocket on its flap and a long cord strap, left beside workstation 14 in the Innovation Lab.",
    privateVerificationDetail: "A small orange paper ticket is hidden in the inner mesh compartment.",
  },
  {
    id: "CF-DEMO-POWERBANK", category: "Electronics", visualType: "powerbank", photo: "light-powerbank",
    title: "Cream power bank with twin USB ports", zone: "Agargaon", locationDetail: "Concourse charging bench", ageHours: 120,
    description: "Cream rectangular power bank with two full-size USB ports along one end, found at the Agargaon Metro Station concourse charging bench.",
    privateVerificationDetail: "There are two small parallel scratches underneath the charging port.",
  },
  {
    id: "CF-DEMO-HOUSE-KEY", category: "Keys", visualType: "keys", photo: "house-key",
    title: "Single silver key with a red cap", zone: "Gate 01", locationDetail: "Campus noticeboard", ageHours: 192,
    description: "One silver house key with a red plastic cap and no keyring, found below the noticeboard at DIU Gate 01.",
    privateVerificationDetail: "The hidden reverse face of the plastic cap has an embossed crescent.",
  },
  {
    id: "CF-DEMO-UTTARA-WATCH", category: "Accessories", visualType: "watch", photo: "casio-f91w",
    title: "Black digital watch at Uttara Center", zone: "Uttara Center Metro Area · Concourse", locationDetail: "Public bench beside the concourse", ageHours: 18,
    description: "A black resin digital watch was found on a public bench near the concourse at Uttara Center Metro Station.",
    privateVerificationDetail: "The strap has a small nick beside its third adjustment hole.",
  },
  {
    id: "CF-DEMO-BASHUNDHARA-WALLET", category: "Wallet", visualType: "wallet", photo: "travel-wallet",
    title: "Grey zip wallet at Bashundhara City", zone: "Bashundhara City · Information desks", locationDetail: "Public seating near the information desk", ageHours: 14,
    description: "A slim grey nylon wallet with a wrist loop was found on public seating near an information desk at Bashundhara City.",
    privateVerificationDetail: "A folded grocery receipt is tucked behind the clear card window.",
  },
  {
    id: "CF-DEMO-HOSPITAL-KEYS", category: "Keys", visualType: "keys", photo: "keys-on-ring",
    title: "Small key set at Dhaka Medical College Hospital", zone: "Dhaka Medical College Hospital · Outpatient public area", locationDetail: "Public waiting area near the information desk", ageHours: 9,
    description: "A small set of keys on a green fabric loop was found in the public outpatient waiting area at Dhaka Medical College Hospital.",
    privateVerificationDetail: "A tiny blue thread is knotted around the inside of the green loop.",
  },
] as const;

const nearbyExamples: Array<{ key: string; title: string; category: string; visualType: string; metres: number; bearing: number; radius?: number; type?: string; status?: string; hidden?: boolean; noPin?: boolean }> = [
  { key: "CENTER", title: "Blue zip pencil case", category: "Other", visualType: "generic", metres: 0, bearing: 0 },
  { key: "COLOCATED", title: "Orange folded umbrella", category: "Umbrella", visualType: "umbrella", metres: 0, bearing: 0 },
  { key: "CLOSE", title: "Teal insulated bottle", category: "Bottle", visualType: "bottle", metres: 60, bearing: 90 },
  { key: "INSIDE-250", title: "Red fabric key loop", category: "Keys", visualType: "keys", metres: 249, bearing: 45 },
  { key: "OUTSIDE-250", title: "Grey charger pouch", category: "Electronics", visualType: "powerbank", metres: 251, bearing: 45 },
  { key: "INSIDE-500", title: "Purple reading glasses case", category: "Glasses", visualType: "glasses", metres: 499, bearing: 135 },
  { key: "OUTSIDE-500", title: "Green lunch bag", category: "Other", visualType: "generic", metres: 501, bearing: 135 },
  { key: "INSIDE-1000", title: "Navy document sleeve", category: "Other", visualType: "generic", metres: 999, bearing: 225 },
  { key: "OUTSIDE-1000", title: "Blue sports cap", category: "Accessories", visualType: "generic", metres: 1001, bearing: 225 },
  { key: "APPROX-100", title: "Cream headphones pouch", category: "Electronics", visualType: "airpods", metres: 180, bearing: 270, radius: 100 },
  { key: "APPROX-250", title: "Maroon notebook", category: "Books", visualType: "book", metres: 380, bearing: 315, radius: 250 },
  { key: "APPROX-500", title: "Silver steel flask", category: "Bottle", visualType: "bottle", metres: 700, bearing: 180, radius: 500 },
  { key: "LOST", title: "Yellow canvas tote", category: "Backpack", visualType: "backpack", metres: 35, bearing: 180, type: "LOST" },
  { key: "RETURNED", title: "Black wristwatch with a cloth strap", category: "Accessories", visualType: "watch", metres: 40, bearing: 270, status: "RETURNED" },
  { key: "HIDDEN", title: "Violet coin purse", category: "Wallet", visualType: "wallet", metres: 0, bearing: 0, hidden: true },
  { key: "NO-PIN", title: "White charging cable", category: "Electronics", visualType: "generic", metres: 0, bearing: 0, noPin: true },
  { key: "WITHDRAWN", title: "Striped shopping bag", category: "Other", visualType: "generic", metres: 45, bearing: 90, status: "WITHDRAWN" },
];

function offsetPoint(center: { lat: number; lng: number }, metres: number, bearing: number) {
  const latitude = center.lat * Math.PI / 180, longitude = center.lng * Math.PI / 180;
  const angle = metres / 6_371_000, direction = bearing * Math.PI / 180;
  const lat = Math.asin(Math.sin(latitude) * Math.cos(angle) + Math.cos(latitude) * Math.sin(angle) * Math.cos(direction));
  const lng = longitude + Math.atan2(Math.sin(direction) * Math.sin(angle) * Math.cos(latitude), Math.cos(angle) - Math.sin(latitude) * Math.sin(lat));
  return { lat: Number((lat * 180 / Math.PI).toFixed(6)), lng: Number((lng * 180 / Math.PI).toFixed(6)) };
}

function publicMatchItem(item: Item): MatchableItem {
  return {
    title: item.title, description: item.description, category: item.category, zone: item.zone,
    locationDetail: item.locationDetail, occurredAt: item.occurredAt, embeddingJson: item.embeddingJson,
  };
}

export async function seedShowcase() {
  if (IS_PRODUCTION) throw new Error("Showcase seeding is disabled in production.");
  if (!config.databaseUrl.startsWith("file:") || config.storageMode !== "db") {
    throw new Error("Showcase requires a local file database and STORAGE_MODE=db.");
  }
  return db.transaction(async (tx) => {
    for (const table of [users, items, matches, claims, notifications, matchDismissals]) {
      const [existing] = await tx.select({ value: count() }).from(table);
      if (existing.value) {
        throw Object.assign(new Error("Showcase requires a fresh, empty database; existing data was left untouched."), { code: "SHOWCASE_NOT_EMPTY" });
      }
    }
    const now = Date.now();
    const passwordHash = await bcrypt.hash("demo1234", 10);
    const demoUsers = [
      { id: STUDENT, name: "Demo Student", email: "student@diu.edu.bd", role: "student" },
      { id: FINDER, name: "Demo Finder", email: "finder@diu.edu.bd", role: "student" },
      { id: DESK, name: "Demo Campus Desk", email: "desk@diu.edu.bd", role: "staff" },
    ].map((user) => ({ ...user, studentId: "", passwordHash, createdAt: now - 7 * 24 * HOUR }));
    const reports: Item[] = [];
    for (const pair of pairs) {
      for (const type of ["LOST", "FOUND"] as const) {
        const id = `CF-DEMO-${pair.family}-${type === "LOST" ? "L" : "F"}`;
        const occurredAt = now - (pair.ageHours - (type === "FOUND" ? 0.5 : 0)) * HOUR;
        reports.push({
          id, anonymous: false, userId: type === "LOST" ? STUDENT : pair.foundOwner, type,
          title: type === "LOST" ? pair.lostTitle : pair.foundTitle,
          description: type === "LOST" ? pair.lostDescription : pair.foundDescription,
          category: pair.category, zone: pair.zone, publicSubplace: "", mapLatitude: null, mapLongitude: null, mapPrecision: null, mapRadiusMeters: null, mapLocationHidden: false,
          locationDetail: pair.locationDetail, privateLocationDetail: pair.locationDetail,
          privateVerificationDetail: pair.privateDetail, verifyPrompt: pair.verifyPrompt,
          custody: type === "FOUND" ? pair.custody : "FINDER", sensitive: pair.family === "ID",
          visualType: pair.visualType,
          ...(pair.photos[type === "LOST" ? 0 : 1] ? await fixturePhoto(pair.photos[type === "LOST" ? 0 : 1]!, pair.family === "ID") : { publicImageUrl: null, privateImageUrl: null }), embeddingJson: null,
          status: pair.state === "COMPLETED" ? "RETURNED" : pair.state === "OPEN" ? "OPEN" : "CLAIMED",
          step: pair.state === "COMPLETED" ? 4 : pair.state === "OPEN" ? 2 : 3,
          occurredAt, createdAt: occurredAt, updatedAt: 0,
        });
      }
    }
    for (const { photo, ageHours, ...distractor } of distractors) {
       reports.push({ ...distractor, publicSubplace: "", mapLatitude: null, mapLongitude: null, mapPrecision: null, mapRadiusMeters: null, mapLocationHidden: false,
        anonymous: false, privateLocationDetail: distractor.locationDetail, userId: FINDER, type: "FOUND", custody: "FINDER", sensitive: false,
        verifyPrompt: "Describe a concealed identifying detail privately.", status: "OPEN", step: 1,
        ...await fixturePhoto(photo, false), embeddingJson: null,
        occurredAt: now - ageHours * HOUR, createdAt: now - ageHours * HOUR, updatedAt: 0 });
    }
    for (const place of places) {
      const center = publicMapLocation({ zone: place.name })!;
      const zones = zonesForPlace(place.id);
      for (const [index, example] of nearbyExamples.entries()) {
        const point = offsetPoint(center, example.metres, example.bearing);
        const type = example.type || "FOUND", status = example.status || "OPEN";
        const publicSubplace = example.metres < 100 ? zones[index % zones.length].name : "";
        const mapLocation = normalizeMapLocation(example.hidden || example.noPin ? {} : {
          mapLatitude: point.lat, mapLongitude: point.lng, mapPrecision: example.radius ? "approximate" : "exact", mapRadiusMeters: example.radius || 0,
        }, undefined, example.hidden);
        const occurredAt = now - (index < 2 ? 3 : 4 + index / 3) * HOUR;
        reports.push({
          id: `CF-DEMO-MAP-${place.id.toUpperCase()}-${example.key}`, userId: type === "LOST" ? STUDENT : FINDER,
          type, status, step: status === "RETURNED" ? 4 : 1, anonymous: example.key === "APPROX-500",
          title: `${example.title} near ${place.name}`,
          description: `${example.title}, ${type === "LOST" ? "last seen" : "found"} in the public area around ${place.name}. ${example.radius ? "Only an approximate area is shared." : example.hidden ? "The reporter has chosen not to share a map location." : "Please describe a concealed identifying detail to arrange a return."}`,
          category: example.category, visualType: example.visualType, zone: place.name, publicSubplace, ...mapLocation,
          locationDetail: "", privateLocationDetail: "", sensitive: false, custody: "FINDER",
          privateVerificationDetail: `The concealed maker mark is ${place.id}-${example.key.toLowerCase()}.`,
          verifyPrompt: "Describe a concealed identifying detail privately.",
          publicImageUrl: null, privateImageUrl: null, embeddingJson: null, occurredAt, createdAt: occurredAt, updatedAt: 0,
        });
      }
    }
    const ownerIds = new Set(demoUsers.map((user) => user.id));
    if (new Set(reports.map((item) => item.id)).size !== reports.length || reports.some((item) => !ownerIds.has(item.userId) || !["LOST", "FOUND"].includes(item.type))) {
      throw new Error("Invalid showcase report type or owner association.");
    }
    for (const item of reports) {
      const embedding = await getEmbedding(buildItemText(publicMatchItem(item)));
      item.embeddingJson = embedding ? JSON.stringify(embedding) : null;
    }
    const reportMap = new Map(reports.map((item) => [item.id, item]));
    const demoMatches: Array<typeof matches.$inferInsert> = [];
    const demoClaims: Array<typeof claims.$inferInsert> = [];
    for (const pair of pairs) {
      const lost = reportMap.get(`CF-DEMO-${pair.family}-L`)!;
      const found = reportMap.get(`CF-DEMO-${pair.family}-F`)!;
      if (lost.type !== "LOST" || found.type !== "FOUND" || lost.userId !== STUDENT || lost.userId === found.userId || lost.category !== found.category) {
        throw new Error("Invalid showcase LOST/FOUND association.");
      }
      const result = computeMatch(publicMatchItem(lost), publicMatchItem(found));
      if (result.score < 55) throw new Error("A showcase pair did not reach the existing match threshold.");
      demoMatches.push({ id: `M-DEMO-${pair.family}`, lostItemId: lost.id, foundItemId: found.id,
        score: result.score, reasonsJson: JSON.stringify(result.reasons), dismissed: false, createdAt: found.createdAt + HOUR / 4 });
      if (pair.state === "OPEN") continue;
      const updatedAt = now - (pair.state === "APPROVED" ? 25 : pair.state === "COMPLETED" ? 49 : 4) * HOUR;
      const id = `CLM-DEMO-${pair.family}`;
      const code = pair.state === "APPROVED" ? issuePickupCode(id) : null;
      demoClaims.push({ id, itemId: found.id, lostItemId: lost.id, claimantId: lost.userId,
        proofText: pair.state === "PENDING" ? "I remember two steel keys and a star-shaped fob with a scratched initial." : found.privateVerificationDetail,
        status: pair.state, handoverCode: code, handoverCodeExpiresAt: code ? updatedAt + 24 * HOUR : null,
        handoverAttempts: 0, reviewerNote: pair.state === "PENDING" ? "" : "Private ownership details checked by the demo reviewer.",
        createdAt: pair.state === "COMPLETED" ? now - 74 * HOUR : updatedAt - (pair.state === "APPROVED" ? HOUR : 0), updatedAt });
    }
    const demoNotifications = [
      { id: "notif-DEMO-FARMGATE", userId: STUDENT, title: "Possible match", message: "There is a possible match for your light grey canvas backpack at Farmgate. Compare the public details before sharing private ownership proof.", itemId: "CF-DEMO-FARMGATE-F", read: false, createdAt: now - HOUR / 8 },
      { id: "notif-DEMO-WALLET", userId: STUDENT, title: "Wallet Match Found", message: "Your brown leather wallet report has a match in Cafeteria. Submit private proof to begin verification.", itemId: "CF-DEMO-WALLET-F", read: false, createdAt: now - HOUR },
      { id: "notif-DEMO-EARBUDS", userId: STUDENT, title: "Bilingual Earbuds Match Found", message: "Your earbuds report matched a black charging case in AB4. Review the suggestion and submit private proof.", itemId: "CF-DEMO-EARBUDS-F", read: false, createdAt: now - HOUR / 4 },
      { id: "notif-DEMO-ID", userId: STUDENT, title: "ID Claim Approved", message: "Your ID claim was approved at the campus desk. The pickup code has expired; ask the desk to renew it in My Activity.", itemId: "CF-DEMO-ID-F", read: false, createdAt: now - 25 * HOUR },
      { id: "notif-DEMO-KEYS", userId: FINDER, title: "Key Claim Awaiting Review", message: "An ownership claim for the green-loop keys needs a private proof review in My Activity.", itemId: "CF-DEMO-KEYS-F", read: false, createdAt: now - 4 * HOUR },
      ...[STUDENT, FINDER].map((userId) => ({ id: `notif-DEMO-BACKPACK-${userId}`, userId, title: "Handover Completed", message: "The sage-green backpack was returned. Both associated reports are now resolved.", itemId: "CF-DEMO-BACKPACK-F", read: true, createdAt: now - 49 * HOUR })),
    ];
    await tx.insert(users).values(demoUsers);
    await tx.insert(items).values(reports);
    await tx.insert(matches).values(demoMatches);
    await tx.insert(claims).values(demoClaims);
    await tx.insert(notifications).values(demoNotifications);
    const inserted = { users: 0, items: 0, matches: 0, claims: 0, notifications: 0 };
    for (const [name, table] of Object.entries({ users, items, matches, claims, notifications })) {
      const [row] = await tx.select({ value: count() }).from(table);
      inserted[name as keyof typeof inserted] = row.value;
    }
    return { fresh: true as const, inserted };
  });
}
