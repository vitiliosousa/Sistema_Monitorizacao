/** 1 = solar fotovoltaica (PV), 2 = eólica, 3 = bateria, 4 = EDM (rede). */
export type Fonte = 1 | 2 | 3 | 4;
export type Periodo = "dia" | "noite";
export type Modo = "AUTO" | "MANUAL";

/** Mensagem do tópico `escn/balanco` (a hora `ts` é atribuída pelo website à chegada). */
export interface Balanco {
  ts: number;
  periodo: Periodo;
  ok_pv: 0 | 1;
  ok_eol: 0 | 1;
  ok_bat: 0 | 1;
  v_pv: number;
  i_pv: number;
  p_pv: number;
  v_eol: number;
  i_eol: number;
  p_eol: number;
  v_bat: number;
  i_bat: number;
  p_bat: number;
  soc: number;
  fonte: Fonte;
  modo: Modo;
  p_carga: number;
  /** Potência fornecida pela EDM (estimada: igual à carga quando K4 está fechado). */
  p_edm: number;
  e_pv_ger: number;
  e_eol_ger: number;
  e_pv_util: number;
  e_eol_util: number;
  e_bat_forn: number;
  e_edm: number;
  e_carga: number;
  fr_directa: number;
  fr_total: number;
  r_edm: number;
}

export type Comando =
  | { tipo: "modo"; modo: Modo }
  | { tipo: "fonte"; fonte: Fonte }
  | { tipo: "carga"; watts: number };

export type NivelAlarme = "informacao" | "aviso" | "critico";

export interface Alarme {
  id: string;
  nivel: NivelAlarme;
  titulo: string;
  detalhe: string;
}

export type EstadoEsp = "online" | "offline" | "sem-dados";

export const NOMES_FONTE: Record<Fonte, string> = {
  1: "Solar PV",
  2: "Eólica",
  3: "Bateria",
  4: "EDM (rede)",
};

export const RELE_FONTE: Record<Fonte, string> = {
  1: "K1",
  2: "K2",
  3: "K3",
  4: "K4",
};

export const FONTES: readonly Fonte[] = [1, 2, 3, 4];

/** Ordem de prioridade das fontes em cada período. */
export const PRIORIDADE: Record<Periodo, readonly Fonte[]> = {
  dia: [1, 2, 4],
  noite: [2, 3, 4],
};

export const NOMES_PERIODO: Record<Periodo, string> = { dia: "Dia", noite: "Noite" };
export const HORA_INICIO_DIA = 6;
export const HORA_FIM_DIA = 18;

export const CAPACIDADE_BAT_AH = 20;
export const TENSAO_NOMINAL_BAT = 12;
export const AUTONOMIA_REFERENCIA_H = 2;

export const SOC_MINIMO = 30;
export const SOC_RETOMA = 45;
export const TIMEOUT_SEM_DADOS_MS = 15_000;
export const JANELA_GRAFICO_MS = 5 * 60_000;
export const MAX_PONTOS = 2000;
export const MAX_REGISTO = 12;
