/* Daily Fungi - simple randomizer and renderer */
let fungi = [];

let previousIndex = -1;

function getRandomIndex(max) {
  if (max <= 1) return 0;
  let idx = Math.floor(Math.random() * max);
  if (idx === previousIndex) {
    idx = (idx + 1) % max;
  }
  previousIndex = idx;
  return idx;
}

function renderFungus(f) {
  const titleEl = document.getElementById('fungus-title');
  const textEl = document.getElementById('fungus-text');
  const imageEl = document.getElementById('fungus-image');

  if (!f) return;

  titleEl.textContent = f.title;
  textEl.textContent = f.text;
  imageEl.src = f.image;
  imageEl.alt = f.title;
}

function showRandomFungus() {
  const idx = getRandomIndex(fungi.length);
  renderFungus(fungi[idx]);
}

function init() {
  const btn = document.getElementById('random-btn');
  btn.addEventListener('click', showRandomFungus);
  // Load dataset then render
  loadDataset().then(() => {
    showRandomFungus();
  }).catch(() => {
    // Fallback sample data
    fungi = [
      {
        title: 'Fly Agaric (Amanita muscaria)',
        image: 'https://images.unsplash.com/photo-1603397491460-9f238a1f5f3c?q=80&w=1600&auto=format&fit=crop',
        text: 'Iconic red cap with white warts. Common in boreal forests under birch and pine. Handle with care; it is toxic when raw.'
      },
      {
        title: 'Chanterelle (Cantharellus cibarius)',
        image: 'https://images.unsplash.com/photo-1598733744401-07644e0e5f84?q=80&w=1600&auto=format&fit=crop',
        text: 'Fragrant, trumpet-shaped mushroom with golden folds beneath the cap. Forms symbiosis with spruce and birch. A cherished edible in Nordic cuisine.'
      },
      {
        title: 'Porcini (Boletus edulis)',
        image: 'https://images.unsplash.com/photo-1566855371877-9ce427dcdf2c?q=80&w=1600&auto=format&fit=crop',
        text: 'Thick, nutty-scented bolete with a sponge-like underside. Appears after summer rains near conifers and hardwoods.'
      },
      {
        title: 'Oyster Mushroom (Pleurotus ostreatus)',
        image: 'https://images.unsplash.com/photo-1603768425066-bebca0109340?q=80&w=1600&auto=format&fit=crop',
        text: 'Graceful shelf-like clusters on dead wood. Mild, anise scent. Excellent sautéed; also used in mycoremediation.'
      },
      {
        title: 'Morel (Morchella esculenta)',
        image: 'https://images.unsplash.com/photo-1619914879817-5b65ad4d5322?q=80&w=1600&auto=format&fit=crop',
        text: 'Honeycombed caps emerging in spring. Sought-after edible; always cook thoroughly. Often found near ash or in post-fire sites.'
      }
    ];
    showRandomFungus();
  });

  // Lock content height to avoid layout shift when cycling entries
  function setStableContentHeight() {
    const contentEl = document.querySelector('.content');
    const cardEl = document.querySelector('.card');
    if (!contentEl || !cardEl) return;

    // Create an offscreen measurer mimicking the layout
    const measurer = document.createElement('div');
    measurer.style.position = 'absolute';
    measurer.style.left = '-9999px';
    measurer.style.top = '0';
    measurer.style.visibility = 'hidden';
    measurer.style.pointerEvents = 'none';
    measurer.style.width = cardEl.clientWidth + 'px';
    measurer.innerHTML = `
      <section class="card">
        <div class="content">
          <h2 class="fungus-title"></h2>
          <p class="fungus-text"></p>
        </div>
      </section>
    `;
    document.body.appendChild(measurer);

    const tempTitle = measurer.querySelector('.fungus-title');
    const tempText = measurer.querySelector('.fungus-text');
    const tempContent = measurer.querySelector('.content');

    let maxHeight = 0;
    for (const f of fungi) {
      tempTitle.textContent = f.title;
      tempText.textContent = f.text;
      const h = tempContent.offsetHeight;
      if (h > maxHeight) maxHeight = h;
    }

    document.body.removeChild(measurer);
    if (maxHeight > 0) {
      contentEl.style.minHeight = maxHeight + 'px';
    }
  }

  // Compute once DOM and fonts are ready for accurate sizing
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(setStableContentHeight).catch(setStableContentHeight);
  } else {
    // Fallback for older browsers
    window.addEventListener('load', setStableContentHeight, { once: true });
  }

  // Recompute on resize (debounced)
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(setStableContentHeight, 150);
  });
}

async function loadDataset() {
  try {
    const res = await fetch('data/fungi.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('Failed to load dataset');
    const json = await res.json();
    // Normalize shape
    fungi = json.map(item => ({
      title: item.title || 'Fungus',
      image: item.image,
      text: item.text || ''
    })).filter(x => x.image);
  } catch (e) {
    throw e;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}


