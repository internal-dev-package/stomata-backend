import fetch from "node-fetch";
const { PINATA_JWT } = process.env;

export async function pinJSONToIPFS(json) {
  if (!PINATA_JWT) throw new Error("PINATA_JWT belum di-set");
  const res = await fetch("https://api.pinata.cloud/pinning/pinJSONToIPFS", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${PINATA_JWT}`
    },
    body: JSON.stringify({ pinataContent: json })
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Pinata error: ${res.status} ${text}`);
  }
  const out = await res.json(); // { IpfsHash, ... }
  return out.IpfsHash;
}
