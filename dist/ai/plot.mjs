export function createPlot(canvas) {
  const ctx = canvas.getContext('2d');
  let points = [];
  let highlighted = new Set();
  let active = -1;
  let rotation = -.2;
  let tilt = .32;
  let zoomed = false;
  let previous;
  function draw() {
    const {width, height} = canvas.getBoundingClientRect();
    const density = Math.min(devicePixelRatio, 2);
    if (!width || !height) return;
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(height * density);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const cx = width / 2;
    const cy = height / 2;
    const scale = Math.min(width, height) * (zoomed ? .43 : .34) / Math.max(.5, ...points.map(([x, y, z]) => Math.hypot(x, y, z)));
    function screen([x, y, z]) {
      const horizontal = x * Math.cos(rotation) - z * Math.sin(rotation);
      const depth = x * Math.sin(rotation) + z * Math.cos(rotation);
      const vertical = y * Math.cos(tilt) - depth * Math.sin(tilt);
      return [cx + horizontal * scale, cy - vertical * scale, depth];
    }
    ctx.strokeStyle = '#42645d';
    ctx.lineWidth = .75;
    for (const radius of [1, .72, .42]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.min(width, height) * .44 * radius, Math.min(width, height) * .21 * radius, -tilt * .5, 0, Math.PI * 2);
      ctx.stroke();
    }
    const sorted = points.map((point, i) => ({position: screen(point), i})).sort((a, b) => a.position[2] - b.position[2]);
    if (active >= 0 && points[active]) {
      const [x, y] = screen(points[active]);
      ctx.strokeStyle = '#6ba894';
      for (const index of highlighted) {
        const [endX, endY] = screen(points[index]);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(endX, endY); ctx.stroke();
      }
    }
    for (const {position: [x, y], i} of sorted) {
      ctx.fillStyle = i === active ? '#f2fffc' : highlighted.has(i) ? '#9eeace' : '#7697b3';
      ctx.beginPath();
      ctx.arc(x, y, i === active ? 7 : highlighted.has(i) ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function turn(direction) { rotation += direction; draw(); }
  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') return;
    previous = [event.clientX, event.clientY];
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!previous) return;
    rotation += (event.clientX - previous[0]) * .012;
    tilt = Math.max(-1, Math.min(1, tilt + (event.clientY - previous[1]) * .009));
    previous = [event.clientX, event.clientY];
    draw();
  });
  canvas.addEventListener('lostpointercapture', () => { previous = undefined; });
  canvas.addEventListener('keydown', event => {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') tilt = Math.max(-1, Math.min(1, tilt + (event.key === 'ArrowUp' ? .15 : -.15)));
    else rotation += event.key === 'ArrowRight' ? .17 : -.17;
    draw();
  });
  new ResizeObserver(draw).observe(canvas);
  return {turn, zoom() { zoomed = !zoomed; draw(); },
    set(data, found, query) { points = data; highlighted = new Set(found); active = query; draw(); }};
}
