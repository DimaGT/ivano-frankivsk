import { buildChunk } from './build';
import { prepBridge, setHeights, type Bridge } from './heights';
let names: string[] = [], base = '', br: Bridge[] = [];
onmessage = async (e) => {
  const d = e.data; if (d.names) { names = d.names; base = d.base; setHeights(d.terrain); br = d.bridges.map(prepBridge); return; }
  try {
    const j = await (await fetch(`${base}city/${d.key}.json`)).json(), [cx, cz] = d.key.split('_').map(Number), g = buildChunk(j, cx * 500, cz * 500, names, br);
    const t: ArrayBuffer[] = [], walk = (o: any) => { if (!o) return; if (ArrayBuffer.isView(o)) t.push(o.buffer as ArrayBuffer); else if (typeof o === 'object') Object.values(o).forEach(walk); }; walk(g);
    (postMessage as any)({ key: d.key, g }, [...new Set(t)]);
  } catch (err) { postMessage({ key: d.key, error: String(err) }); }
};
