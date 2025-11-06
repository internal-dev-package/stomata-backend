import fetch from "node-fetch";

export async function resolveTokenJSON({ tokenURI, baseGateway }) {
  const url = tokenURI.startsWith("ipfs://") ? tokenURI.replace("ipfs://", baseGateway) : tokenURI;
  const r = await fetch(url, { timeout: 15000 });
  if (!r.ok) throw new Error(`Fetch metadata failed: ${r.status}`);
  return await r.json();
}
