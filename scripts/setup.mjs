// Prepara el entorno de testnet una sola vez:
// 1. Crea (o reutiliza desde .env) las cuentas del emisor de pesos de prueba (COP),
//    del creador de mercado y de la fundación, y las fondea con Friendbot.
// 2. La fundación y el creador de mercado confían en el activo COP.
// 3. El emisor entrega COP al creador de mercado, que publica una oferta
//    "vendo COP, compro XLM". Así una donación en XLM se convierte en pesos
//    con un path payment y llega a la cuenta propia de la fundación.
// Las claves secretas quedan solo en .env (ignorado por git).
import fs from "node:fs";
import "dotenv/config";
import {
  Asset, BASE_FEE, Horizon, Keypair, Networks, Operation, TransactionBuilder,
} from "@stellar/stellar-sdk";

const HORIZON = "https://horizon-testnet.stellar.org";
const server = new Horizon.Server(HORIZON);
const RATE_COP_PER_XLM = 1000; // tasa de prueba
const MARKET_STOCK = "500000000"; // COP que se ponen a la venta

const kp = (name) => {
  const s = process.env[name];
  return s ? Keypair.fromSecret(s) : Keypair.random();
};
const issuer = kp("ISSUER_SECRET");
const market = kp("MARKET_SECRET");
const foundation = kp("FOUNDATION_SECRET");
const COP = new Asset("COP", issuer.publicKey());

async function fund(k) {
  try {
    await server.loadAccount(k.publicKey());
  } catch {
    const r = await fetch(`https://friendbot.stellar.org?addr=${k.publicKey()}`);
    if (!r.ok) throw new Error(`Friendbot falló para ${k.publicKey()}: ${await r.text()}`);
  }
}

async function submit(source, ops) {
  const acc = await server.loadAccount(source.publicKey());
  let b = new TransactionBuilder(acc, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET });
  ops.forEach((o) => (b = b.addOperation(o)));
  const tx = b.setTimeout(60).build();
  tx.sign(source);
  const res = await server.submitTransaction(tx);
  return res.hash;
}

const hasTrust = async (k) =>
  (await server.loadAccount(k.publicKey())).balances.some(
    (b) => b.asset_code === "COP" && b.asset_issuer === issuer.publicKey(),
  );

console.log("Fondeando cuentas con Friendbot…");
await Promise.all([fund(issuer), fund(market), fund(foundation)]);

for (const k of [market, foundation]) {
  if (!(await hasTrust(k))) {
    console.log("Trustline COP para", k.publicKey());
    await submit(k, [Operation.changeTrust({ asset: COP })]);
  }
}

const mAcc = await server.loadAccount(market.publicKey());
const copBal = Number(mAcc.balances.find((b) => b.asset_code === "COP")?.balance || 0);
if (copBal < 1000000) {
  console.log("Emitiendo COP al creador de mercado…");
  await submit(issuer, [
    Operation.payment({ destination: market.publicKey(), asset: COP, amount: MARKET_STOCK }),
  ]);
}

const offers = await server.offers().forAccount(market.publicKey()).call();
if (offers.records.length === 0) {
  console.log("Publicando oferta COP→XLM…");
  const h = await submit(market, [
    Operation.manageSellOffer({
      selling: COP,
      buying: Asset.native(),
      amount: MARKET_STOCK,
      price: { n: 1, d: RATE_COP_PER_XLM }, // XLM por cada COP
    }),
  ]);
  console.log("Oferta:", `https://stellar.expert/explorer/testnet/tx/${h}`);
}

const env = {
  ISSUER_SECRET: issuer.secret(),
  MARKET_SECRET: market.secret(),
  FOUNDATION_SECRET: foundation.secret(),
  VITE_FOUNDATION_PUBLIC: foundation.publicKey(),
  VITE_COP_ISSUER: issuer.publicKey(),
  VITE_FOUNDATION_NAME: process.env.VITE_FOUNDATION_NAME || "Fundación Legado Verde",
};
fs.writeFileSync(".env", Object.entries(env).map(([k, v]) => `${k}=${v}`).join("\n") + "\n");
console.log("\nListo. .env actualizado (no lo subas a git).");
console.log("Fundación:", foundation.publicKey());
console.log("Emisor COP:", issuer.publicKey());
