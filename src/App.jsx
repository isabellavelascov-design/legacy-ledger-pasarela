import { useEffect, useMemo, useState } from "react";
import { FOUNDATION, FOUNDATION_NAME, accountUrl, donate, listDonations, proofUrl } from "./stellar.js";

const pesos = (n) =>
  new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);
const fecha = (s) => new Date(s).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" });
const codigo = (hash) => hash.slice(0, 8).toUpperCase();
const newRef = () => Math.random().toString(36).slice(2, 10);

function Nav() {
  return (
    <header className="nav">
      <a href="/" className="brand">Legado</a>
      <nav>
        <a href="/donar">Donar</a>
        <a href="/donaciones">Donaciones recibidas</a>
      </nav>
    </header>
  );
}

// Vista 1: la fundación crea su enlace de pago.
function CrearEnlace() {
  const [monto, setMonto] = useState(50000);
  const link = `${location.origin}/donar?monto=${monto}`;
  const [copiado, setCopiado] = useState(false);
  return (
    <section className="card">
      <h1>Recibe donaciones con prueba</h1>
      <p>
        {FOUNDATION_NAME} comparte un enlace. Quien dona elige el monto en pesos, pulsa un botón y recibe
        una prueba de su donación. Los fondos llegan directo a la cuenta de la fundación.
      </p>
      <label>Monto sugerido (pesos)
        <input type="number" min="1000" step="1000" value={monto} onChange={(e) => setMonto(Number(e.target.value))} />
      </label>
      <div className="link">{link}</div>
      <div className="row">
        <button onClick={() => { navigator.clipboard.writeText(link); setCopiado(true); }}>
          {copiado ? "¡Enlace copiado!" : "Copiar enlace de pago"}
        </button>
        <a className="button secondary" href={`/donar?monto=${monto}`}>Probar el enlace</a>
      </div>
    </section>
  );
}

// Vista 2: el donante dona en tres pasos claros.
function Donar() {
  const params = new URLSearchParams(location.search);
  const [monto, setMonto] = useState(Number(params.get("monto")) || 50000);
  const [estado, setEstado] = useState("listo"); // listo | preparando | enviando | hecho | error
  const [res, setRes] = useState(null);
  const [error, setError] = useState("");

  async function onDonar() {
    setError("");
    try {
      setEstado("preparando");
      const ref = newRef();
      setEstado("enviando");
      const r = await donate({ cop: monto, ref });
      setRes({ ...r, ref });
      setEstado("hecho");
    } catch (e) {
      console.error(e);
      setError(e?.message?.length < 120 ? e.message : "No pudimos completar la donación. Intenta de nuevo.");
      setEstado("error");
    }
  }

  if (estado === "hecho") {
    return (
      <section className="card ok">
        <h1>¡Gracias por tu donación!</h1>
        <p><strong>{pesos(monto)}</strong> llegaron a la cuenta de {FOUNDATION_NAME}.</p>
        <p className="code">Código de verificación<br /><span>{codigo(res.hash)}</span></p>
        <div className="row">
          <a className="button" href={proofUrl(res.hash)} target="_blank" rel="noreferrer">Ver prueba de la donación</a>
          <a className="button secondary" href="/donaciones">Ver todas las donaciones</a>
        </div>
      </section>
    );
  }

  const ocupado = estado === "preparando" || estado === "enviando";
  return (
    <section className="card">
      <p className="tag">Donación para</p>
      <h1>{FOUNDATION_NAME}</h1>
      <ol className="steps">
        <li className="done">1. Elige cuánto quieres donar</li>
        <li className={ocupado ? "active" : ""}>2. Pulsa “Donar”: preparamos tu cuenta y enviamos los fondos</li>
        <li>3. Recibe tu código de verificación</li>
      </ol>
      <div className="amounts">
        {[20000, 50000, 100000].map((m) => (
          <button key={m} className={m === monto ? "" : "secondary"} onClick={() => setMonto(m)} disabled={ocupado}>{pesos(m)}</button>
        ))}
      </div>
      <label>Otro monto (pesos)
        <input type="number" min="1000" step="1000" value={monto} disabled={ocupado} onChange={(e) => setMonto(Number(e.target.value))} />
      </label>
      <button className="big" onClick={onDonar} disabled={ocupado || monto < 1000}>
        {estado === "preparando" ? "Preparando tu cuenta…" : estado === "enviando" ? "Enviando tu donación…" : `Donar ${pesos(monto)}`}
      </button>
      {error && <p className="error">{error}</p>}
      <p className="hint">Demo en entorno de pruebas: no se usa dinero real.</p>
    </section>
  );
}

// Vista 3: libro de donaciones de la fundación (registro Truway).
function Donaciones() {
  const [items, setItems] = useState(null);
  const total = useMemo(() => (items || []).reduce((s, d) => s + d.cop, 0), [items]);
  useEffect(() => { listDonations().then(setItems).catch(() => setItems([])); }, []);
  return (
    <section className="card wide">
      <h1>Donaciones recibidas</h1>
      <p>Cada donación queda registrada en Truway y tiene una prueba pública que cualquiera puede consultar.</p>
      <p className="total">Total recibido: <strong>{pesos(total)}</strong> · <a href={accountUrl(FOUNDATION)} target="_blank" rel="noreferrer">Ver cuenta de la fundación</a></p>
      {items === null ? <p>Cargando…</p> : items.length === 0 ? <p>Aún no hay donaciones.</p> : (
        <table>
          <thead><tr><th>Fecha</th><th>Monto</th><th>Código de verificación</th><th>Prueba</th></tr></thead>
          <tbody>
            {items.map((d) => (
              <tr key={d.hash}>
                <td>{fecha(d.at)}</td>
                <td>{pesos(d.cop)}</td>
                <td className="mono">{codigo(d.hash)}</td>
                <td><a href={proofUrl(d.hash)} target="_blank" rel="noreferrer">Ver prueba</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default function App() {
  const path = location.pathname;
  return (
    <>
      <Nav />
      <main>
        {path.startsWith("/donar") ? <Donar /> : path.startsWith("/donaciones") ? <Donaciones /> : <CrearEnlace />}
      </main>
    </>
  );
}
