// Nível de desempenho do aparelho: decide quanto da cena 3D cada visitante recebe, sem mudar a composição.
//   alto  → experiência completa (computadores e celulares topo de linha) — igual à versão original
//   medio → maioria dos celulares: sombra atualizada a cada 2 quadros, terreno mais simples
//   (a resolução não desce abaixo de ~1× o pixel da tela: abaixo disso a imagem fica serrilhada e borrada)
//   baixo → aparelhos modestos: além do médio, sem bloom e sem reflexo dos painéis
// Para testar um nível específico: ?perf=alto | ?perf=medio | ?perf=baixo
export const PERF = {
  alto: { pr: 1.75, prMin: 0.8, shadow: 2048, shadowEvery: 1, msaa: 4, terrain: 280, bloom: true, prodPR: 1.75, prodAA: true },
  medio: { pr: 1.5, prMin: 1.1, shadow: 1024, shadowEvery: 2, msaa: 0, terrain: 140, bloom: true, prodPR: 1.5, prodAA: false },
  baixo: { pr: 1.25, prMin: 1.0, shadow: 512, shadowEvery: 3, msaa: 0, terrain: 96, bloom: false, prodPR: 1.25, prodAA: false },
};

function gpuName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext(); // não deixa um contexto extra ocupando a GPU
    return String(name || '');
  } catch { return ''; }
}

let cached;
export function perfTier() {
  if (cached) return cached;
  const forced = new URLSearchParams(location.search).get('perf');
  if (PERF[forced]) return mark((cached = forced));

  // tela física do aparelho (não a janela): notebook com a janela baixa continua no nível alto
  const mobile = window.matchMedia('(hover: none), (pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
  const mem = navigator.deviceMemory || 8; // GB — Chrome/Android informam; Safari não
  const cores = navigator.hardwareConcurrency || 8;
  // GPUs de entrada conhecidas (Mali antigas, Adreno até a série 5xx, PowerVR, Apple A9–A11, Intel HD antigas)
  const weakGpu = /mali-(4|t[0-8])|adreno[^\d]*[1-5]\d\d\b|powervr|sgx|apple a(9|10|11)\b|intel.*hd graphics [2-5]\d{2,3}\b/i.test(gpuName());

  let tier = mobile ? 'medio' : 'alto';
  if (mem <= 4 || cores <= 4 || weakGpu) tier = mobile ? 'baixo' : 'medio';
  if (mem <= 2) tier = 'baixo';
  return mark((cached = tier));
}

// classe no <html> (perf-alto | perf-medio | perf-baixo) para os ajustes de CSS
function mark(tier) {
  document.documentElement.classList.add(`perf-${tier}`);
  return tier;
}
