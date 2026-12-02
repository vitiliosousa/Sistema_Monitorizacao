import { disponibilidade, escolherFonte, type EstadoDecisao } from "./prioridade";
import {
  CAPACIDADE_BAT_AH,
  HORA_FIM_DIA,
  HORA_INICIO_DIA,
  SOC_MINIMO,
  type Balanco,
  type Comando,
  type Fonte,
  type Modo,
  type Periodo,
} from "./types";

export interface CenarioSimulacao {
  /** Segundos simulados por segundo real. */
  velocidade: number;
  /** "auto" segue o relógio simulado; "dia" e "noite" prendem-no nesse período. */
  periodo: "auto" | Periodo;
  solAutomatico: boolean;
  /** 0–1, usado quando `solAutomatico` é falso (só há sol de dia). */
  sol: number;
  ventoAutomatico: boolean;
  /** 0–1, usado quando `ventoAutomatico` é falso. */
  vento: number;
  falhaPv: boolean;
  falhaEolica: boolean;
  falhaBateria: boolean;
}

export const CENARIO_INICIAL: CenarioSimulacao = {
  velocidade: 60,
  periodo: "auto",
  solAutomatico: true,
  sol: 0.8,
  ventoAutomatico: true,
  vento: 0.7,
  falhaPv: false,
  falhaEolica: false,
  falhaBateria: false,
};

const P_PV_MAX = 130; // W
const P_EOL_MAX = 90; // W
const V_SOC_0 = 11.6;
const V_SOC_100 = 12.8;
const INTERVALO_MIN_TROCA_MS = 10_000;

const clamp = (x: number, min: number, max: number) =>
  Math.min(max, Math.max(min, x));
const ruido = (amp: number) => (Math.random() - 0.5) * 2 * amp;

/**
 * Imita o ESP32: lê sensores, aplica a prioridade das fontes (dia/noite) e
 * produz a mensagem `escn/balanco`. Apenas dados simulados.
 */
export class Simulador {
  private horaSim = 9.5;
  private socReal = 62;
  private vFiltrada = V_SOC_0 + ((V_SOC_100 - V_SOC_0) * 62) / 100;
  private socEstimado = 62;
  private fonte: Fonte = 4; // estado inicial seguro: EDM
  private modo: Modo = "AUTO";
  private fonteManual: Fonte = 4;
  private pCarga = 40;
  private ultimaTroca = 0;
  private ultimoPasso: number | null = null;
  private e = {
    pv_ger: 0,
    eol_ger: 0,
    pv_util: 0,
    eol_util: 0,
    bat_forn: 0,
    edm: 0,
  };

  comando(c: Comando) {
    if (c.tipo === "modo") {
      this.modo = c.modo;
      if (c.modo === "MANUAL") this.fonteManual = this.fonte;
    } else if (c.tipo === "fonte") {
      this.fonteManual = c.fonte;
    } else {
      this.pCarga = clamp(c.watts, 0, 500);
    }
  }

