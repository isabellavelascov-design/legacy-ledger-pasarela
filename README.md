# Legado · Pasarela de donaciones con prueba

Hackathon **Legacy Ledger** (Truway × Comunidad JaveBlockchain, Stellar Apex) · Track **Pasarela de pagos**.

**Demo en vivo:** https://legacy-ledger-pasarela.vercel.app

## El problema

Las fundaciones reciben donaciones por canales que no dejan rastro público: quien dona no puede comprobar que su aporte llegó, y la fundación no puede demostrar lo que recibió. Además, las herramientas de Stellar exigen saber de cripto, algo que un donante común no conoce ni quiere aprender.

## Qué hace

1. **Enlace de pago:** la fundación crea un enlace (`/donar?monto=50000`) y lo comparte.
2. **Donación en un clic:** el donante elige el monto en pesos y pulsa "Donar". La app le crea y le fondea una cuenta de prueba sola (Friendbot), sin pasos manuales.
3. **Conversión a pesos con path payment:** la donación sale en XLM y se convierte en el mismo envío a un activo de pesos de prueba (`COP`) con un `pathPaymentStrictReceive`. La fundación recibe exactamente el monto en pesos en **su propia cuenta**.
4. **Registro en Truway:** cada donación lleva el memo `truway:don:<referencia>`. La página **Donaciones recibidas** lee ese libro desde Horizon, muestra el total y el código de verificación de cada donación, con enlace a su prueba en Stellar Expert (testnet).
5. **Sin lenguaje cripto:** la interfaz habla de "cuenta", "fondos", "código de verificación" y "prueba de la donación".

## Cómo correrlo

Requisitos: Node.js 20 o superior.

```bash
git clone https://github.com/isabellavelascov-design/legacy-ledger-pasarela.git
cd legacy-ledger-pasarela
npm install
cp .env.example .env
npm run setup     # crea en testnet el emisor COP, el creador de mercado y la fundación, y llena .env
npm run dev       # abre http://localhost:5173
```

`npm run setup` se puede correr varias veces: reutiliza las cuentas que ya están en `.env`.

## Cómo probar la demo

1. Abre la página de inicio y pulsa **Copiar enlace de pago** (o **Probar el enlace**).
2. En el enlace, elige un monto (por ejemplo $50.000) y pulsa **Donar**.
3. Espera unos segundos: verás "¡Gracias por tu donación!" con un **código de verificación**.
4. Pulsa **Ver prueba de la donación**: abre la transacción en Stellar Expert testnet (pago con ruta XLM → COP a la cuenta de la fundación, con el memo `truway:don:…`).
5. Pulsa **Ver todas las donaciones**: el libro de la fundación muestra la donación y el total recibido.

## Cómo funciona por dentro

| Pieza | Dónde |
|---|---|
| Creación y fondeo automático de la cuenta del donante | `src/stellar.js` → `getDonorAccount()` (Friendbot) |
| Cotización de la ruta XLM → COP | `src/stellar.js` → `quote()` (`strictReceivePaths` de Horizon) |
| Donación con conversión y memo Truway | `src/stellar.js` → `donate()` (`pathPaymentStrictReceive`) |
| Libro de donaciones | `src/stellar.js` → `listDonations()` |
| Activo COP de prueba, creador de mercado y fundación | `scripts/setup.mjs` |

El creador de mercado publica una oferta "vendo COP, compro XLM" a una tasa de prueba de 1 XLM = 1.000 COP. Así el path payment tiene liquidez real en el DEX de testnet. En producción este papel lo haría un anchor con pesos reales.

## Qué datos se guardan y dónde

- **Nada personal.** No pedimos nombre, correo ni documento.
- **Cuenta del donante:** su clave de prueba se guarda solo en el `localStorage` del navegador del donante. Es una cuenta de testnet sin valor real.
- **Claves de la fundación, del emisor y del creador de mercado:** solo en `.env` en la máquina de quien corre `npm run setup`. `.env` está en `.gitignore` y nunca se sube.
- **La donación:** en la red de prueba de Stellar (monto, cuentas, fecha y memo `truway:don:<referencia>`), consultable por cualquiera en Stellar Expert.
- La app desplegada solo conoce datos públicos (`VITE_FOUNDATION_PUBLIC`, `VITE_COP_ISSUER`).

## Transacciones de ejemplo (Stellar Expert, testnet)

- Donación de $50.000 convertida XLM → COP a la fundación: https://stellar.expert/explorer/testnet/tx/8fb73e375ab2264471bf5a7cd570e19d9dd058a4010ad81f1cd57ce8b042d7bf
- Donación de $20.000 hecha desde el despliegue en Vercel: https://stellar.expert/explorer/testnet/tx/8fd6bc01790badc1210ca878fb4d8e8f1382c6f5134ded3a9ed13e506325aa14
- Oferta del creador de mercado (liquidez COP/XLM): https://stellar.expert/explorer/testnet/tx/0b25010e5dafddef137a1b6ff08170ef85d0663f651e4ca164dff3f22ec144bc
- Cuenta de la fundación: https://stellar.expert/explorer/testnet/account/GB6PR5VT25CQM6TR67PK2YDOS55H33JK3HLG724AMOIJR6G3FRLUKD3N

## Relación con Truway

Truway hace verificable la ejecución de un presupuesto ([truway-xyz/soroban-contracts](https://github.com/truway-xyz/soroban-contracts)). Esta pasarela es la puerta de entrada de los fondos: cada donación llega a la cuenta de la fundación con su marca `truway:don:` y su prueba pública. El siguiente paso es enviar ese mismo aporte al contrato `budget-treasury` (función `fund`) para seguir el dinero desde la donación hasta el gasto.

## Stack

Vite + React, `@stellar/stellar-sdk`, Horizon testnet, Friendbot, Stellar Expert, Vercel.

## Licencia

Apache-2.0
