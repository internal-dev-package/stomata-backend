import express from "express";
import { farmerNftRO, landNftRO, processRO, processIF } from "../services/eth.js";
import { resolveTokenJSON } from "../utils/ipfs.js";

const router = express.Router();

/** GET /process/:landTokenId → farmerTokenId sekarang (0 kalau belum ada) */
router.get("/:landTokenId", async (req, res, next) => {
  try {
    const landTokenId = BigInt(req.params.landTokenId);
    const current = await processRO.getFarmerOfLand(landTokenId);
    res.json({ landTokenId: landTokenId.toString(), farmerTokenId: current.toString() });
  } catch (err) { next(err); }
});

/**
 * POST /process/assign-encode
 * Body: { landTokenId: <uint>, farmerTokenId: <uint> }
 * - Precheck: company name sama (dibaca dari metadata IPFS)
 * - Jika belum ada mapping -> pakai registerFarmerAndAssignLand
 * - Jika sudah ada & beda -> pakai reassignLandToFarmer
 * - Jika sudah sama -> error
 * Response: { to, data, function, reason }
 */
router.post("/assign-encode", async (req, res, next) => {
  try {
    const landTokenId   = BigInt(req.body.landTokenId);
    const farmerTokenId = BigInt(req.body.farmerTokenId);

    // 1) baca mapping sekarang
    const current = await processRO.getFarmerOfLand(landTokenId);

    // 2) ambil metadata farmer & land
    const [ farmerURI, landURI ] = await Promise.all([
      farmerNftRO.tokenURI(farmerTokenId),
      landNftRO.tokenURI(landTokenId)
    ]);

    const baseFarmer = process.env.BASE_PINATA_GATEWAY || (await farmerNftRO.basePinataGateway()).toString();
    const baseLand   = process.env.BASE_PINATA_GATEWAY || (await landNftRO.basePinataGateway()).toString();

    const [ farmerJSON, landJSON ] = await Promise.all([
      resolveTokenJSON({ tokenURI: farmerURI, baseGateway: baseFarmer }),
      resolveTokenJSON({ tokenURI: landURI,   baseGateway: baseLand   })
    ]);

    const farmerCompany = farmerJSON?.company?.name?.trim?.() || "";
    const landCompany   = landJSON?.company?.name?.trim?.() || "";

    if (!farmerCompany || !landCompany) {
      const e = new Error("Metadata farmer/land tidak memuat company.name");
      e.status = 422; throw e;
    }
    if (farmerCompany !== landCompany) {
      const e = new Error(`Company mismatch: farmer="${farmerCompany}" vs land="${landCompany}"`);
      e.status = 403; throw e;
    }

    // 3) tentukan fungsi
    let fn, data;
    if (current === 0n) {
      fn = "registerFarmerAndAssignLand";
      data = processIF.encodeFunctionData(fn, [ farmerTokenId, landTokenId ]);
    } else if (current !== farmerTokenId) {
      fn = "reassignLandToFarmer";
      data = processIF.encodeFunctionData(fn, [ farmerTokenId, landTokenId ]);
    } else {
      const e = new Error(`Land ${landTokenId} sudah dimiliki farmer ${farmerTokenId}`);
      e.status = 409; throw e;
    }

    res.json({
      to: processRO.target, // address kontrak
      function: fn,
      data,
      note: "Kirim tx ini dari FE (panna)."
    });
  } catch (err) { next(err); }
});

/** POST /process/unassign-encode  Body: { landTokenId } */
router.post("/unassign-encode", async (req, res, next) => {
  try {
    const landTokenId = BigInt(req.body.landTokenId);
    const current = await processRO.getFarmerOfLand(landTokenId);
    if (current === 0n) {
      const e = new Error(`Land ${landTokenId} belum ter-assign`);
      e.status = 409; throw e;
    }
    const data = processIF.encodeFunctionData("unassign", [ landTokenId ]);
    res.json({
      to: processRO.target,
      function: "unassign",
      data,
      note: "Kirim tx ini dari FE (panna)."
    });
  } catch (err) { next(err); }
});

export default router;