  passo(agora: number, cenario: CenarioSimulacao): Balanco {
    const dtReal =
      this.ultimoPasso === null ? 1 : clamp((agora - this.ultimoPasso) / 1000, 0, 5);
    this.ultimoPasso = agora;
    const dtSim = dtReal * cenario.velocidade;
    const dtH = dtSim / 3600;
    this.horaSim = (this.horaSim + dtSim / 3600) % 24;

    if (cenario.periodo !== "auto" && periodoDe(this.horaSim) !== cenario.periodo) {
      this.horaSim = cenario.periodo === "dia" ? 10 : 20;
    }
    const periodo = periodoDe(this.horaSim);

    // Geração solar e eólica (depois dos controladores de carga)
    const h = this.horaSim;
    const solDia =
      periodo === "dia"
        ? Math.sin((Math.PI * (h - HORA_INICIO_DIA)) / (HORA_FIM_DIA - HORA_INICIO_DIA))
        : 0;
    const nuvens = 1 - 0.25 * (0.5 + 0.5 * Math.sin(h * 3.1));
    const sol =
      periodo === "noite" ? 0 : cenario.solAutomatico ? solDia * nuvens : cenario.sol;
    const vento = cenario.ventoAutomatico
      ? clamp(0.55 + 0.45 * Math.sin(h * 1.7 + 1), 0, 1) * (0.75 + 0.25 * Math.sin(h * 0.45))
      : cenario.vento;
    const pPvReal = Math.max(0, P_PV_MAX * sol * (1 + ruido(0.03)));
    const pEolReal = Math.max(0, P_EOL_MAX * vento * (1 + ruido(0.05)));
    const okPv = !cenario.falhaPv;
    const okEol = !cenario.falhaEolica;
    const pPv = okPv ? pPvReal : 0;
    const pEol = okEol ? pEolReal : 0;
    const vPv = pPvReal > 0.5 ? 12.6 + 1.6 * Math.min(1, pPvReal / P_PV_MAX) + ruido(0.03) : 0;
    const vEol = pEolReal > 0.5 ? 12.4 + 1.6 * Math.min(1, pEolReal / P_EOL_MAX) + ruido(0.05) : 0;

    // Bateria (a corrente positiva carrega): recebe o excedente das duas renováveis
    const vBatSemCarga = V_SOC_0 + ((V_SOC_100 - V_SOC_0) * this.socReal) / 100;
    const excedentePv = this.fonte === 1 ? Math.max(0, pPvReal - this.pCarga) : pPvReal;
    const excedenteEol = this.fonte === 2 ? Math.max(0, pEolReal - this.pCarga) : pEolReal;
    const potenciaLiquida =
      excedentePv + excedenteEol - (this.fonte === 3 ? this.pCarga : 0);
    let iBatReal = clamp(potenciaLiquida / vBatSemCarga, -15, 10);
    if (this.socReal >= 100 && iBatReal > 0) iBatReal = 0;
    if (this.socReal <= 0 && iBatReal < 0) iBatReal = 0;
    this.socReal = clamp(
      this.socReal + ((iBatReal * dtSim) / 3600 / CAPACIDADE_BAT_AH) * 100,
      0,
      100,
    );
    const vBatReal = vBatSemCarga + iBatReal * 0.03; // resistência interna
    const okBat = !cenario.falhaBateria;
    const vBatMedida = vBatReal + ruido(0.01);

    // SoC estimado pela tensão, suavizada (cada ciclo avança 20 %)
    if (okBat) {
      this.vFiltrada += 0.2 * (vBatMedida - this.vFiltrada);
      this.socEstimado = clamp(
        ((this.vFiltrada - V_SOC_0) / (V_SOC_100 - V_SOC_0)) * 100,
        0,
        100,
      );
    }

    // Decisão
    const estado: EstadoDecisao = {
      ok_pv: okPv ? 1 : 0,
      ok_eol: okEol ? 1 : 0,
      ok_bat: okBat ? 1 : 0,
      p_pv: pPv,
      p_eol: pEol,
      soc: this.socEstimado,
      fonte: this.fonte,
      p_carga: this.pCarga,
    };
    const alvo = this.decidir(periodo, estado);
    if (alvo !== this.fonte) {
      // A saída de uma fonte sem leitura ou da bateria no mínimo é imediata
      const actual = disponibilidade(this.fonte, estado);
      const urgente = actual === "sem-leitura" || actual === "soc-baixo";
      if (urgente || agora - this.ultimaTroca >= INTERVALO_MIN_TROCA_MS) {
        this.fonte = alvo;
        this.ultimaTroca = agora;
      }
    }

    // Energia
    this.e.pv_ger += pPv * dtH;
    this.e.eol_ger += pEol * dtH;
    const eCargaPasso = this.pCarga * dtH;
    if (this.fonte === 1) this.e.pv_util += eCargaPasso;
    else if (this.fonte === 2) this.e.eol_util += eCargaPasso;
    else if (this.fonte === 3) this.e.bat_forn += eCargaPasso;
    else this.e.edm += eCargaPasso;
    const renDirecta = this.e.pv_util + this.e.eol_util;
    const eCarga = renDirecta + this.e.bat_forn + this.e.edm;
    const pct = (x: number) => (eCarga > 0 ? (x / eCarga) * 100 : 0);

    return {
      ts: agora,
      periodo,
      ok_pv: estado.ok_pv,
      ok_eol: estado.ok_eol,
      ok_bat: estado.ok_bat,
      v_pv: okPv ? vPv : 0,
      i_pv: okPv && vPv > 0 ? pPv / vPv : 0,
      p_pv: pPv,
      v_eol: okEol ? vEol : 0,
      i_eol: okEol && vEol > 0 ? pEol / vEol : 0,
      p_eol: pEol,
      v_bat: okBat ? vBatMedida : 0,
      i_bat: okBat ? iBatReal + ruido(0.02) : 0,
      p_bat: okBat ? vBatMedida * iBatReal : 0,
      soc: this.socEstimado,
      fonte: this.fonte,
      modo: this.modo,
      p_carga: this.pCarga,
      p_edm: this.fonte === 4 ? this.pCarga : 0,
      e_pv_ger: this.e.pv_ger,
      e_eol_ger: this.e.eol_ger,
      e_pv_util: this.e.pv_util,
      e_eol_util: this.e.eol_util,
      e_bat_forn: this.e.bat_forn,
      e_edm: this.e.edm,
      e_carga: eCarga,
      fr_directa: pct(renDirecta),
      fr_total: pct(renDirecta + this.e.bat_forn),
      r_edm: pct(eCarga - this.e.edm),
    };
  }

  private decidir(periodo: Periodo, estado: EstadoDecisao): Fonte {
    if (this.modo === "MANUAL") {
      // O ESP32 recusa a bateria no mínimo ou uma fonte com sensor em falha, mesmo em manual
      const f = this.fonteManual;
      if (f === 3 && (!estado.ok_bat || estado.soc <= SOC_MINIMO)) return 4;
      if ((f === 1 && !estado.ok_pv) || (f === 2 && !estado.ok_eol)) return 4;
      return f;
    }
    return escolherFonte(periodo, estado);
  }
}

function periodoDe(hora: number): Periodo {
  return hora >= HORA_INICIO_DIA && hora < HORA_FIM_DIA ? "dia" : "noite";
}
