export function installWallet({ origin, address, publicKey, icon }) {
  if (window.top !== window || location.origin !== origin) return;

  const chain = 'solana:devnet';
  const account = Object.freeze({
    address,
    publicKey: Uint8Array.from(publicKey),
    chains: Object.freeze([chain]),
    features: Object.freeze(['solana:signTransaction', 'solana:signMessage']),
  });
  const listeners = new Set();
  let accounts = [];
  function update(nextAccounts) {
    accounts = Object.freeze(nextAccounts);
    for (const listener of listeners) listener({ accounts });
  }

  function requestApproval(label) {
    return new Promise((resolve, reject) => {
      const dialog = document.createElement('dialog');
      dialog.setAttribute('aria-label', 'Fren Demo Wallet approval');
      dialog.style.cssText = 'position:fixed;inset:0;margin:auto;width:min(420px,calc(100vw - 36px));box-sizing:border-box;padding:24px;background:#15223d;color:#f4f6fd;border:1px solid #4b5874;border-radius:18px;box-shadow:0 18px 48px #0008;font:16px system-ui;';
      const style = document.createElement('style');
      style.textContent = 'dialog[aria-label="Fren Demo Wallet approval"]::backdrop{background:#070d20aa}';
      const title = document.createElement('h2');
      title.textContent = 'Fren Demo Wallet';
      title.style.cssText = 'font-weight:700;font-size:24px;margin:0 0 8px;';
      const details = document.createElement('p');
      details.textContent = label + ' · Solana devnet';
      details.style.cssText = 'margin:0 0 8px;color:#fff;';
      const signer = document.createElement('p');
      signer.textContent = 'Test signer ' + address.slice(0, 6) + '…' + address.slice(-6);
      signer.style.cssText = 'margin:0 0 20px;color:#b9c4da;font-size:14px;';
      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;';
      const cancel = document.createElement('button');
      cancel.textContent = 'Cancel';
      cancel.style.cssText = 'border:1px solid #4b5874;border-radius:10px;padding:10px 16px;color:inherit;cursor:pointer;';
      const sign = document.createElement('button');
      sign.textContent = label;
      sign.style.cssText = 'border:0;border-radius:10px;padding:10px 16px;background:#f6b73c;color:#151005;font-weight:700;cursor:pointer;';
      function finish(approved) {
        dialog.remove();
        style.remove();
        if (approved) resolve();
        else reject(new Error('User cancelled the test wallet approval'));
      }
      dialog.addEventListener('cancel', event => {
        event.preventDefault();
        finish(false);
      });
      cancel.addEventListener('click', () => finish(false), { once: true });
      sign.addEventListener('click', () => finish(true), { once: true });
      actions.append(cancel, sign);
      dialog.append(title, details, signer, actions);
      document.head.append(style);
      document.body.append(dialog);
      dialog.showModal();
    });
  }

  const features = {
    'standard:connect': {
      version: '1.0.0',
      async connect() {
        if (!accounts.length) update([account]);
        return { accounts };
      },
    },
    'standard:disconnect': {
      version: '1.0.0',
      async disconnect() {
        update([]);
      },
    },
    'standard:events': {
      version: '1.0.0',
      on(event, listener) {
        if (event !== 'change') return () => {};
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    'solana:signTransaction': {
      version: '1.0.0',
      supportedTransactionVersions: Object.freeze(['legacy', 0]),
      async signTransaction(...inputs) {
        for (const input of inputs) {
          if (input.account.address !== account.address || (input.chain && input.chain !== chain)) {
            throw new Error('This test wallet only signs for its own devnet account');
          }
        }
        await requestApproval('Sign transaction');
        return Promise.all(inputs.map(async ({ transaction }) => ({
          signedTransaction: Uint8Array.from(await window.frenDemoNodeSign('transaction', [...transaction])),
        })));
      },
    },
    'solana:signMessage': {
      version: '1.0.0',
      async signMessage(...inputs) {
        for (const input of inputs) {
          if (input.account.address !== account.address) throw new Error('Unexpected account');
        }
        await requestApproval('Sign message');
        return Promise.all(inputs.map(async ({ message }) => ({
          signedMessage: message,
          signature: Uint8Array.from(await window.frenDemoNodeSign('message', [...message])),
        })));
      },
    },
  };
  const wallet = Object.freeze({
    version: '1.0.0',
    name: 'Fren Demo Wallet',
    icon,
    chains: Object.freeze([chain]),
    get accounts() { return accounts; },
    features: Object.freeze(features),
  });
  window.addEventListener('wallet-standard:app-ready', ({ detail }) => detail.register(wallet));
  window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', {
    detail: ({ register }) => register(wallet),
  }));
}
