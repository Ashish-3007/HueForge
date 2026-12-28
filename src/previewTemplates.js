/**
 * Page templates for the live preview. Every colour comes from the --pv-* variables
 * that app.js sets, so the markup is rendered once and only recoloured afterwards.
 * Elements with data-c="key" are filled with the user's own content as plain text.
 */
(function (global) {
  'use strict';

  const DEFAULT_CONTENT = {
    brand: 'Harbour Clay',
    headline: 'Tableware made to be used every day',
    text: 'Cups, bowls and plates thrown by hand in small batches. Dishwasher safe, and made to last.',
    cta: 'Shop the collection',
  };

  // Each pot is drawn in a 100 × 120 box, standing on the bottom edge.
  const POTS = {
    vase: 'M38 0h24c2 22 28 34 28 68 0 30-16 52-26 52H36C26 120 10 98 10 68 10 34 36 22 38 0z',
    jug: 'M28 4h36l16 10-12 10c2 16 18 30 18 56 0 26-12 40-20 40H32c-8 0-20-14-20-40 0-30 16-42 16-76z',
    cup: 'M14 44h58v8h8c24 0 24 42-2 42h-7c-4 16-11 26-17 26H32c-12 0-18-34-18-76zM72 62v22h4c12 0 12-22 1-22z',
    bowl: 'M2 62h96c0 34-20 52-34 52v6H36v-6C22 114 2 96 2 62z',
  };
  const DIP = { vase: 46, jug: 52, cup: 72, bowl: 82 }; // where the glaze ends
  let clipId = 0;

  // A colour is a step of the primary scale (300) or a role name ('accent').
  const paint = (c) => `var(--pv-${typeof c === 'number' ? 's' : ''}${c})`;

  /** A pot with a dipped glaze: `body` below, `glaze` above. */
  function pot(shape, body, glaze, transform = '') {
    const id = `pvPot${clipId++}`;
    return `
      <g transform="${transform}">
        <clipPath id="${id}"><path clip-rule="evenodd" d="${POTS[shape]}"/></clipPath>
        <g clip-path="url(#${id})">
          <rect y="${DIP[shape] - 0.5}" width="100" height="120" fill="${paint(body)}"/>
          <rect width="100" height="${DIP[shape]}" fill="${paint(glaze)}"/>
        </g>
      </g>`;
  }

  const potSvg = (shape, body, glaze) =>
    `<svg viewBox="-20 -14 140 148" aria-hidden="true">${pot(shape, body, glaze)}</svg>`;

  const brand = '<span class="pv-logo"><span class="pv-logo-mark" data-logo></span><span class="pv-logo-name" data-c="brand"></span></span>';

  const PRODUCTS = [
    { name: 'Morning cup', price: '$28', art: ['cup', 'accent', 700] },
    { name: 'Tall vase', price: '$84', art: ['vase', 800, 400], tag: '<span class="pv-pill pv-pill-warning">2 left</span>' },
    { name: 'Soup bowl', price: '$36', art: ['bowl', 'secondary', 900] },
    { name: 'Water jug', price: '$62', art: ['jug', 'extra', 900], tag: '<span class="pv-pill pv-pill-success">Back in stock</span>' },
  ];

  const products = (button) =>
    PRODUCTS.map(
      (p) => `
        <article>
          <div class="ts-art">${potSvg(...p.art)}${p.tag || ''}</div>
          <div class="ts-info"><h5>${p.name}</h5><span>${p.price}</span></div>
          <button type="button" class="pv-btn ${button}" data-add>Add to bag</button>
        </article>`
    ).join('');

  const landing = `
    <header class="tp-bar">
      ${brand}
      <div class="tp-links">
        <button type="button">Collection</button>
        <button type="button">Our studio</button>
        <button type="button">Classes</button>
      </div>
      <button type="button" class="pv-btn pv-btn-outline pv-btn-sm">Sign in</button>
    </header>
    <section class="tl-hero">
      <div class="tl-copy">
        <h3 data-c="headline"></h3>
        <p data-c="text"></p>
        <button type="button" class="pv-btn pv-btn-lg tl-cta" data-c="cta"></button>
      </div>
      <svg class="tl-shelf" viewBox="0 0 520 330" aria-hidden="true">
        ${pot('vase', 50, 800, 'translate(0 58) scale(2.1)')}
        ${pot('bowl', 'secondary', 50, 'translate(208 106) scale(1.7)')}
        ${pot('bowl', 'accent', 900, 'translate(208 8) scale(1.7)')}
        ${pot('cup', 'extra', 900, 'translate(384 154) scale(1.3)')}
        <rect y="310" width="520" height="8" fill="var(--pv-s900)"/>
      </svg>
    </section>
    <section class="tl-facts">
      <div><h4>Made in small batches</h4><p>Each kiln load holds sixty pieces, so no two are quite the same.</p></div>
      <div><h4>Free repairs</h4><p>Chipped a rim? Send it back in the first year and we'll fix it.</p></div>
      <div><h4>Weekend classes</h4><p>Learn to throw your first bowl. Clay and firing are included.</p>
        <button type="button" class="pv-btn pv-btn-link tl-link">See class dates</button></div>
    </section>
    <section class="tl-new">
      <div class="ts-head"><h4>New from the kiln</h4><button type="button" class="pv-btn pv-btn-secondary pv-btn-sm">See everything</button></div>
      <div class="ts-grid">${products('pv-btn-outline')}</div>
    </section>
    <section class="tl-class">
      <svg viewBox="0 0 280 151" aria-hidden="true">
        ${pot('jug', 'accent', 900, 'translate(0 30)')}${pot('cup', 'secondary', 50, 'translate(95 36) scale(.95)')}
        ${pot('vase', 700, 'extra', 'translate(198 54) scale(.8)')}
      </svg>
      <div><h4>Make your own on Saturday</h4><p>Three hours at the wheel, with a teacher for every four people. We fire your pot and post it to you.</p>
        <button type="button" class="pv-btn pv-btn-accent">Book a class</button></div>
    </section>
    <section class="tl-signup">
      <h4>Hear about new kiln loads first</h4>
      <div class="tl-form">
        <input type="email" class="pv-input" placeholder="you@example.com" aria-label="Sample email field" />
        <button type="button" class="pv-btn pv-btn-extra">Subscribe</button>
      </div>
    </section>
    <footer class="tl-footer"><span data-c="brand"></span><span>Open Tuesday to Sunday</span></footer>`;

  const DAYS = [['Mon', 18], ['Tue', 24], ['Wed', 21], ['Thu', 32], ['Fri', 41], ['Sat', 56], ['Sun', 38]];
  const MAX = 60;

  const dashboard = `
    <div class="td-layout">
      <aside class="td-side">
        ${brand}
        <div class="td-nav">
          <button type="button" class="active">Overview</button>
          <button type="button">Orders</button>
          <button type="button">Products</button>
          <button type="button">Customers</button>
        </div>
      </aside>
      <div class="td-main">
        <div class="td-head">
          <h3>This week</h3>
          <div class="pv-btn-row">
            <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm">Print labels</button>
            <button type="button" class="pv-btn pv-btn-primary pv-btn-sm">Add order</button>
          </div>
        </div>
        <dl class="td-stats">
          <div><dt>Orders</dt><dd>230</dd></div>
          <div><dt>Sales</dt><dd>$11,480</dd></div>
          <div><dt>Waiting to ship</dt><dd>17</dd></div>
        </dl>
        <div class="td-goal">
          <div class="pv-progress-head"><span>Monthly sales goal</span><span>72%</span></div>
          <div class="pv-progress-track"><div class="pv-progress-fill" style="width:72%"></div></div>
        </div>
        <section class="td-panel">
          <h4>Orders per day</h4>
          <div class="td-chart" role="img" aria-label="Sample bar chart of orders per day: ${DAYS.map(([d, n]) => `${d} ${n}`).join(', ')}">
            <div class="td-axis"><span>60</span><span>30</span><span>0</span></div>
            <div class="td-bars">
              ${DAYS.map(
                ([d, n]) => `
              <div class="td-col">
                <div class="td-slot"><span class="td-tip">${n} orders</span><span class="td-bar" style="height:${(n / MAX) * 100}%"></span></div>
                <span>${d}</span>
              </div>`
              ).join('')}
            </div>
          </div>
        </section>
        <section class="td-panel">
          <h4>Latest orders</h4>
          <table class="pv-table">
            <thead><tr><th>Customer</th><th>Item</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>
              <tr><td>Priya N.</td><td>Tall vase</td><td>$84</td><td><span class="pv-pill pv-pill-success">Shipped</span></td></tr>
              <tr><td>Tom E.</td><td>Soup bowl × 4</td><td>$144</td><td><span class="pv-pill pv-pill-warning">Packing</span></td></tr>
              <tr><td>Lena K.</td><td>Water jug</td><td>$62</td><td><span class="pv-pill pv-pill-error">Payment failed</span></td></tr>
            </tbody>
          </table>
        </section>
      </div>
    </div>`;

  const shop = `
    <header class="tp-bar">
      ${brand}
      <input type="search" class="pv-input ts-search" placeholder="Search products" aria-label="Sample search field" />
      <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm">Bag (<span data-bag>0</span>)</button>
    </header>
    <div class="ts-body">
      <div class="ts-head">
        <h3>Collection</h3>
        <div class="pv-mini-tabs">
          <button type="button" class="pv-mini-tab active">All</button>
          <button type="button" class="pv-mini-tab">Drinking</button>
          <button type="button" class="pv-mini-tab">Serving</button>
        </div>
      </div>
      <div class="ts-grid">
        ${products('pv-btn-primary')}
      </div>
    </div>`;

  const tabs = (active) => `
    <div class="tm-tabs">${['Home', 'Orders', 'Account']
      .map((t) => `<button type="button"${t === active ? ' class="active"' : ''}>${t}</button>`)
      .join('')}</div>`;

  const mobile = `
    <div class="tm-stage">
      <div class="tm-phone">
        <div class="tm-top">${brand}</div>
        <div class="tm-body">
          <div class="tm-hero">
            <h3 data-c="headline"></h3>
            <button type="button" class="pv-btn tl-cta" data-c="cta"></button>
          </div>
          <h4>New this week</h4>
          <ul class="tm-list">
            ${PRODUCTS.slice(0, 3)
              .map(
                (p) => `
            <li><span class="tm-thumb">${potSvg(...p.art)}</span><span class="tm-name">${p.name}<small>${p.price}</small></span>
              <button type="button" class="pv-btn pv-btn-tonal pv-btn-sm">Add</button></li>`
              )
              .join('')}
          </ul>
        </div>
        ${tabs('Home')}
      </div>
      <div class="tm-phone">
        <div class="tm-top"><strong>Your order</strong></div>
        <div class="tm-body">
          <div class="pv-alert pv-alert-success"><span class="pv-alert-dot"></span><div>Arriving on Thursday</div></div>
          <ol class="tm-steps">
            <li class="done"><strong>Order placed</strong><small>Monday, 9:12</small></li>
            <li class="done"><strong>Packed</strong><small>Tuesday, 14:30</small></li>
            <li class="now"><strong>On its way</strong><small>Left the studio this morning</small></li>
            <li><strong>Delivered</strong><small>Expected Thursday</small></li>
          </ol>
          <label class="tm-setting"><span>Text me updates</span>
            <span class="pv-switch"><input type="checkbox" checked /><span class="pv-switch-slider"></span></span></label>
          <button type="button" class="pv-btn pv-btn-primary">Track parcel</button>
          <button type="button" class="pv-btn pv-btn-ghost">Contact us</button>
        </div>
        ${tabs('Orders')}
      </div>
    </div>`;

  global.PreviewTemplates = {
    DEFAULT_CONTENT,
    // `components` is written in index.html, so it has no markup here.
    TEMPLATES: {
      landing: { label: 'Landing page', html: landing },
      dashboard: { label: 'Dashboard', html: dashboard },
      shop: { label: 'Online shop', html: shop },
      mobile: { label: 'Mobile app', html: mobile },
      components: { label: 'Components' },
    },
  };
})(window);
