// Ajudante: monta, fora da tela, a árvore que diz por onde cada raio passa.
import { BufferGeometry, BufferAttribute, MeshBVH, SAH } from './three.js';
onmessage = ({ data: { id, P } }) => {
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(P, 3));
  const tree = MeshBVH.serialize(new MeshBVH(geo, { strategy: SAH, maxLeafTris: 2, indirect: true }), { cloneBuffers: false });
  postMessage({ id, tree }, tree.roots);
};
