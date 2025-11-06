// src/routes/farmers.js
import express from "express";
import { farmerNftRO } from "../services/eth.js";
import { pinJSONToIPFS } from "../services/pinata.js";
import { sha256Canonical, canonicalSubsetForFarmer } from "../utils/hash.js";
import { requireFields, requireEnum, requireNumber } from "../utils/validate.js";

const router = express.Router();

// In-memory anti-dupe
const mintedHashes = new Set();

/**
 * POST /farmers/pin
 * Body (ringkas):
 * {
 *   company: { name, owner?, address? },
 *   farmer: {
 *     id, name, nik, age (number), gender ("M"|"F"),
 *     address: { line1?, line2?, village?, district?, city, province, country?, postalCode? }
 *   },
 *   ui?: { image?, tags?[] },
 *   extraAttributes?: [{trait_type,value}]
 * }
 */
router.post("/pin", async (req, res, next) => {
  try {
    // ------- Validasi minimal sesuai diagram -------
    requireFields(req.body, [
      "company.name",
      "farmer.id",
      "farmer.name",
      "farmer.nik",
      "farmer.age",
      "farmer.gender",
      "farmer.address.city",
      "farmer.address.province"
    ]);
    requireEnum(req.body, "farmer.gender", ["M", "F"]);
    requireNumber(req.body, "farmer.age", { min: 0 });

    const { company, farmer, ui = {}, extraAttributes = [] } = req.body;

    // ------- Anti-dupe subset kanonik -------
    const subset = canonicalSubsetForFarmer(req.body);
    const metaHash = sha256Canonical(subset);
    if (mintedHashes.has(metaHash)) {
      return res.status(409).json({ error: "DUPLICATE_METADATA", message: "Metadata farmer sudah pernah dipakai (hash sama)." });
    }

    // ------- Susun metadata ERC721-ish -------
    const attributesBase = [
      { trait_type: "farmerId", value: String(farmer.id) },
      { trait_type: "nik", value: String(farmer.nik) },
      { trait_type: "gender", value: String(farmer.gender) },
      { trait_type: "age", value: Number(farmer.age) },
      { trait_type: "company", value: String(company.name) },
      { trait_type: "city", value: String(farmer.address.city) },
      { trait_type: "province", value: String(farmer.address.province) }
    ];

    // merge extraAttributes (hindari duplikat trait_type)
    const seen = new Set(attributesBase.map(a => a.trait_type));
    const extras = (Array.isArray(extraAttributes) ? extraAttributes : []).filter(x => {
      const t = String(x?.trait_type ?? "");
      return t && !seen.has(t) && x?.value !== undefined && x?.value !== null && x?.value !== "";
    });

    const metadata = {
      type: "farmer",
      version: "1.0",

      company: {
        name: company.name,
        owner: company.owner,     // optional
        address: company.address  // optional
      },
      farmer: {
        id: farmer.id,
        name: farmer.name,
        nik: farmer.nik,
        age: Number(farmer.age),
        gender: farmer.gender,
        address: farmer.address
      },

      name: `${farmer.name} (${farmer.id})`,
      description: `Registered farmer of ${company.name}`,
      image: ui.image || undefined,

      attributes: [
        ...attributesBase,
        ...extras
      ]
    };

    // ------- Pin ke Pinata -------
    const cid = await pinJSONToIPFS(metadata);

    // Catatan: kita belum menambah ke mintedHashes sampai FE sukses mint.
    // FE dapat (opsional) memanggil /farmers/mark-minted agar hash ditandai minted.

    return res.status(201).json({ cid, tokenURI: `ipfs://${cid}` });
  } catch (err) {
    next(err);
  }
});

/**
 * (opsional) tandai minted agar backend blokir duplikasi
 * Body:
 * { metadata: { company:{name}, farmer:{ id,name,nik,age,gender,address:{city,province} } } }
 */
router.post("/mark-minted", async (req, res, next) => {
  try {
    const subset = canonicalSubsetForFarmer(req.body.metadata || {});
    // validasi minimal – kalau kosong, tolak
    if (!subset?.company?.name || !subset?.farmer?.id || !subset?.farmer?.nik) {
      const e = new Error("metadata minimal (company.name, farmer.id, farmer.nik) diperlukan");
      e.status = 400;
      throw e;
    }
    const metaHash = sha256Canonical(subset);
    mintedHashes.add(metaHash);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /farmers/:tokenId → tokenURI + httpURL
 */
router.get("/:tokenId", async (req, res, next) => {
  try {
    const tokenId = req.params.tokenId;
    const tokenURI = await farmerNftRO.tokenURI(tokenId);
    const base = process.env.BASE_PINATA_GATEWAY || (await farmerNftRO.basePinataGateway()).toString();
    const httpURL = tokenURI.startsWith("ipfs://") ? tokenURI.replace("ipfs://", base) : tokenURI;
    res.json({ tokenId, tokenURI, httpURL });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /contract/info
 */
router.get("/contract/info", async (_req, res, next) => {
  try {
    const [name, symbol, totalSupply] = await Promise.all([
      farmerNftRO.name(),
      farmerNftRO.symbol(),
      farmerNftRO.totalSupply()
    ]);
    res.json({ address: process.env.FARMER_NFT_ADDRESS, name, symbol, totalSupply: totalSupply.toString() });
  } catch (err) {
    next(err);
  }
});

export default router;
