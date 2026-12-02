import { PRIORIDADE, SOC_MINIMO, SOC_RETOMA, type Balanco, type Fonte, type Periodo } from "./types";

export type EstadoDecisao = Pick<
  Balanco,
  "ok_pv" | "ok_eol" | "ok_bat" | "p_pv" | "p_eol" | "soc" | "fonte" | "p_carga"
>;

export type Disponibilidade = "disponivel" | "insuficiente" | "sem-leitura" | "soc-baixo";

/**
 * Diz se uma fonte pode alimentar a carga. Há histerese: a fonte activa mantém-se
 * com menos folga do que a exigida para entrar.
 */
export function disponibilidade(f: Fonte, e: EstadoDecisao): Disponibilidade {
  if (f === 4) return "disponivel";
  if (f === 3) {
    if (!e.ok_bat) return "sem-leitura";
    return e.soc > (e.fonte === 3 ? SOC_MINIMO : SOC_RETOMA) ? "disponivel" : "soc-baixo";
  }
  const ok = f === 1 ? e.ok_pv : e.ok_eol;
  if (!ok) return "sem-leitura";
  const potencia = f === 1 ? e.p_pv : e.p_eol;
  return potencia >= (e.fonte === f ? 0.9 : 1.1) * e.p_carga ? "disponivel" : "insuficiente";
}

/** Primeira fonte disponível pela ordem de prioridade do período; a EDM é a retaguarda. */
export function escolherFonte(periodo: Periodo, e: EstadoDecisao): Fonte {
  return PRIORIDADE[periodo].find((f) => disponibilidade(f, e) === "disponivel") ?? 4;
}
