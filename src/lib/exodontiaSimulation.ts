/** Exodontias permanentes entram em B3 e no total de procedimentos de B5. */
export function exodontiaSimulationDeltas(quantidade: number) {
  const exodontias = Number.isFinite(quantidade) ? Math.max(0, Math.floor(quantidade)) : 0;
  return { b3Numerador: exodontias, b3Denominador: exodontias, b5Denominador: exodontias };
}