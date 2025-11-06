import express from "express";
import { landNftRO } from "../services/eth.js";
import { pinJSONToIPFS } from "../services/pinata.js";
import { sha256Canonical } from "../utils/hash.js";
import { requireFields, requireNumber } from "../utils/validate.js";

const router = express.Router();
const mintedLandHashes = new Set();

/**
 * POST /lands/pin
 * Body:
 * {
 *   "company": { "name": "PT Agro ..." },
 *   "land": {
 *     "id": "L-001",
 *     "name": "Lahan A",
 *     "areaHa": 1.25,
 *     "location": { "lat": -6.9, "lng": 107.6 },
 *     "polygon": { "type":"Polygon", "coordinates":[[ [lng,lat], ... ]] } // optional GeoJSON
 *   },
 *   "ui": { "image": "", "tags": [] },
 *   "extraAttributes": [{ "trait_type":"soil", "value":"Andisol" }]
 * }
 */
router.post("/pin", async (req, res, next) => {
  try {
    requireFields(req.body, ["company.name","land.id","land.name"]);
    requireNumber(req.body, "land.areaHa", { min: 0 });

    const { company, land, ui = {}, extraAttributes = [] } = req.body;

    // anti-dupe berbasis (company.name + land.id)
    const dupeKey = sha256Canonical({ company: { name: company.name }, land: { id: land.id } });
    if (mintedLandHashes.has(dupeKey)) {
      return res.status(409).json({ error:"DUPLICATE_METADATA", message:"Land sudah ada untuk company ini (id sama)." });
    }

    const attributesBase = [
      { trait_type: "landId",  value: String(land.id) },
      { trait_type: "name",    value: String(land.name) },
      { trait_type: "company", value: String(company.name) },
      { trait_type: "areaHa",  value: Number(land.areaHa || 0) }
    ];
    if (land?.location?.lat !== undefined && land?.location?.lng !== undefined) {
      attributesBase.push({ trait_type: "lat", value: Number(land.location.lat) });
      attributesBase.push({ trait_type: "lng", value: Number(land.location.lng) });
    }

    const seen = new Set(attributesBase.map(a => a.trait_type));
    const extras = (Array.isArray(extraAttributes) ? extraAttributes : []).filter(x => {
      const t = String(x?.trait_type || "");
      return t && !seen.has(t) && x?.value !== undefined && x?.value !== null && x?.value !== "";
    });

    const metadata = {
      type: "land",
      version: "1.0",
      company: { name: company.name },
      land: {
        id: land.id,
        name: land.name,
        areaHa: Number(land.areaHa || 0),
        location: land.location,
        polygon: land.polygon
      },
      name: `${land.name} (${land.id})`,
      description: `Land owned/managed by ${company.name}`,
      image: ui.image || undefined,
      attributes: [ ...attributesBase, ...extras ]
    };

    const cid = await pinJSONToIPFS(metadata);
    // tandai dupe setelah mint? → opsional. Untuk UX cepat, bisa tandai di sini:
    // mintedLandHashes.add(dupeKey);

    res.status(201).json({ cid, tokenURI: `ipfs://${cid}` });
  } catch (err) {
    next(err);
  }
});

/** GET /lands/:tokenId → tokenURI + httpURL */
router.get("/:tokenId", async (req, res, next) => {
  try {
    const tokenId = req.params.tokenId;
    const tokenURI = await landNftRO.tokenURI(tokenId);
    const base = process.env.BASE_PINATA_GATEWAY || (await landNftRO.basePinataGateway()).toString();
    const httpURL = tokenURI.startsWith("ipfs://") ? tokenURI.replace("ipfs://", base) : tokenURI;
    res.json({ tokenId, tokenURI, httpURL });
  } catch (err) { next(err); }
});

export default router;
