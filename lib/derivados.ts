import { disponibilidade, escolherFonte } from "./prioridade";
import type { Alarme, Balanco, Comando, EstadoEsp } from "./types";
import {
  CAPACIDADE_BAT_AH,
  NOMES_FONTE,
  NOMES_PERIODO,
  RELE_FONTE,
  SOC_MINIMO,
  SOC_RETOMA,
  TENSAO_NOMINAL_BAT,
} from "./types";

export function estadoBateria(b: Balanco): "a carregar" | "a descarregar" | "em repouso" {
  if (!b.ok_bat) return "em repouso";
  if (b.i_bat > 0.05) return "a carregar";
  if (b.i_bat < -0.05) return "a descarregar";
  return "em repouso";
}

/** Horas que a bateria aguenta a carga indicada até descer ao SoC mínimo. */
export function autonomiaHoras(soc: number, pCarga: number): number | null {
  if (pCarga <= 0) return null;
  const wh = (Math.max(0, soc - SOC_MINIMO) / 100) * CAPACIDADE_BAT_AH * TENSAO_NOMINAL_BAT;
  return wh / pCarga;
}

/** A mensagem não traz o motivo; o website deduz-o das regras de prioridade. */
export function razaoDaFonte(b: Balanco): string {
  if (b.modo === "MANUAL") {
    if (b.fonte === 4 && b.soc <= SOC_MINIMO) {
      return "Modo manual: a bateria foi recusada (SoC no mínimo) ou a fonte pedida não está disponível";
    }
    return `Modo manual: ${RELE_FONTE[b.fonte]} escolhido pelo utilizador`;
  }
  const preferida = escolherFonte(b.periodo, b);
  if (preferida !== b.fonte) {
    return `A aguardar o tempo mínimo entre trocas para passar a ${NOMES_FONTE[preferida]}`;
  }
  const periodo = NOMES_PERIODO[b.periodo];
  if (b.fonte === 1) return `${periodo}: a PV é a 1.ª prioridade e cobre a carga`;
  if (b.fonte === 2) {
    return b.periodo === "dia"
      ? "Dia: a PV não cobre a carga; a eólica (2.ª prioridade) cobre-a"
      : "Noite: a eólica é a 1.ª prioridade e cobre a carga";
  }
  if (b.fonte === 3) {
    return `Noite: eólica insuficiente; a bateria tem SoC suficiente (sai a ${SOC_MINIMO} %)`;
  }
  if (b.periodo === "dia") return "Dia: nem a PV nem a eólica cobrem a carga; retaguarda da rede";
  const bateria = disponibilidade(3, b);
  return bateria === "sem-leitura"
    ? "Noite: eólica insuficiente e bateria sem leitura; retaguarda da rede"
    : `Noite: eólica insuficiente e bateria abaixo de ${SOC_RETOMA} % de SoC; retaguarda da rede`;
}

export function calcularAlarmes(args: {
  ultima: Balanco | null;
  esp: EstadoEsp;
  wsLigado: boolean;
}): Alarme[] {
  const { ultima, esp, wsLigado } = args;
  const lista: Alarme[] = [];
  if (!wsLigado) {
    lista.push({
      id: "ws",
      nivel: "aviso",
      titulo: "Sem ligação ao servidor",
      detalhe: "WebSocket desligado; o website tenta religar de 3 em 3 s.",
    });
  }
  if (esp === "offline") {
    lista.push({
      id: "esp-offline",
      nivel: "aviso",
      titulo: "ESP32 offline",
      detalhe: "escn/status = offline. Os relés continuam comandados localmente.",
    });
  }
  if (esp === "sem-dados") {
    lista.push({
      id: "sem-dados",
      nivel: "aviso",
      titulo: "Dados desactualizados",
      detalhe: "Sem mensagem há mais de 15 s; os valores podem estar desactualizados.",
    });
  }
  if (ultima) {
    if (!ultima.ok_pv) {
      lista.push({
        id: "ok-pv",
        nivel: "aviso",
        titulo: "Sensor da PV sem leitura",
        detalhe: "Assume-se sem geração solar; a PV não é usada.",
      });
    }
    if (!ultima.ok_eol) {
      lista.push({
        id: "ok-eol",
        nivel: "aviso",
        titulo: "Sensor da eólica sem leitura",
        detalhe: "Assume-se sem geração eólica; a eólica não é usada.",
      });
    }
    if (!ultima.ok_bat) {
      lista.push({
        id: "ok-bat",
        nivel: "aviso",
        titulo: "Sensor da bateria sem leitura",
        detalhe: "A bateria deixa de ser usada; a carga passa à fonte seguinte de imediato.",
      });
    }
    if (ultima.ok_bat && ultima.soc <= SOC_MINIMO) {
      lista.push({
        id: "bat-min",
        nivel: "aviso",
        titulo: "Bateria no mínimo",
        detalhe: `SoC igual ou abaixo de ${SOC_MINIMO} %; só volta a ser usada acima de ${SOC_RETOMA} %.`,
      });
    }
    if (ultima.fonte === 4) {
      lista.push({
        id: "carga-edm",
        nivel: "informacao",
        titulo: "Carga na EDM",
        detalhe: "A carga está a ser alimentada pela rede (K4).",
      });
    }
  }
  return lista;
}

export type ResultadoComando =
  | { estado: "pendente" }
  | { estado: "confirmado" }
  | { estado: "recusado"; motivo: string };

export function descreverComando(c: Comando): string {
  if (c.tipo === "modo") return `Modo ${c.modo === "AUTO" ? "automático" : "manual"}`;
  if (c.tipo === "fonte") return `${RELE_FONTE[c.fonte]} · ${NOMES_FONTE[c.fonte]}`;
  return `Carga de ${c.watts} W`;
}

/** Compara o comando enviado com o que o ESP32 reporta, para dar a confirmação. */
export function avaliarComando(
  c: Comando,
  b: Balanco,
  enviadoEm: number,
): ResultadoComando {
  if (c.tipo === "modo") {
    return b.modo === c.modo ? { estado: "confirmado" } : { estado: "pendente" };
  }
  if (c.tipo === "carga") {
    return Math.abs(b.p_carga - c.watts) < 0.5 ? { estado: "confirmado" } : { estado: "pendente" };
  }
  if (b.fonte === c.fonte) return { estado: "confirmado" };
  if (c.fonte === 3 && (!b.ok_bat || b.soc <= SOC_MINIMO)) {
    return {
      estado: "recusado",
      motivo: b.ok_bat ? "SoC da bateria no mínimo" : "sensor da bateria sem leitura",
    };
  }
  if (c.fonte === 1 && !b.ok_pv) {
    return { estado: "recusado", motivo: "sensor da PV sem leitura" };
  }
  if (c.fonte === 2 && !b.ok_eol) {
    return { estado: "recusado", motivo: "sensor da eólica sem leitura" };
  }
  if (b.ts - enviadoEm > 15_000) {
    return { estado: "recusado", motivo: "sem resposta do ESP32" };
  }
  return { estado: "pendente" };
}
