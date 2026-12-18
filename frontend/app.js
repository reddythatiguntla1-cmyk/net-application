(() => {
  'use strict';

  const CART_KEY = 'bamboo-cart';
  const app = document.getElementById('app');
  const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
  const HUES = { Electronics: 210, Fashion: 330, 'Home & Kitchen': 35, Books: 150, Sports: 10 };

  const state = { search: '', category: '', categories: null, catalog: null, gridRequest: 0 };

  const $ = (selector) => document.querySelector(selector);
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const hue = (category) => HUES[category] ?? 260;

  // Calls the API through the same origin; nginx forwards /api/* to api-server.
  async function api(path, options = {}) {
    const res = await fetch(`/api${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(typeof body === 'string' ? body : (body?.title || `Request failed (${res.status})`));
    }
    return body;
  }

  // ---------- Cart (kept in localStorage as [{ productId, quantity }]) ----------
  const cart = {
    read() {
      try { return JSON.parse(localStorage.getItem(CART_KEY)) ?? []; } catch { return []; }
    },
    write(items) {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
      renderBadge();
    },
    add(productId, qty, stock) {
      const items = this.read();
      const line = items.find((i) => i.productId === productId);
      const next = Math.min((line?.quantity ?? 0) + qty, stock);
      if (line) line.quantity = next; else items.push({ productId, quantity: next });
      this.write(items);
      return next;
    },
    setQty(productId, qty) {
      this.write(this.read()
        .map((i) => (i.productId === productId ? { ...i, quantity: qty } : i))
        .filter((i) => i.quantity > 0));
    },
    remove(productId) {
      this.write(this.read().filter((i) => i.productId !== productId));
    },
    clear() { this.write([]); }
  };

  function renderBadge() {
    $('#cart-count').textContent = cart.read().reduce((n, i) => n + i.quantity, 0);
  }

  async function getCatalog() {
    if (!state.catalog) state.catalog = await api('/products');
    return state.catalog;
  }

  // Joins cart entries with product data and clamps quantities to current stock.
  async function cartLines() {
    const byId = new Map((await getCatalog()).map((p) => [p.id, p]));
    return cart.read()
      .filter((l) => byId.has(l.productId) && byId.get(l.productId).stock > 0)
      .map((l) => {
        const product = byId.get(l.productId);
        return { productId: l.productId, product, quantity: Math.min(l.quantity, product.stock) };
      });
  }

  let toastTimer;
  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
  }

  // ---------- Pages ----------
  async function renderHome() {
    if (!state.categories) state.categories = await api('/categories');

    app.innerHTML = `
      <section class="hero">
        <span class="eyebrow">Welcome to Bamboo Store</span>
        <h1>Everything you need, in one friendly shop</h1>
        <p>Electronics, fashion, home essentials, books and sports gear, all in one place.</p>
        <a class="btn" href="#/products">Start shopping</a>
      </section>
      <section class="toolbar">
        <input id="search" type="search" placeholder="Search products…" aria-label="Search products" value="${esc(state.search)}">
        <div class="chips">
          ${['', ...state.categories].map((c) => `
            <button class="chip ${state.category === c ? 'active' : ''}" data-category="${esc(c)}">${esc(c || 'All')}</button>`).join('')}
        </div>
      </section>
      <section id="grid" class="grid"></section>`;

    let timer;
    $('#search').addEventListener('input', (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => { state.search = e.target.value; loadGrid(); }, 300);
    });

    app.querySelectorAll('[data-category]').forEach((btn) => btn.addEventListener('click', () => {
      state.category = btn.dataset.category;
      app.querySelectorAll('[data-category]').forEach((b) => b.classList.toggle('active', b === btn));
      loadGrid();
    }));

    await loadGrid();
  }

  async function loadGrid() {
    const request = ++state.gridRequest;
    const qs = new URLSearchParams();
    if (state.search.trim()) qs.set('search', state.search.trim());
    if (state.category) qs.set('category', state.category);

    const products = await api(`/products?${qs}`);
    const grid = $('#grid');
    if (!grid || request !== state.gridRequest) return; // user navigated away or a newer search started

    grid.innerHTML = products.length
      ? products.map(productCard).join('')
      : `<div class="empty"><h2>No products found</h2><p>Try a different search or category.</p></div>`;
  }

  function productCard(p) {
    return `
      <a class="card" href="#/product/${p.id}">
        <div class="card-media" style="--hue:${hue(p.category)}"><span aria-hidden="true">${esc(p.emoji)}</span></div>
        <div class="card-body">
          <span class="tag">${esc(p.category)}</span>
          <h3>${esc(p.name)}</h3>
          <div class="row">
            <strong>${money.format(p.price)}</strong>
            ${p.stock === 0 ? '<span class="out">Out of stock</span>' : ''}
          </div>
        </div>
      </a>`;
  }

  async function renderProduct(id) {
    const p = await api(`/products/${encodeURIComponent(id)}`);

    app.innerHTML = `
      <a class="back" href="#/products">← Back to shop</a>
      <article class="detail">
        <div class="detail-media" style="--hue:${hue(p.category)}"><span aria-hidden="true">${esc(p.emoji)}</span></div>
        <div class="detail-info">
          <span class="tag">${esc(p.category)}</span>
          <h1>${esc(p.name)}</h1>
          <p class="desc">${esc(p.description)}</p>
          <div class="price">${money.format(p.price)}</div>
          <p class="stock ${p.stock ? '' : 'out'}">${p.stock ? `In stock · ${p.stock} left` : 'Out of stock'}</p>
          <div class="actions">
            <label class="qty">Qty
              <input id="qty" type="number" min="1" max="${Math.max(p.stock, 1)}" value="1" ${p.stock ? '' : 'disabled'}>
            </label>
            <button class="btn primary" id="add" ${p.stock ? '' : 'disabled'}>Add to cart</button>
          </div>
        </div>
      </article>`;

    $('#add').addEventListener('click', () => {
      const qty = Math.min(Math.max(parseInt($('#qty').value, 10) || 1, 1), p.stock);
      const inCart = cart.add(p.id, qty, p.stock);
      toast(`${p.name} added to cart (${inCart} in cart)`);
    });
  }

  async function renderCart() {
    const lines = await cartLines();
    if (!lines.length) {
      app.innerHTML = `
        <div class="empty">
          <h2>Your cart is empty</h2>
          <p>Find something you like and add it here.</p>
          <a class="btn primary" href="#/products">Start shopping</a>
        </div>`;
      return;
    }

    const count = lines.reduce((n, l) => n + l.quantity, 0);
    const total = lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0);

    app.innerHTML = `
      <h1 class="page-title">Shopping cart</h1>
      <div class="cart-layout">
        <div class="lines">
          ${lines.map((l) => `
            <div class="line" data-id="${l.productId}">
              <div class="thumb" style="--hue:${hue(l.product.category)}">${esc(l.product.emoji)}</div>
              <div class="line-info">
                <a href="#/product/${l.productId}">${esc(l.product.name)}</a>
                <span>${money.format(l.product.price)} each</span>
              </div>
              <div class="stepper">
                <button data-act="dec" aria-label="Decrease quantity">−</button>
                <span>${l.quantity}</span>
                <button data-act="inc" aria-label="Increase quantity" ${l.quantity >= l.product.stock ? 'disabled' : ''}>+</button>
              </div>
              <strong class="line-total">${money.format(l.product.price * l.quantity)}</strong>
              <button class="link danger" data-act="remove">Remove</button>
            </div>`).join('')}
        </div>
        <aside class="summary">
          <h2>Order summary</h2>
          <div class="sum-row"><span>Items (${count})</span><strong>${money.format(total)}</strong></div>
          <div class="sum-row total"><span>Total</span><strong>${money.format(total)}</strong></div>
          <a class="btn primary block" href="#/checkout">Proceed to checkout</a>
        </aside>
      </div>`;

    $('.lines').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const id = Number(btn.closest('.line').dataset.id);
      const line = lines.find((l) => l.productId === id);

      if (btn.dataset.act === 'remove') cart.remove(id);
      else if (btn.dataset.act === 'inc') cart.setQty(id, Math.min(line.quantity + 1, line.product.stock));
      else cart.setQty(id, line.quantity - 1);

      renderCart();
    });
  }

  async function renderCheckout() {
    const lines = await cartLines();
    if (!lines.length) { location.hash = '#/cart'; return; }

    const total = lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0);

    app.innerHTML = `
      <h1 class="page-title">Checkout</h1>
      <div class="checkout-layout">
        <form id="checkout" class="card-form">
          <h2>Delivery details</h2>
          <label>Full name
            <input name="customerName" required maxlength="100" autocomplete="name">
          </label>
          <label>Email
            <input name="email" type="email" required maxlength="200" autocomplete="email">
          </label>
          <label>Delivery address
            <textarea name="address" rows="3" required maxlength="300" autocomplete="street-address"></textarea>
          </label>
          <div id="form-error" class="msg error" role="alert" hidden></div>
          <button class="btn primary block" type="submit">Place order · ${money.format(total)}</button>
        </form>
        <aside class="summary">
          <h2>Items</h2>
          ${lines.map((l) => `
            <div class="sum-row">
              <span>${esc(l.product.name)} × ${l.quantity}</span>
              <strong>${money.format(l.product.price * l.quantity)}</strong>
            </div>`).join('')}
          <div class="sum-row total"><span>Total</span><strong>${money.format(total)}</strong></div>
        </aside>
      </div>`;

    $('#checkout').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.target;
      const errorBox = $('#form-error');
      if (!form.reportValidity()) return;

      const data = Object.fromEntries(new FormData(form));
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      errorBox.hidden = true;

      try {
        const order = await api('/orders', {
          method: 'POST',
          body: JSON.stringify({
            customerName: data.customerName.trim(),
            email: data.email.trim(),
            address: data.address.trim(),
            items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity }))
          })
        });
        cart.clear();
        state.catalog = null; // stock changed, so reload product data next time
        location.hash = `#/orders/${order.id}`;
      } catch (err) {
        errorBox.textContent = err.message;
        errorBox.hidden = false;
        submit.disabled = false;
      }
    });
  }

  async function renderOrder(id) {
    const o = await api(`/orders/${encodeURIComponent(id)}`);

    app.innerHTML = `
      <div class="confirm">
        <div class="check" aria-hidden="true">✓</div>
        <h1>Thank you, ${esc(o.customerName)}!</h1>
        <p>Your order <strong>#${o.id}</strong> has been ${esc(o.status.toLowerCase())}.</p>
        <div class="card-form">
          <h2>Order details</h2>
          <div class="sum-row"><span>Placed on</span><span>${new Date(o.createdAt).toLocaleString('en-IN')}</span></div>
          <div class="sum-row"><span>Delivering to</span><span>${esc(o.address)}</span></div>
          ${o.items.map((i) => `
            <div class="sum-row">
              <span>${esc(i.productName)} × ${i.quantity}</span>
              <strong>${money.format(i.unitPrice * i.quantity)}</strong>
            </div>`).join('')}
          <div class="sum-row total"><span>Total</span><strong>${money.format(o.total)}</strong></div>
        </div>
        <div><a class="btn primary" href="#/products">Continue shopping</a></div>
      </div>`;
  }

  // ---------- Router ----------
  const routes = {
    '': renderHome,
    products: renderHome,
    product: renderProduct,
    cart: renderCart,
    checkout: renderCheckout,
    orders: renderOrder
  };

  async function route() {
    // "#/product/3" -> page "product", id "3"
    const [page = '', id] = location.hash.replace(/^#\/?/, '').split('/');
    const render = routes[page] ?? renderHome;

    window.scrollTo(0, 0);
    app.innerHTML = '<div class="spinner" aria-label="Loading"></div>';
    try {
      await render(id);
    } catch (err) {
      app.innerHTML = `
        <div class="empty">
          <h2>Something went wrong</h2>
          <p>${esc(err.message)}</p>
          <a class="btn" href="#/products">Back to shop</a>
        </div>`;
    }
  }

  window.addEventListener('hashchange', route);
  renderBadge();
  route();
})();
