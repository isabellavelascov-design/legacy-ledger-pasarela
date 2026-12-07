// Toda la lógica de Stellar vive aquí. La interfaz nunca muestra estos términos.
import {
  Asset, BASE_FEE, Horizon, Keypair, Memo, Networks, Operation, TransactionBuilder,
} from "@stellar/stellar-sdk";

const server = new Horizon.Server("https://horizon-testnet.stellar.org");
export const COP = new Asset("COP", import.meta.env.VITE_COP_ISSUER);
export const FOUNDATION = import.meta.env.VITE_FOUNDATION_PUBLIC;
export const FOUNDATION_NAME = import.meta.env.VITE_FOUNDATION_NAME || "Fundación";
export const MEMO_PREFIX = "truway:don:";
export const proofUrl = (hash) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const accountUrl = (id) => `https://stellar.expert/explorer/testnet/account/${id}`;

const KEY = "legado-cuenta-donante";

// Cuenta de prueba del donante: se crea y se fondea sola (Friendbot), sin pasos manuales.
// Se guarda solo en este navegador; es una cuenta de testnet sin valor real.
export async function getDonorAccount() {
  let secret = localStorage.getItem(KEY);
  if (!secret) {
    secret = Keypair.random().secret();
    localStorage.setItem(KEY, secret);
  }
  const kp = Keypair.fromSecret(secret);
  try {
    await server.loadAccount(kp.publicKey());
  } catch {
    const r = await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey()}`);
    if (!r.ok) throw new Error("No pudimos preparar tu cuenta. Intenta de nuevo.");
  }
  return kp;
}

// Cuánto cuesta entregar `cop` pesos a la fundación, buscando la ruta de conversión.
export async function quote(cop) {
  const { records } = await server
    .strictReceivePaths([Asset.native()], COP, String(cop))
    .call();
  if (!records.length) throw new Error("La conversión a pesos no está disponible ahora.");
  const best = records.reduce((a, b) => (Number(a.source_amount) <= Number(b.source_amount) ? a : b));
  return { source: Number(best.source_amount), path: best.path };
}

// Donación: path payment XLM → COP directo a la cuenta propia de la fundación,
// con memo "truway:don:<ref>" que la registra en el libro de Truway.
export async function donate({ cop, destination = FOUNDATION, ref }) {
  const donor = await getDonorAccount();
  const q = await quote(cop);
  const acc = await server.loadAccount(donor.publicKey());
  const tx = new TransactionBuilder(acc, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(
      Operation.pathPaymentStrictReceive({
        sendAsset: Asset.native(),
        sendMax: (q.source * 1.02).toFixed(7),
        destination,
        destAsset: COP,
        destAmount: String(cop),
        path: q.path.map((p) => (p.asset_type === "native" ? Asset.native() : new Asset(p.asset_code, p.asset_issuer))),
      }),
    )
    .addMemo(Memo.text(`${MEMO_PREFIX}${ref}`))
    .setTimeout(60)
    .build();
  tx.sign(donor);
  const res = await server.submitTransaction(tx);
  return { hash: res.hash, donor: donor.publicKey() };
}

// Libro de donaciones Truway: todos los pagos con memo truway:don: que recibió la fundación.
export async function listDonations(foundation = FOUNDATION) {
  const page = await server.payments().forAccount(foundation).order("desc").limit(100).join("transactions").call();
  return page.records
    .filter((p) => p.type?.startsWith("path_payment") && p.to === foundation)
    .map((p) => ({
      hash: p.transaction_hash,
      cop: Number(p.amount),
      from: p.from,
      at: p.created_at,
      memo: p.transaction_attr?.memo || "",
    }))
    .filter((d) => d.memo.startsWith(MEMO_PREFIX));
}
