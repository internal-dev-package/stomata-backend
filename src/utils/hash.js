// src/utils/hash.js
import { createHash } from "crypto";

export function sha256Canonical(obj) {
  const stable = JSON.stringify(sortKeysDeep(obj));
  return createHash("sha256").update(stable).digest("hex");
}

export function canonicalSubsetForFarmer(metadataInput) {
  // ambil field inti saja agar konsisten
  const pick = {
    company: {
      name: metadataInput.company?.name ?? ""
    },
    farmer: {
      id: metadataInput.farmer?.id ?? "",
      name: metadataInput.farmer?.name ?? "",
      nik: metadataInput.farmer?.nik ?? "",
      age: Number(metadataInput.farmer?.age ?? 0),
      gender: metadataInput.farmer?.gender ?? "",
      address: {
        city: metadataInput.farmer?.address?.city ?? "",
        province: metadataInput.farmer?.address?.province ?? ""
      }
    }
  };
  return sortKeysDeep(pick);
}

function sortKeysDeep(value) {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((acc, k) => {
        acc[k] = sortKeysDeep(value[k]);
        return acc;
      }, {});
  }
  return value;
}
