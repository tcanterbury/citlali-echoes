'use strict';

const byId = id => document.getElementById(id);
const canvas = byId('card');
const context = canvas.getContext('2d', { willReadFrequently: true });
const layerOrder = ['portrait', 'title', 'subtitle'];
const ranges = { x: [-350, 350], y: [-250, 155], width: [8, 350] };
const images = {};
let layout;
let drag;

function reset() {
  layout = { inverted: false };
  for (const name of layerOrder) {
    const { x, y, width } = launcherArt[name];
    layout[name] = { x, y, width };
  }
  byId('invert').checked = false;
  update();
}

function layerHeight(name) {
  const image = images[name];
  return Math.round(layout[name].width * image.naturalHeight / image.naturalWidth);
}

function update() {
  context.fillStyle = '#000';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  for (const name of layerOrder) {
    const { x, y, width } = layout[name];
    context.drawImage(images[name], x, y, width, layerHeight(name));
  }
  // Preview and downloaded card use the same opaque, binary pixels.
  const card = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < card.data.length; i += 4) {
    const white = card.data[i] >= 128;
    const value = white !== layout.inverted ? 255 : 0;
    card.data[i] = card.data[i + 1] = card.data[i + 2] = value;
  }
  context.putImageData(card, 0, 0);
  const active = layout[byId('layer').value];
  for (const field of ['x', 'y', 'width']) byId(field).value = active[field];
  byId('width-slider').value = active.width;
  byId('settings').value = JSON.stringify(layout);
}

function bounded(field, number) {
  const [min, max] = ranges[field];
  return Math.max(min, Math.min(max, Math.round(number)));
}

function point(event) {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - bounds.left) * canvas.width / bounds.width,
    y: (event.clientY - bounds.top) * canvas.height / bounds.height,
  };
}

function startDrag(event) {
  if (event.button !== 0 || drag) return;
  const p = point(event);
  const picked = [...layerOrder].reverse().find(name => {
    const { x, y, width } = layout[name];
    return p.x >= x && p.x < x + width && p.y >= y && p.y < y + layerHeight(name);
  });
  if (!picked) return;
  const { x, y } = layout[picked];
  drag = { picked, pointer: event.pointerId, x: p.x - x, y: p.y - y };
  byId('layer').value = picked;
  canvas.setPointerCapture(event.pointerId);
  update();
}

function moveDrag(event) {
  if (!drag || drag.pointer !== event.pointerId) return;
  const p = point(event);
  const layer = layout[drag.picked];
  layer.x = bounded('x', p.x - drag.x);
  layer.y = bounded('y', p.y - drag.y);
  update();
}

function wireControls() {
  canvas.addEventListener('pointerdown', startDrag);
  canvas.addEventListener('pointermove', moveDrag);
  canvas.addEventListener('lostpointercapture', () => { drag = undefined; });
  byId('layer').addEventListener('change', update);
  for (const id of ['x', 'y', 'width', 'width-slider']) {
    const input = byId(id);
    const field = id === 'width-slider' ? 'width' : id;
    input.addEventListener(id === 'width-slider' ? 'input' : 'change', () => {
      if (Number.isFinite(input.valueAsNumber)) {
        layout[byId('layer').value][field] = bounded(field, input.valueAsNumber);
      }
      update();
    });
  }
  byId('native').addEventListener('change', event => canvas.classList.toggle('native', event.target.checked));
  byId('invert').addEventListener('change', event => { layout.inverted = event.target.checked; update(); });
  byId('reset').addEventListener('click', reset);
  byId('download').addEventListener('click', () => {
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = 'citlali-launcher-card.png';
    link.click();
  });
  byId('copy').addEventListener('click', async () => {
    const settings = byId('settings');
    try {
      await navigator.clipboard.writeText(settings.value);
      byId('status').textContent = 'Copied layout settings.';
    } catch {
      settings.focus();
      settings.select();
      byId('status').textContent = 'Settings selected. Press Ctrl+C to copy.';
    }
  });
}

Promise.all(layerOrder.map(name => {
  const image = new Image();
  images[name] = image;
  image.src = launcherArt[name].image;
  return image.decode();
})).then(() => {
  reset();
  wireControls();
}).catch(() => {
  byId('status').textContent = 'The launcher artwork could not load.';
});
